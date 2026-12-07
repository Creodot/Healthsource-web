"use client";

import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { assetPath } from "@/lib/site-url";
import type { ClinicLite } from "@/lib/content";
import { norm, searchClinics, type Origin, type ServiceOption } from "@/lib/clinic-search";
import { Pic } from "./Pic";
import { ClinicMap } from "./ClinicMap";

const PAGE = 20;
const DAYS: Record<string, string> = { Sun: "Sunday", Mo: "Monday", Tu: "Tuesday", Wed: "Wednesday", Th: "Thursday", Fri: "Friday", Sat: "Saturday" };
const WEEK_ORDER = ["Mo", "Tu", "Wed", "Th", "Fri", "Sat", "Sun"];

function telHref(p: string) {
  return `tel:${p.replace(/[^\d+]/g, "")}`;
}

type LocOpt = { kind: "geo"; label: string } | { kind: "place"; label: string; hint: string };

/** Published opening hours: today's line + the full week (split shifts kept). Never invents hours. */
function Hours({ c, today }: { c: ClinicLite; today: number | null }) {
  const known = c.hours.some((h) => !h.closed && h.ranges.length);
  if (!known) return <span className="open-pill">Hours not published — call the clinic</span>;
  const t = today !== null ? c.hours[today] : null;
  const week = WEEK_ORDER.map((d) => c.hours.find((h) => h.day === d)).filter(Boolean) as ClinicLite["hours"];
  return (
    <details className="cf-hours">
      <summary>
        {t ? (
          <span className="open-pill" data-open={!t.closed}>
            Today: {t.closed ? "Closed" : t.ranges.join(", ")}
          </span>
        ) : (
          <span className="open-pill">Opening hours</span>
        )}
        <span className="cf-hours__toggle">Weekly hours</span>
      </summary>
      <dl className="cf-hours__week">
        {week.map((h) => (
          <div key={h.day} data-today={today !== null && c.hours[today]?.day === h.day ? true : undefined}>
            <dt>{DAYS[h.day]}</dt>
            <dd>{h.closed || !h.ranges.length ? "Closed" : h.ranges.join(", ")}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/**
 * Clinic search results: one location field (city, state, ZIP or clinic — with "Use my current location" in its
 * dropdown) + service, a location-first results list and a real map. Used by /find-clinic/ and
 * /schedule-appointment/ ("book" mode). Every "Book appointment" link is the clinic's official online scheduler;
 * hours shown are the clinic's published opening hours (not availability).
 */
export function ClinicFinder({
  clinics,
  services = [],
  mode = "find",
  headingLevel = 1,
}: {
  clinics: ClinicLite[];
  services?: ServiceOption[];
  mode?: "find" | "book";
  headingLevel?: 1 | 2;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // legacy ?state=XX links become a location search for that state (shown in the field, never a hidden filter)
  const legacyState = params.get("state") || "";
  const legacyStateName = legacyState ? clinics.find((c) => c.state === legacyState.toUpperCase())?.stateFull || "" : "";
  const initialQ = params.get("q") || legacyStateName;
  const paramService = params.get("service") || "";
  // only accept service keys that exist in the data (unknown keys are reported, not silently dropped)
  const initialService = services.some((o) => o.key === paramService) ? paramService : "";
  const unknownService = paramService && !initialService ? paramService : "";
  const [q, setQ] = useState(initialQ);
  const [submitted, setSubmitted] = useState(initialQ);
  const [service, setService] = useState(initialService);
  const [origin, setOrigin] = useState<Origin>(null);
  const [geoStatus, setGeoStatus] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [active, setActive] = useState<string | null>(null);
  const [today, setToday] = useState<number | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  const [locOpen, setLocOpen] = useState(false);
  const [locActive, setLocActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  const qId = `${uid}-q`;
  const svcId = `${uid}-svc`;
  const listId = `${uid}-loc-list`;
  const H = headingLevel === 1 ? "h1" : "h2";
  const RowH = headingLevel === 1 ? "h2" : "h3";
  const serviceLabel = services.find((o) => o.key === service)?.label || "";

  useEffect(() => {
    // Day of week is only known on the client (avoids SSR/CSR mismatch).
    const id = requestAnimationFrame(() => setToday(new Date().getDay()));
    return () => cancelAnimationFrame(id);
  }, []);

  // drop retired params (state/open) from the URL once they've been applied to the visible field
  useEffect(() => {
    if (!params.has("state") && !params.has("open")) return;
    const sp = new URLSearchParams();
    if (initialQ) sp.set("q", initialQ);
    if (initialService) sp.set("service", initialService);
    router.replace(sp.toString() ? `${pathname}?${sp}` : pathname, { scroll: false });
    // run once on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // expose the toolbar height so the sticky map sits right under it
  useEffect(() => {
    const bar = barRef.current;
    const root = rootRef.current;
    if (!bar || !root) return;
    const ro = new ResizeObserver(() => root.style.setProperty("--cf-bar-h", `${bar.offsetHeight}px`));
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);

  // The pinned search bar belongs to the whole finder, but the map releases earlier (when the results end).
  // Keep the bar's bottom edge glued to the map's top once the map starts scrolling away, so the bar never
  // slides over the map and its zoom controls (desktop side-by-side layout only).
  useEffect(() => {
    const root = rootRef.current;
    const bar = barRef.current;
    const mapEl = root?.querySelector<HTMLElement>(".cf__map");
    if (!root || !bar || !mapEl) return;
    let frame = 0;
    let shift = 0; // how far the bar is currently moved up
    const update = () => {
      frame = 0;
      const sideBySide = getComputedStyle(bar).position === "sticky" && mapEl.offsetWidth > 0 && mapEl.offsetLeft > 0;
      // where the bar's bottom would be without our shift, compared with the map's top edge
      const overlap = sideBySide ? bar.getBoundingClientRect().bottom + shift - mapEl.getBoundingClientRect().top : 0;
      const next = Math.max(0, Math.round(overlap));
      if (next === shift) return;
      shift = next;
      bar.style.transform = shift ? `translateY(${-shift}px)` : "";
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
      bar.style.transform = "";
    };
  }, []);

  const places = useMemo(() => {
    const cities = new Map<string, number>();
    const states = new Map<string, number>();
    for (const c of clinics) {
      cities.set(`${c.city}, ${c.state}`, (cities.get(`${c.city}, ${c.state}`) || 0) + 1);
      states.set(c.stateFull, (states.get(c.stateFull) || 0) + 1);
    }
    const hint = (n: number) => `${n} clinic${n === 1 ? "" : "s"}`;
    return [...[...states].map(([label, n]) => ({ label, hint: hint(n) })), ...[...cities].map(([label, n]) => ({ label, hint: hint(n) }))];
  }, [clinics]);

  const locOptions: LocOpt[] = useMemo(() => {
    const t = norm(q);
    const matches = t && !/^\d+$/.test(t) ? places.filter((p) => norm(p.label).includes(t)).slice(0, 6) : [];
    return [{ kind: "geo", label: "Use my current location" }, ...matches.map((m) => ({ kind: "place" as const, ...m }))];
  }, [places, q]);

  const { results, note, center, withoutServiceList } = useMemo(
    () => searchClinics(clinics, submitted, "", origin, service, serviceLabel),
    [clinics, submitted, origin, service, serviceLabel],
  );

  function syncUrl(next: { q?: string; service?: string } = {}) {
    const v = { q: submitted, service, ...next };
    const sp = new URLSearchParams();
    if (v.q) sp.set("q", v.q);
    if (v.service) sp.set("service", v.service);
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function runSearch(value: string) {
    setOrigin(null);
    setGeoStatus("");
    setSubmitted(value);
    setLimit(PAGE);
    setActive(null);
    syncUrl({ q: value });
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocOpen(false);
    runSearch(q);
  }

  function locateMe() {
    setLocOpen(false);
    if (!("geolocation" in navigator)) {
      setGeoStatus("Location isn’t available in this browser. Search by city, state or ZIP instead.");
      return;
    }
    setGeoStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "your location" });
        setSubmitted("");
        setQ("");
        setLimit(PAGE);
        setGeoStatus(service ? `Showing clinics nearest to you that list ${serviceLabel}.` : "Showing clinics nearest to you.");
        syncUrl({ q: "" });
      },
      (err) => {
        setGeoStatus(err.code === err.PERMISSION_DENIED ? "Location permission was denied. Search by city, state or ZIP instead." : "We couldn’t get your location. Search by city, state or ZIP instead.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }

  function pickLocation(o: LocOpt) {
    setLocActive(-1);
    if (o.kind === "geo") return locateMe();
    setQ(o.label);
    setLocOpen(false);
    runSearch(o.label);
  }

  function reset() {
    setQ("");
    setSubmitted("");
    setService("");
    setOrigin(null);
    setGeoStatus("");
    setLimit(PAGE);
    syncUrl({ q: "", service: "" });
  }

  function changeService(next: string) {
    setService(next);
    setLimit(PAGE);
    syncUrl({ service: next });
  }

  function pickFromMap(slug: string) {
    setActive(slug);
    const idx = results.findIndex((r) => r.c.slug === slug);
    if (idx >= limit) setLimit(Math.ceil((idx + 1) / PAGE) * PAGE);
    setView("list");
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document
          .getElementById(`clinic-${slug}`)
          ?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }),
      ),
    );
  }

  // the count line already states how many match; only surface the extra context (ZIP approximation, missing service lists…)
  const extraNote = note
    .split(/(?<=\.)\s+/)
    .filter((x) => x && !/^\d+ clinics? (matching|lists?) /.test(x))
    .join(" ");
  const shown = results.slice(0, limit);
  const filtered = !!(submitted || origin || service);
  const pins = useMemo(() => results.map((r, i) => ({ c: r.c, n: i < limit ? i + 1 : null })), [results, limit]);
  const sortedBy = center ? "Nearest first" : "By state, A–Z";
  const countLine = `${results.length} clinic${results.length === 1 ? "" : "s"}${serviceLabel ? ` listing ${serviceLabel}` : ""}${
    submitted && !/^\d{5}$/.test(submitted.trim()) ? ` matching “${submitted.trim()}”` : ""
  }${origin ? " near you" : ""}`;
  const shownLoc = locOpen ? locOptions : [];

  return (
    <div ref={rootRef} className={`cf cf--${mode}`} data-view={view} data-nav-theme={mode === "find" ? "light" : undefined}>
      <div ref={barRef} className="cf__bar">
        <form className="cf__search" role="search" onSubmit={onSubmit} aria-label="Find a HealthSource clinic">
          <div className="cf__field cf__field--where">
            <label htmlFor={qId}>Location</label>
            <div className="cf__combo">
              <input
                id={qId}
                className="cf__input"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={shownLoc.length > 0}
                aria-controls={listId}
                aria-activedescendant={locActive >= 0 && shownLoc[locActive] ? `${listId}-${locActive}` : undefined}
                value={q}
                placeholder="City, state, ZIP or clinic name"
                autoComplete="off"
                enterKeyHint="search"
                onChange={(e) => {
                  setQ(e.target.value);
                  setLocOpen(true);
                  setLocActive(-1);
                }}
                onFocus={() => setLocOpen(true)}
                onClick={() => setLocOpen(true)}
                onBlur={() => setLocOpen(false)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setLocOpen(true);
                    setLocActive((a) => Math.min(a + 1, locOptions.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setLocActive((a) => Math.max(a - 1, -1));
                  } else if (e.key === "Enter" && locOpen && locActive >= 0 && shownLoc[locActive]) {
                    e.preventDefault();
                    pickLocation(shownLoc[locActive]);
                  } else if (e.key === "Escape" && locOpen) {
                    e.preventDefault();
                    setLocOpen(false);
                    setLocActive(-1);
                  }
                }}
              />
              <ul id={listId} role="listbox" aria-label="Location suggestions" className="cf__loc-list" hidden={shownLoc.length === 0}>
                {shownLoc.map((o, i) => (
                  <li
                    key={o.label}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === locActive}
                    className={`cf__loc-opt${o.kind === "geo" ? " cf__loc-opt--geo" : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pickLocation(o)}
                    onMouseEnter={() => setLocActive(i)}
                  >
                    {o.kind === "geo" ? (
                      <>
                        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                          <circle cx="8" cy="8" r="5" />
                          <circle cx="8" cy="8" r="1.6" fill="currentColor" />
                          <path d="M8 1v2M8 13v2M1 8h2M13 8h2" />
                        </svg>
                        <span>{o.label}</span>
                      </>
                    ) : (
                      <>
                        <span>{o.label}</span>
                        <span className="cf__loc-hint">{o.hint}</span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {services.length > 0 && (
            <div className="cf__field cf__field--what">
              <label htmlFor={svcId}>Service</label>
              <select id={svcId} className="cf__input cf__select" value={service} onChange={(e) => changeService(e.target.value)}>
                <option value="">Any service</option>
                {services.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label} ({o.count})
                  </option>
                ))}
              </select>
            </div>
          )}
          <button type="submit" className="btn cf__go">
            Search
          </button>
          <div className="cf__view" role="group" aria-label="Show results as">
            <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>
              List
            </button>
            <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>
              Map
            </button>
          </div>
        </form>
      </div>

      <div className="cf__body">
        <section className="cf__list" aria-labelledby={`${uid}-title`}>
          <header className="cf__head">
            <div className="cf__head-main">
              <H id={`${uid}-title`} className="cf__title">
                {mode === "book" ? "Choose your clinic" : "Find a HealthSource clinic"}
              </H>
              <p className="cf__count">{countLine}</p>
              <p className="cf__status" role="status" aria-live="polite">
                {geoStatus || extraNote}
              </p>
            </div>
            <div className="cf__head-side">
              <span className="cf__sort">{sortedBy}</span>
              {filtered && (
                <button type="button" className="cf__clear" onClick={reset}>
                  Clear search
                </button>
              )}
            </div>
          </header>

          {legacyState && !params.get("q") && legacyStateName && (
            <p className="sr-only" role="status">
              Showing clinics in {legacyStateName}.
            </p>
          )}

          {unknownService && (
            <p className="notice" role="status">
              The service “{unknownService}” isn’t listed by any clinic, so results aren’t filtered by service.
            </p>
          )}

          {results.length === 0 ? (
            <div className="notice" role="alert">
              {service ? (
                <>
                  No clinics{submitted ? ` matching “${submitted}”` : ""} list {serviceLabel}
                  {withoutServiceList ? ` (${withoutServiceList} matching clinic${withoutServiceList === 1 ? " doesn’t" : "s don’t"} publish a service list)` : ""}.{" "}
                  <button type="button" onClick={() => changeService("")} className="cf__inline-btn">
                    Show all services
                  </button>{" "}
                  or try another location.
                </>
              ) : (
                <>
                  No clinics match “{submitted}”. Try a city, a state, or a 5-digit ZIP code — or{" "}
                  <button type="button" onClick={locateMe} className="cf__inline-btn">
                    use your current location
                  </button>
                  .
                </>
              )}
            </div>
          ) : (
            <ol className="cf__results">
              {shown.map(({ c, d }, i) => (
                <li key={c.slug} id={`clinic-${c.slug}`} className="cf-row" data-active={active === c.slug} onMouseEnter={() => setActive(c.slug)} onFocus={() => setActive(c.slug)}>
                  <div className="cf-row__media">
                    {c.photo ? (
                      <Pic img={c.photo} fill sizes="(max-width: 767px) 200px, 240px" />
                    ) : (
                      <div className="cf-row__placeholder" aria-hidden="true">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={assetPath("/brand/HealthSource-HS-mark.svg")} alt="" width={36} height={36} />
                        <span>{c.title}</span>
                      </div>
                    )}
                    <span className="cf-row__num" aria-hidden="true">
                      {i + 1}
                    </span>
                  </div>
                  <div className="cf-row__body">
                    <div className="cf-row__top">
                      <RowH className="cf-row__name">
                        <Link href={c.path}>{c.name}</Link>
                      </RowH>
                      {d !== null && (
                        <span className="cf-row__dist">
                          {center?.approximate ? "≈ " : ""}
                          {d < 10 ? d.toFixed(1) : Math.round(d)} mi
                        </span>
                      )}
                    </div>
                    <address className="cf-row__addr">
                      {c.address}
                      {c.address2 ? `, ${c.address2}` : ""}, {c.city}, {c.state} {c.zip}
                    </address>
                    <div className="cf-row__meta">
                      {c.phone && (
                        <a href={telHref(c.phone)} className="cf-row__phone">
                          {c.phone}
                        </a>
                      )}
                      {serviceLabel && <span className="cf-row__tag">Lists {serviceLabel}</span>}
                    </div>
                    <Hours c={c} today={today} />
                    <div className="cf-row__actions">
                      <Link href={c.path} className="cf-row__details">
                        Clinic details<span className="sr-only">: {c.name}</span> <span aria-hidden="true">→</span>
                      </Link>
                      {c.directions && (
                        <a className="cf-row__details cf-row__directions" href={c.directions} target="_blank" rel="noopener noreferrer">
                          Directions<span className="sr-only"> to {c.name} (opens Google Maps in a new tab)</span>
                        </a>
                      )}
                      <a className="btn btn--brand cf-row__book" href={c.appointmentUrl} target="_blank" rel="noopener noreferrer">
                        Book appointment <span aria-hidden="true">↗</span>
                        <span className="sr-only">at {c.name} (opens the official HealthSource scheduler in a new tab)</span>
                      </a>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {results.length > limit && (
            <div className="cf__more">
              <button type="button" className="btn btn--ghost" onClick={() => setLimit((l) => l + PAGE)}>
                Show more clinics ({results.length - limit} more)
              </button>
            </div>
          )}
        </section>

        <div className="cf__map">
          <ClinicMap pins={pins} active={active} onPick={pickFromMap} origin={center} visible={view === "map"} />
        </div>
      </div>
    </div>
  );
}

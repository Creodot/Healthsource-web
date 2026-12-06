"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import type { ClinicLite } from "@/lib/content";
import { norm, searchClinics, type ServiceOption } from "@/lib/clinic-search";

type Opt = { value: string; label: string; hint?: string };

/** Accessible combobox (ARIA 1.2 list autocomplete): type to filter, ↑/↓ to move, Enter to pick, Esc to close. */
function Combo({
  id,
  label,
  placeholder,
  value,
  onChange,
  options,
  invalid,
  describedBy,
  inputMode,
  autoComplete,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  options: Opt[];
  invalid?: boolean;
  describedBy?: string;
  inputMode?: "text" | "search";
  autoComplete?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = `${id}-list`;
  const shown = open ? options : [];

  function pick(o: Opt) {
    onChange(o.label);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="hero-search__field">
      <label htmlFor={id} className="hero-search__label">
        {label}
      </label>
      <input
        id={id}
        className="hero-search__input"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 && shown[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoComplete={autoComplete || "off"}
        inputMode={inputMode}
        enterKeyHint="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, options.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, -1));
          } else if (e.key === "Enter" && open && active >= 0 && shown[active]) {
            e.preventDefault(); // pick the suggestion; a second Enter submits
            pick(shown[active]);
          } else if (e.key === "Escape") {
            if (open) {
              e.preventDefault();
              setOpen(false);
              setActive(-1);
            }
          }
        }}
      />
      <ul id={listId} role="listbox" aria-label={`${label} suggestions`} className="hero-search__list" hidden={shown.length === 0}>
        {shown.map((o, i) => (
          <li
            key={o.value}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            className="hero-search__option"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(o)}
            onMouseEnter={() => setActive(i)}
          >
            <span>{o.label}</span>
            {o.hint && <span className="hero-search__hint">{o.hint}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Homepage hero search: "What?" (a service that clinics actually list) + "Where?" (city, state, ZIP or clinic).
 * It only looks up real clinics — submitting opens /find-clinic/ with the same filters, where each result links to
 * that clinic's official online scheduler. Nothing is booked here.
 */
export function HeroSearch({ clinics, services }: { clinics: ClinicLite[]; services: ServiceOption[] }) {
  const router = useRouter();
  const [what, setWhat] = useState("");
  const [where, setWhere] = useState("");
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<"what" | "where" | null>(null);
  const uid = useId();
  const whatId = `${uid}-what`;
  const whereId = `${uid}-where`;
  const errId = `${uid}-err`;
  const helpId = `${uid}-help`;

  const places = useMemo(() => {
    const cities = new Map<string, number>();
    const states = new Map<string, number>();
    for (const c of clinics) {
      cities.set(`${c.city}, ${c.state}`, (cities.get(`${c.city}, ${c.state}`) || 0) + 1);
      states.set(c.stateFull, (states.get(c.stateFull) || 0) + 1);
    }
    const hint = (n: number) => `${n} clinic${n === 1 ? "" : "s"}`;
    return [...[...cities].map(([k, n]) => ({ value: k, label: k, hint: hint(n) })), ...[...states].map(([k, n]) => ({ value: k, label: k, hint: hint(n) }))];
  }, [clinics]);

  const whatOptions = useMemo(() => {
    const t = norm(what);
    return services
      .filter((o) => !t || norm(o.label).includes(t))
      .slice(0, 8)
      .map((o) => ({ value: o.key, label: o.label, hint: `${o.count} clinic${o.count === 1 ? "" : "s"}` }));
  }, [services, what]);

  const whereOptions = useMemo(() => {
    const t = norm(where);
    if (!t || /^\d+$/.test(t)) return [];
    return places.filter((o) => norm(o.label).includes(t)).slice(0, 8);
  }, [places, where]);

  /** Exact (case-insensitive) or unambiguous prefix match to a listed service. */
  function resolveService(text: string) {
    const t = norm(text);
    if (!t) return { key: "", label: "" };
    const exact = services.find((o) => norm(o.label) === t);
    if (exact) return exact;
    const pre = services.filter((o) => norm(o.label).startsWith(t));
    return pre.length === 1 ? pre[0] : null;
  }

  function fail(field: "what" | "where", msg: string) {
    setError(msg);
    setErrorField(field);
    document.getElementById(field === "what" ? whatId : whereId)?.focus();
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const svc = resolveService(what);
    const place = where.trim();
    if (!svc) return fail("what", `“${what.trim()}” isn’t a service our clinics list. Pick one from the suggestions, or leave “What?” blank for any service.`);
    if (!place && !svc.key) return fail("where", "Enter a city, state or ZIP code to find clinics near you.");
    if (place && !/^\d{5}$/.test(place) && /^\d+$/.test(place)) return fail("where", "ZIP codes need 5 digits.");
    if (place) {
      const { results } = searchClinics(clinics, place, "", null, svc.key, svc.label);
      if (!results.length)
        return fail(
          "where",
          svc.key
            ? `No HealthSource clinic matching “${place}” lists ${svc.label}. Try a nearby city, a state, a ZIP code, or any service.`
            : `No HealthSource clinic matches “${place}”. Try a nearby city, a state, or a ZIP code.`,
        );
    }
    setError("");
    setErrorField(null);
    const sp = new URLSearchParams();
    if (place) sp.set("q", place);
    if (svc.key) sp.set("service", svc.key);
    router.push(`/find-clinic/?${sp.toString()}`);
  }

  return (
    <form className="hero-search" role="search" aria-label="Find a HealthSource clinic" onSubmit={onSubmit} noValidate>
      <div className="hero-search__bar">
        <div className="hero-search__cell">
          <Combo
            id={whatId}
            label="What?"
            placeholder="Any service, e.g. Laser Therapy"
            value={what}
            onChange={(v) => {
              setWhat(v);
              if (errorField === "what") setError("");
            }}
            options={whatOptions}
            invalid={errorField === "what"}
            describedBy={errorField === "what" ? errId : helpId}
          />
        </div>
        <span className="hero-search__divider" aria-hidden="true" />
        <div className="hero-search__cell">
          <Combo
            id={whereId}
            label="Where?"
            placeholder="City, state or ZIP code"
            value={where}
            onChange={(v) => {
              setWhere(v);
              if (errorField === "where") setError("");
            }}
            options={whereOptions}
            invalid={errorField === "where"}
            describedBy={errorField === "where" ? errId : helpId}
            autoComplete="address-level2"
          />
        </div>
        <button type="submit" className="btn hero-search__submit">
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="7" cy="7" r="4.75" />
            <path d="M10.5 10.5 14 14" strokeLinecap="round" />
          </svg>
          Search
        </button>
      </div>
      <p id={errId} className="hero-search__error" role="alert" hidden={!error}>
        {error}
      </p>
      <p id={helpId} className="hero-search__help">
        Find care close to home. Book your visit with HealthSource.
      </p>
    </form>
  );
}

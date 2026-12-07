"use client";

import { PHONE } from "@/lib/contact";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/site-url";

type NavLink = { label: string; href: string; external?: boolean };
type PainGroup = { label: string; href: string; items: { label: string; href: string }[] };

const PRIMARY: NavLink[] = [
  { label: "Services", href: "/service/" },
  { label: "About HealthSource", href: "/about-healthsource/" },
  { label: "Healthy Living", href: "/blog/" },
  { label: "Find a Clinic", href: "/find-clinic/" },
];

/**
 * Official HealthSource logo pair: square HS-only mark (128×128, letters from the official mark) + horizontal
 * lockup (245×55). `adaptive` renders both lockup variants — white tagline over the hero, official navy tagline on
 * the white scrolled bar — and CSS shows the right one (no image swap on scroll). The dark menu uses the white one.
 */
export function BrandLogo({ size = "md", adaptive = false }: { size?: "md" | "sm"; adaptive?: boolean }) {
  const markH = size === "sm" ? 34 : 44;
  const fullH = size === "sm" ? 24 : 30;
  const fullW = Math.round((fullH * 245) / 55);
  return (
    <span className="brand-logo" aria-hidden="true">
      <Image src={assetPath("/brand/HealthSource-HS-mark.svg")} alt="" width={markH} height={markH} unoptimized preload loading="eager" className="brand-logo__mark" />
      <Image src={assetPath("/brand/HealthSource-Logo-full-reversed.svg")} alt="" width={fullW} height={fullH} unoptimized preload loading="eager" className="brand-logo__full brand-logo__full--on-dark" />
      {adaptive && (
        <Image src={assetPath("/brand/HealthSource-Logo-full.svg")} alt="" width={fullW} height={fullH} unoptimized preload loading="eager" className="brand-logo__full brand-logo__full--on-light" />
      )}
    </span>
  );
}

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} <span aria-hidden="true">↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

type NavTone = "photo" | "gradient" | "light" | "dark";

function parseRgb(c: string) {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return { r, g, b, a };
}
const luminance = ({ r, g, b }: { r: number; g: number; b: number }) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/**
 * Finds the section behind the header's bottom edge. Explicit `data-nav-theme` (photo / gradient / light / dark)
 * wins; otherwise the nearest full-width element with an opaque background decides (cards narrower than 60% of the
 * viewport are ignored), with light/dark chosen by luminance.
 */
function sampleNavTheme(header: HTMLElement, y: number): { tone: NavTone; bg: string | null; el: Element | null } {
  const x = Math.round(window.innerWidth / 2);
  const stack = document.elementsFromPoint(x, y).filter((el) => !header.contains(el) && !el.closest("#site-menu, .site-menu-backdrop"));
  const top = stack[0];
  if (!top) return { tone: "light", bg: "#ffffff", el: null };
  const explicit = top.closest<HTMLElement>("[data-nav-theme]");
  for (let el: HTMLElement | null = top as HTMLElement; el && el !== document.documentElement; el = el.parentElement) {
    if (explicit && (el === explicit || !explicit.contains(el))) break;
    const c = parseRgb(getComputedStyle(el).backgroundColor);
    if (c && c.a > 0.9 && el.getBoundingClientRect().width >= window.innerWidth * 0.6) {
      return { tone: luminance(c) < 0.5 ? "dark" : "light", bg: `rgb(${c.r}, ${c.g}, ${c.b})`, el };
    }
  }
  if (explicit) {
    const t = explicit.dataset.navTheme as NavTone;
    if (t === "photo" || t === "gradient") return { tone: t, bg: null, el: explicit };
    const c = parseRgb(getComputedStyle(explicit).backgroundColor);
    return { tone: t, bg: c && c.a > 0.9 ? `rgb(${c.r}, ${c.g}, ${c.b})` : t === "dark" ? "#000000" : "#ffffff", el: explicit };
  }
  const body = parseRgb(getComputedStyle(document.body).backgroundColor);
  return body ? { tone: luminance(body) < 0.5 ? "dark" : "light", bg: `rgb(${body.r}, ${body.g}, ${body.b})`, el: document.body } : { tone: "light", bg: "#ffffff", el: null };
}

/**
 * Opaque themes follow the section under the bar's bottom edge. A transparent bar (photo / gradient) is only used
 * when that same section also sits under the bar's top edge — otherwise part of the bar would show the previous
 * section through it, so the bar keeps the opaque theme of the section above until the hand-over is complete.
 */
function detectNavTheme(header: HTMLElement): { tone: NavTone; bg: string | null } {
  const r = header.getBoundingClientRect();
  const bottom = sampleNavTheme(header, Math.max(1, r.bottom - 2));
  if (bottom.tone === "photo" || bottom.tone === "gradient") {
    const top = sampleNavTheme(header, Math.max(1, r.top + 2));
    if (top.el !== bottom.el) return { tone: top.tone === "photo" || top.tone === "gradient" ? "dark" : top.tone, bg: top.bg ?? "#000000" };
  }
  return { tone: bottom.tone, bg: bottom.bg };
}

export function Header({ secondary, painGroups }: { secondary: NavLink[]; painGroups: PainGroup[] }) {
  const [open, setOpen] = useState(false);
  const [painOpen, setPainOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Close whenever the route changes (adjusting state during render, per React docs).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
    setPainOpen(false);
  }

  // Section-aware bar: match whatever full-width section is directly under the header.
  const headerRef = useRef<HTMLElement>(null);
  const [tone, setTone] = useState<NavTone>("photo");
  const [navBg, setNavBg] = useState<string | null>(null);
  useEffect(() => {
    let raf = 0;
    const run = () => {
      raf = 0;
      setScrolled(window.scrollY > 24);
      const header = headerRef.current;
      if (!header) return;
      const t = detectNavTheme(header);
      setTone(t.tone);
      setNavBg(t.bg);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    run();
    // route content may still be rendering: re-check shortly after navigation
    const late = window.setTimeout(run, 250);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(late);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden"; // the panel scrolls, the page behind it doesn't
    // focus the first *visible* control (the panel logo is hidden on desktop)
    const firstVisible = Array.from(panel?.querySelectorAll<HTMLElement>("a, button") || []).find((el) => el.offsetParent !== null);
    // the panel slides in; wait a frame so it is focusable
    requestAnimationFrame(() => firstVisible?.focus());

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>("a, button")).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      root.style.overflow = prevOverflow;
    };
  }, [open]);

  const closeAndReturn = () => {
    setOpen(false);
    toggleRef.current?.focus();
  };
  // pages without a dark hero (the clinic finder) use the compact bar height from the very top
  const solidAtTop = !!pathname?.startsWith("/find-clinic");
  const current = (href: string) => (href === "/" ? pathname === "/" : !!pathname?.startsWith(href));
  const aria = (href: string) => (current(href) ? ("page" as const) : undefined);

  return (
    <>
      <header
        ref={headerRef}
        className="site-nav"
        data-scrolled={scrolled || solidAtTop}
        data-tone={tone}
        data-open={open}
        style={navBg ? ({ "--nav-bg": navBg } as React.CSSProperties) : undefined}
      >
        <div className="container site-nav__bar">
          <Link href="/" className="site-nav__brand" aria-label="HealthSource Chiropractic — home">
            <BrandLogo adaptive />
          </Link>
          <div className="site-nav__actions">
            <Link href="/find-clinic/" className="site-nav__find" aria-current={aria("/find-clinic/")}>
              Find a Clinic
            </Link>
            <a href={PHONE.href} className="site-nav__phone" aria-label={`Call ${PHONE.display}`}>
              <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M3.2 1.8h2.6l1.2 3.1-1.6 1.1a8.6 8.6 0 0 0 4.6 4.6l1.1-1.6 3.1 1.2v2.6c0 .7-.6 1.3-1.3 1.3C6.7 14.1 1.9 9.3 1.9 3.1c0-.7.6-1.3 1.3-1.3Z" strokeLinejoin="round" />
              </svg>
              <span className="site-nav__phone-num">{PHONE.display}</span>
            </a>
            <button ref={toggleRef} type="button" className="site-nav__menu" aria-expanded={open} aria-controls="site-menu" aria-haspopup="dialog" onClick={() => setOpen(true)}>
              MENU
              <span className="site-nav__dots" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="site-menu-backdrop" data-open={open} onClick={() => setOpen(false)} aria-hidden="true" />
      <div
        ref={panelRef}
        id="site-menu"
        className="site-menu"
        data-open={open}
        role="dialog"
        aria-modal="true"
        aria-label="Site menu"
        inert={!open}
      >
        <div className="site-menu__top">
          {/* the main bar already shows the logo on desktop; the panel keeps it only on small screens */}
          <Link href="/" className="site-nav__brand site-menu__brand" aria-label="HealthSource Chiropractic — home">
            <BrandLogo size="sm" />
          </Link>
          <button type="button" className="site-menu__close" onClick={closeAndReturn}>
            CLOSE
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M3 3l10 10M13 3 3 13" strokeLinecap="square" />
            </svg>
          </button>
        </div>

        <nav aria-label="Primary">
          <ul className="site-menu__primary">
            <li>
              <button type="button" className="site-menu__link" aria-expanded={painOpen} aria-controls="site-menu-pain" data-current={current("/pain-injuries/") || undefined} onClick={() => setPainOpen((v) => !v)}>
                Pain + Injuries
                <svg className="site-menu__chev" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M3.5 6 8 10.5 12.5 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <div id="site-menu-pain" className="site-menu__sub" hidden={!painOpen}>
                {painGroups.map((g) => (
                  <div key={g.href}>
                    <Link href={g.href} className="site-menu__group" aria-current={aria(g.href)}>
                      {g.label}
                    </Link>
                    <ul>
                      {g.items.map((i) => (
                        <li key={i.href}>
                          <Link href={i.href} aria-current={aria(i.href)}>
                            {i.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <Link href="/pain-injuries/" className="site-menu__group site-menu__all">
                  All pain + injuries →
                </Link>
              </div>
            </li>
            {PRIMARY.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="site-menu__link" aria-current={aria(l.href)}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="site-menu__foot">
          <p className="site-menu__label">More from HealthSource</p>
          <ul className="site-menu__secondary">
            {secondary.map((l) => (
              <li key={l.href}>
                {l.external ? (
                  <Ext href={l.href}>{l.label}</Ext>
                ) : (
                  <Link href={l.href} aria-current={aria(l.href)}>
                    {l.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <div className="site-menu__ctas">
            <Link href="/schedule-appointment/" className="btn btn--brand site-menu__cta">
              Schedule Appointment
            </Link>
            <a href={PHONE.href} className="site-menu__phone">
              Call {PHONE.display}
            </a>
          </div>
        </div>
      </div>
    </>
  );
}

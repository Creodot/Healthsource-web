"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * Closing-CTA tile with a "spotlight fill" hover:
 * a white disc hidden at scale(0) grows to scale(2) behind the content while the text turns black
 * (timing lives in globals.css → `.cta-tile`). On desktop with a fine pointer the disc is centred on
 * the cursor: it snaps under the pointer on enter, then trails it with a 70 ms exponential smoothing,
 * and stays where the pointer left while it shrinks back. Touch / narrow screens keep it centred.
 */
const SMOOTHING_MS = 70;
const FOLLOW_QUERY = "(min-width: 992px) and (hover: hover) and (pointer: fine)";
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function attachFollow(el: HTMLElement) {
  let x = 0;
  let y = 0;
  let tx = 0;
  let ty = 0;
  let cx = 0;
  let cy = 0;
  let inside = false;
  let raf = 0;
  let last = 0;

  const write = () => {
    el.style.setProperty("--cta-x", `${x.toFixed(2)}px`);
    el.style.setProperty("--cta-y", `${y.toFixed(2)}px`);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const tick = (now: number) => {
    const dt = Math.min(now - last, 100);
    last = now;
    const dx = tx - x;
    const dy = ty - y;
    if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) {
      x = tx;
      y = ty;
      write();
      raf = 0;
      return;
    }
    const k = 1 - Math.exp(-dt / SMOOTHING_MS);
    x += dx * k;
    y += dy * k;
    write();
    raf = requestAnimationFrame(tick);
  };
  const aim = (e: PointerEvent) => {
    tx = e.clientX - cx;
    ty = e.clientY - cy;
  };

  const onEnter = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !window.matchMedia(FOLLOW_QUERY).matches) return;
    const r = el.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    inside = true;
    aim(e);
    stop();
    x = tx; // snap under the pointer on entry
    y = ty;
    write();
  };
  const onMove = (e: PointerEvent) => {
    if (!inside) return;
    aim(e);
    if (window.matchMedia(REDUCED_QUERY).matches) {
      x = tx;
      y = ty;
      write();
      return;
    }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };
  // leave: the disc stays where the pointer exited while it shrinks back
  const onLeave = () => {
    inside = false;
  };
  // keyboard focus: grow from the tile centre
  const onFocus = () => {
    if (inside) return;
    stop();
    x = y = tx = ty = 0;
    write();
  };

  el.addEventListener("pointerenter", onEnter);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerleave", onLeave);
  el.addEventListener("focus", onFocus);
  return () => {
    stop();
    el.removeEventListener("pointerenter", onEnter);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerleave", onLeave);
    el.removeEventListener("focus", onFocus);
  };
}

export function CtaTile({ href, children }: { href: string; children: React.ReactNode }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => (ref.current ? attachFollow(ref.current) : undefined), []);
  return (
    <Link ref={ref} href={href} className="cta-tile">
      <span className="cta-tile__bg" aria-hidden="true" />
      {children}
    </Link>
  );
}

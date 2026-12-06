"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LMap, LayerGroup, Marker, Circle } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { ClinicLite } from "@/lib/content";
import type { Origin } from "@/lib/clinic-search";

type Pin = { c: ClinicLite; n: number | null };

/**
 * Real geographic map (OpenStreetMap tiles via Leaflet, no API key) with one pin per result.
 * Pins are numbered to match the list; hovering/focusing a list row highlights its pin and choosing a pin
 * highlights + scrolls to its row. If tiles can't load, the map is replaced by an explanatory message.
 */
export function ClinicMap({
  pins,
  active,
  onPick,
  origin,
  visible = true,
}: {
  pins: Pin[];
  active: string | null;
  onPick: (slug: string) => void;
  origin: Origin;
  visible?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const originLayer = useRef<Circle | null>(null);
  const L = useRef<typeof import("leaflet") | null>(null);
  const fit = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [hint, setHint] = useState(false);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  // create the map once (Leaflet needs `window`, so it is imported on the client only)
  useEffect(() => {
    let cancelled = false;
    let loaded = 0;
    let failed = 0;
    let detachGestures: (() => void) | null = null;
    let hintTimer = 0;
    import("leaflet").then((mod) => {
      if (cancelled || !box.current || map.current) return;
      const Lf = (mod as unknown as { default?: typeof import("leaflet") }).default || mod;
      L.current = Lf;
      const m = Lf.map(box.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true, worldCopyJump: false, zoomSnap: 0.25 }).setView([39.5, -96], 4);
      const tiles = Lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      });
      tiles.on("tileload", () => {
        loaded++;
      });
      tiles.on("tileerror", () => {
        failed++;
        if (failed >= 4 && loaded === 0) setTilesFailed(true);
      });
      tiles.addTo(m);
      m.attributionControl.setPrefix(false);
      layer.current = Lf.layerGroup().addTo(m);
      map.current = m;
      detachGestures = attachZoomGestures(box.current, m, () => {
        setHint(true);
        clearTimeout(hintTimer);
        hintTimer = window.setTimeout(() => setHint(false), 1400);
      });
      setReady(true);
    });
    return () => {
      cancelled = true;
      detachGestures?.();
      clearTimeout(hintTimer);
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // (re)draw pins and fit the view whenever the result set changes
  useEffect(() => {
    const Lf = L.current;
    const m = map.current;
    if (!ready || !Lf || !m || !layer.current) return;
    layer.current.clearLayers();
    markers.current.clear();
    for (const { c, n } of pins) {
      const icon = Lf.divIcon({
        className: "map-pin-wrap",
        html: `<span class="map-pin${n ? " map-pin--num" : ""}">${n ?? ""}</span>`,
        iconSize: n ? [28, 28] : [14, 14],
        iconAnchor: n ? [14, 14] : [7, 7],
      });
      const mk = Lf.marker([c.lat, c.lng], { icon, title: c.name, alt: c.name, keyboard: true, riseOnHover: true });
      mk.bindTooltip(`<strong>${c.name.replace(/</g, "&lt;")}</strong><br>${c.city}, ${c.state}`, { direction: "top", offset: [0, n ? -14 : -7] });
      mk.on("click", () => onPickRef.current(c.slug));
      mk.addTo(layer.current);
      markers.current.set(c.slug, mk);
    }
    originLayer.current?.remove();
    originLayer.current = null;
    if (origin) {
      originLayer.current = Lf.circle([origin.lat, origin.lng], { radius: origin.approximate ? 15000 : 1200, color: "#1d252d", weight: 2, fillOpacity: 0.08, dashArray: origin.approximate ? "6 6" : undefined }).addTo(m);
    }
    const pts = pins.map(({ c }) => Lf.latLng(c.lat, c.lng));
    if (origin) pts.push(Lf.latLng(origin.lat, origin.lng));
    fit.current = () => {
      m.invalidateSize();
      if (pts.length === 1) m.setView(pts[0], 12);
      else if (pts.length > 1) m.fitBounds(Lf.latLngBounds(pts), { padding: [28, 28], maxZoom: 12 });
      else m.setView([39.5, -96], 4);
    };
    // fit once layout has settled (the panel is sticky and may still be sizing)
    requestAnimationFrame(() => fit.current?.());
  }, [pins, origin, ready]);

  // highlight the active clinic's pin and keep it in view
  useEffect(() => {
    const m = map.current;
    markers.current.forEach((mk, slug) => {
      const el = mk.getElement()?.querySelector(".map-pin");
      el?.classList.toggle("is-active", slug === active);
      mk.setZIndexOffset(slug === active ? 1000 : 0);
    });
    if (!active || !m) return;
    const mk = markers.current.get(active);
    if (mk && !m.getBounds().pad(-0.1).contains(mk.getLatLng())) m.panTo(mk.getLatLng(), { animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches });
  }, [active, pins, ready]);

  // Leaflet must re-measure when the map becomes visible (mobile List/Map toggle)
  useEffect(() => {
    if (visible && map.current) requestAnimationFrame(() => fit.current?.());
  }, [visible]);

  // re-fit when the panel itself changes size (e.g. hidden on mobile until "Map" is chosen)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let w = 0;
    const ro = new ResizeObserver(() => {
      const nw = el.offsetWidth;
      if (nw > 0 && w === 0) fit.current?.();
      w = nw;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="clinic-map" role="region" aria-label="Map of matching clinics">
      <div ref={box} className="clinic-map__canvas" hidden={tilesFailed} />
      <p className="clinic-map__hint" data-show={hint} aria-hidden="true">
        Pinch or use Ctrl/⌘ + scroll to zoom the map
      </p>
      {tilesFailed && (
        <div className="clinic-map__fallback" role="status">
          <p className="t-h5">Map unavailable right now</p>
          <p className="muted">Map tiles couldn’t load. Every matching clinic is still listed with its address, hours and directions link.</p>
        </div>
      )}
    </div>
  );
}

// WheelEvent.deltaMode (0 = pixels, 1 = lines, 2 = pages) → approximate pixels per delta unit
const DELTA_MODE_PX = [1, 16, 400];

/**
 * Map-local zoom gestures. Desktop browsers deliver a trackpad pinch over a normal element as page zoom:
 * Chrome/Edge/Firefox as a `wheel` event with `ctrlKey` set, Safari as non-standard `gesture*` events.
 * Here those are consumed (non-passive listeners on the map element only) and turned into map zoom around
 * the pointer, so pinching the map zooms the map and never the page. Ctrl/⌘ + mouse wheel does the same.
 * A plain wheel is left alone so the page/list keeps scrolling over the map (a hint explains how to zoom).
 * Touch pinch on phones/tablets is handled by Leaflet's own touch-zoom (it prevents the browser default).
 * Returns a cleanup function.
 */
function attachZoomGestures(el: HTMLElement, m: LMap, onPlainWheel: () => void) {
  let pending = 0;
  let anchor: { x: number; y: number } | null = null;
  let frame = 0;
  let gestureStart: number | null = null;
  const apply = () => {
    frame = 0;
    if (!anchor || !pending) return;
    const pt = m.mouseEventToContainerPoint({ clientX: anchor.x, clientY: anchor.y } as MouseEvent);
    const z = Math.max(m.getMinZoom(), Math.min(m.getMaxZoom(), m.getZoom() + pending));
    pending = 0;
    m.setZoomAround(pt, z, { animate: false });
  };
  const onWheel = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey)) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) onPlainWheel();
      return; // normal page scrolling
    }
    e.preventDefault(); // stop browser page zoom — this pinch belongs to the map
    if (gestureStart !== null) return; // Safari is already reporting this pinch as a gesture
    const px = e.deltaY * (DELTA_MODE_PX[e.deltaMode] ?? 1);
    // trackpad pinch sends many small deltas, a mouse wheel notch ~100px: ~1 zoom level per 100px, capped per event
    pending += Math.max(-1, Math.min(1, -px / 100));
    anchor = { x: e.clientX, y: e.clientY };
    if (!frame) frame = requestAnimationFrame(apply);
  };
  type GestureEvt = Event & { scale: number; clientX: number; clientY: number };
  const onGestureStart = (e: Event) => {
    e.preventDefault();
    gestureStart = m.getZoom();
  };
  const onGestureChange = (e: Event) => {
    e.preventDefault();
    const g = e as GestureEvt;
    if (gestureStart === null || !g.scale) return;
    const target = gestureStart + Math.log2(g.scale);
    anchor = { x: g.clientX, y: g.clientY };
    pending = target - m.getZoom();
    if (!frame) frame = requestAnimationFrame(apply);
  };
  const onGestureEnd = (e: Event) => {
    e.preventDefault();
    gestureStart = null;
  };
  const nonPassive: AddEventListenerOptions = { passive: false };
  el.addEventListener("wheel", onWheel, nonPassive);
  el.addEventListener("gesturestart", onGestureStart, nonPassive);
  el.addEventListener("gesturechange", onGestureChange, nonPassive);
  el.addEventListener("gestureend", onGestureEnd, nonPassive);
  return () => {
    cancelAnimationFrame(frame);
    el.removeEventListener("wheel", onWheel);
    el.removeEventListener("gesturestart", onGestureStart);
    el.removeEventListener("gesturechange", onGestureChange);
    el.removeEventListener("gestureend", onGestureEnd);
  };
}

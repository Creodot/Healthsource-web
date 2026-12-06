/**
 * Pure clinic search shared by the clinic finder and the homepage hero search.
 * No data imports here — callers pass the (slim) clinic list.
 */
import type { ClinicLite } from "./content";

export type Origin = { lat: number; lng: number; label: string; approximate?: boolean } | null;
export type ServiceOption = { key: string; label: string; count: number };

export function serviceKey(name: string) {
  return name
    .toLowerCase()
    .replace(/®/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function haversineMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function centroid(list: ClinicLite[]) {
  return { lat: list.reduce((s, c) => s + c.lat, 0) / list.length, lng: list.reduce((s, c) => s + c.lng, 0) / list.length };
}

/**
 * Filters + orders clinics. `service` is a service key; only clinics whose own page lists that service match
 * (clinics that publish no service list are excluded and counted in `withoutServiceList`).
 */
export function searchClinics(
  clinics: ClinicLite[],
  q: string,
  state: string,
  origin: Origin,
  service = "",
  serviceLabel = "",
) {
  let list = state ? clinics.filter((c) => c.state === state) : clinics;
  const query = norm(q);
  let note = "";
  let center: Origin = origin;

  if (/^\d{5}$/.test(query)) {
    const exact = list.filter((c) => c.zip === query);
    if (exact.length) {
      list = exact;
      note = `Clinics in ZIP code ${query}.`;
      center = center || { ...centroid(exact), label: query };
    } else {
      // No clinic in this ZIP: estimate the area from clinics sharing the ZIP prefix (approximate, offline).
      for (const len of [3, 2, 1]) {
        const same = list.filter((c) => c.zip.startsWith(query.slice(0, len)));
        if (same.length) {
          center = { ...centroid(same), label: `ZIP ${query} area`, approximate: true };
          note = `No clinic is listed in ZIP ${query}. Showing clinics nearest the surrounding ZIP area (approximate distances).`;
          break;
        }
      }
    }
  } else if (query) {
    const tokens = query.split(" ").filter((t) => t.length > 0);
    list = list.filter((c) => {
      const hay = norm(`${c.title} ${c.name} ${c.city} ${c.state} ${c.stateFull} ${c.zip} ${c.address} ${c.address2}`);
      return tokens.every((t) => hay.includes(t));
    });
    note = list.length ? `${list.length} clinic${list.length === 1 ? "" : "s"} matching “${q.trim()}”.` : "";
  }

  let withoutServiceList = 0;
  if (service) {
    withoutServiceList = list.filter((c) => !c.listsServices).length;
    list = list.filter((c) => c.services.includes(service));
    const label = serviceLabel || service;
    const lead = `${list.length} clinic${list.length === 1 ? "" : "s"} list${list.length === 1 ? "s" : ""} ${label}${query ? ` for “${q.trim()}”` : ""}.`;
    note = list.length ? `${lead}${note && /ZIP/.test(note) ? " " + note : ""}` : "";
    if (list.length && withoutServiceList) note += ` ${withoutServiceList} other matching clinic${withoutServiceList === 1 ? " doesn’t" : "s don’t"} publish a service list, so ${withoutServiceList === 1 ? "it isn’t" : "they aren’t"} shown — call to ask.`;
  }

  const withDist = list.map((c) => ({ c, d: center ? haversineMiles(center, c) : null }));
  if (center) withDist.sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
  else withDist.sort((a, b) => a.c.state.localeCompare(b.c.state) || a.c.title.localeCompare(b.c.title));
  if (!note && origin) note = `Clinics sorted by distance from ${origin.label}.`;
  return { results: withDist, note, center, withoutServiceList };
}

#!/usr/bin/env node
/**
 * Image quality upgrade: replaces WordPress size-variants (e.g. "photo-1024x683.jpg", "photo-625x340.png")
 * and converted copies ("photo-jpg.webp") with the genuine full-size upload of the SAME photograph,
 * fetched from www.healthsourcechiro.com/wp-content/uploads (allowed by robots.txt).
 *
 *  - candidates per image: "<base>-scaled.<ext>" (WordPress' 2560px master) only when the page used a scaled
 *    copy, then "<base>.<ext>" (the plain upload / true original)
 *  - only used when it is genuinely larger than what we have (never upscales)
 *  - encoded ONCE to a high-quality WebP master (long edge ≤ 2560px, q88); next/image then serves
 *    AVIF/WebP at the requested width, so the master itself is never sent to browsers as-is
 *  - all variants of one photograph point at one master (de-duplicated)
 *  - content JSON (pages/clinics/site) is repointed (src, w, h); `source` keeps the URL the page used
 *  - replaced files are moved to research/media-backup/ (reversible: scripts/upgrade-media.mjs --restore)
 *  - downloaded originals are cached outside the repo (default /tmp/hs-media-originals)
 *
 * Usage: node scripts/upgrade-media.mjs [--delay=250] [--cache=/tmp/hs-media-originals] [--dry] [--restore]
 * Writes research/media-upgrade.json (per-image before/after dimensions + bytes).
 */
import fs from "node:fs/promises";
import fss from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split("=")[1];
const DELAY = Number(arg("delay", 250));
const CACHE = arg("cache", "/tmp/hs-media-originals");
const DRY = process.argv.includes("--dry");
const RESTORE = process.argv.includes("--restore");
const PUB = path.join(ROOT, "public");
const BACKUP = path.join(ROOT, "research/media-backup");
const REPORT = path.join(ROOT, "research/media-upgrade.json");
const CONTENT = ["pages.json", "clinics.json", "site.json"].map((f) => path.join(ROOT, "src/content", f));
const UPLOADS = "https://www.healthsourcechiro.com/wp-content/uploads/";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36 (site-migration-crawler)";
const MAX_EDGE = 2560;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const walk = (node, fn) => {
  if (Array.isArray(node)) node.forEach((n) => walk(n, fn));
  else if (node && typeof node === "object") {
    fn(node);
    Object.values(node).forEach((v) => walk(v, fn));
  }
};

// ------------------------------------------------------------------ restore
if (RESTORE) {
  const report = JSON.parse(await fs.readFile(REPORT, "utf8"));
  const upgraded = report.items.filter((i) => i.upgraded);
  for (const f of CONTENT) {
    const data = JSON.parse(await fs.readFile(f, "utf8"));
    walk(data, (o) => {
      if (typeof o.src !== "string" || !o.source) return;
      const it = upgraded.find((i) => i.after.src === o.src && i.source === o.source);
      if (it) {
        Object.assign(o, { src: it.before.src, w: it.before.w, h: it.before.h });
        delete o.tw;
      }
    });
    await fs.writeFile(f, JSON.stringify(data));
  }
  for (const it of upgraded.filter((i) => i.backedUp)) {
    const from = path.join(BACKUP, it.before.src);
    if (fss.existsSync(from)) await fs.rename(from, path.join(PUB, it.before.src));
  }
  console.log("restored", new Set(upgraded.map((i) => i.after.src)).size, "masters' references");
  process.exit(0);
}

// ------------------------------------------------------------------ collect every raster referenced by content
const docs = await Promise.all(CONTENT.map(async (f) => ({ f, data: JSON.parse(await fs.readFile(f, "utf8")) })));
const refs = new Map(); // key src|source -> {src, source, w, h}
for (const d of docs)
  walk(d.data, (o) => {
    if (typeof o.src === "string" && o.src.startsWith("/media/") && !/\.svg$/i.test(o.src) && typeof o.source === "string" && o.source.includes("/wp-content/uploads/"))
      refs.set(o.src + "|" + o.source, { src: o.src, source: o.source, w: o.w, h: o.h });
  });

function candidates(source) {
  let rel = source.split("/wp-content/uploads/")[1].split("?")[0];
  const nitro = rel.match(/^(.*)-(jpe?g|png|gif)\.webp$/i);
  if (nitro) rel = `${nitro[1]}.${nitro[2]}`;
  const ext = path.extname(rel);
  const unscaled = rel
    .slice(0, -ext.length)
    .replace(/-\d{2,5}x\d{2,5}$/, "")
    .replace(/-scaled$/, "");
  // WordPress only creates "-scaled" masters for uploads over 2560px; the source URL tells us when one exists
  const order = /-scaled/.test(rel) ? [`${unscaled}-scaled${ext}`, `${unscaled}${ext}`] : [`${unscaled}${ext}`];
  return { key: unscaled + ext.toLowerCase(), urls: order.map((r) => UPLOADS + r) };
}

async function fetchOriginal(url) {
  const file = path.join(CACHE, url.split("/wp-content/uploads/")[1]);
  if (fss.existsSync(file)) return file;
  if (fss.existsSync(file + ".miss")) return null;
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(DELAY);
    let res;
    try {
      res = await fetch(url, { headers: { "user-agent": UA, accept: "image/*" }, signal: AbortSignal.timeout(30000) });
    } catch {
      continue;
    }
    if (res.status === 429 || res.status === 503) {
      const ra = Number(res.headers.get("retry-after"));
      console.log(`  ${res.status} (retry-after ${ra || "-"}) ${url.split("/uploads/")[1]}`);
      await sleep((ra > 0 ? ra * 1000 : 8000 * 2 ** attempt) + 500);
      continue;
    }
    await fs.mkdir(path.dirname(file), { recursive: true });
    const type = res.headers.get("content-type") || "";
    if (!res.ok || !type.startsWith("image/")) {
      await fs.writeFile(file + ".miss", String(res.status));
      return null;
    }
    await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
    return file;
  }
  return null;
}

// ------------------------------------------------------------------ fetch + encode one master per photograph
const groups = new Map(); // key -> { urls, refs[] }
for (const r of refs.values()) {
  const c = candidates(r.source);
  if (!groups.has(c.key)) groups.set(c.key, { urls: c.urls, refs: [] });
  groups.get(c.key).refs.push(r);
}
console.log(`${refs.size} raster references, ${groups.size} distinct photographs`);

const items = [];
let n = 0;
for (const [key, g] of groups) {
  n++;
  if (n % 25 === 0) console.log(`… ${n}/${groups.size}`);
  let orig = null;
  let meta = null;
  for (const u of g.urls) {
    const f = await fetchOriginal(u);
    if (!f) continue;
    try {
      meta = await sharp(f).metadata();
      orig = { url: u, file: f, bytes: (await fs.stat(f)).size };
      break;
    } catch {
      /* not decodable */
    }
  }
  const ow = meta ? (meta.orientation >= 5 ? meta.height : meta.width) : 0;
  const oh = meta ? (meta.orientation >= 5 ? meta.width : meta.height) : 0;
  for (const r of g.refs) {
    const beforeBytes = fss.existsSync(path.join(PUB, r.src)) ? fss.statSync(path.join(PUB, r.src)).size : 0;
    items.push({ key, source: r.source, before: { src: r.src, w: r.w, h: r.h, bytes: beforeBytes }, original: orig ? { url: orig.url, w: ow, h: oh, bytes: orig.bytes } : null });
  }
  // upgrade each reference whose current file is meaningfully smaller than the genuine original
  if (!orig || ow < Math.min(...g.refs.map((r) => r.w)) * 1.15) continue;
  const scale = Math.min(1, MAX_EDGE / Math.max(ow, oh));
  const outRel = "/media/" + key.replace(/\.[a-z]+$/i, "") + "-full.webp";
  const out = path.join(PUB, outRel);
  let info = null;
  if (!DRY) {
    await fs.mkdir(path.dirname(out), { recursive: true });
    if (!fss.existsSync(out))
      info = await sharp(orig.file)
        .rotate()
        .resize({ width: Math.round(ow * scale), withoutEnlargement: true })
        .webp({ quality: 88, effort: 5, smartSubsample: true })
        .toFile(out);
    else info = await sharp(out).metadata();
  }
  const after = { src: outRel, w: info ? info.width : Math.round(ow * scale), h: info ? info.height : Math.round(oh * scale), bytes: info ? fss.statSync(out).size : 0 };
  for (const it of items.filter((i) => i.key === key && ow >= i.before.w * 1.15)) {
    it.upgraded = true;
    it.after = after;
  }
}

// ------------------------------------------------------------------ repoint content + back up replaced files
const up = new Map(items.filter((i) => i.upgraded).map((i) => [i.before.src + "|" + i.source, i.after]));
if (!DRY) {
  for (const d of docs) {
    walk(d.data, (o) => {
      const a = typeof o.src === "string" && up.get(o.src + "|" + o.source);
      if (a) Object.assign(o, { src: a.src, w: a.w, h: a.h, tw: o.tw ?? o.w });
    });
    await fs.writeFile(d.f, JSON.stringify(d.data));
  }
  // files no longer referenced anywhere in content or source code move to the backup folder
  const still = new Set();
  for (const d of docs) walk(d.data, (o) => typeof o.src === "string" && still.add(o.src));
  for (const it of items.filter((i) => i.upgraded)) {
    const p = path.join(PUB, it.before.src);
    if (still.has(it.before.src) || !fss.existsSync(p)) continue;
    const dest = path.join(BACKUP, it.before.src);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.rename(p, dest);
    it.backedUp = true;
  }
}

const upgraded = items.filter((i) => i.upgraded);
const summary = {
  references: items.length,
  photographs: groups.size,
  upgradedReferences: upgraded.length,
  upgradedPhotographs: new Set(upgraded.map((i) => i.key)).size,
  noLargerOriginal: items.filter((i) => i.original && !i.upgraded).length,
  originalUnavailable: items.filter((i) => !i.original).length,
};
await fs.writeFile(REPORT, JSON.stringify({ generated: new Date().toISOString(), summary, items }, null, 1));
console.log(summary);

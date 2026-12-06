#!/usr/bin/env node
/**
 * Finds higher-resolution copies of the SAME photograph uploaded under different file names
 * (e.g. a 1200px "Service-H1.jpg" crop that is also in the shoot as "OUW-HealthSource-1234.jpg").
 * Uses a 16x16 difference hash of the centre crop at several crop scales so tighter crops still match.
 * Only reports candidates; it never changes content.
 *
 * Usage: node scripts/find-same-photo.mjs <public/media/... target> [...more] [--cache=/tmp/hs-media-originals]
 */
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CACHE = (process.argv.find((a) => a.startsWith("--cache=")) || "--cache=/tmp/hs-media-originals").split("=")[1];
const targets = process.argv.slice(2).filter((a) => !a.startsWith("--"));

async function files(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await files(p)));
    else if (/\.(jpe?g|png|webp)$/i.test(e.name)) out.push(p);
  }
  return out;
}

async function dhash(file, crop = 1) {
  const img = sharp(file).rotate();
  const m = await img.metadata();
  const w = Math.round(m.width * crop);
  const h = Math.round(m.height * crop);
  const buf = await sharp(file)
    .rotate()
    .extract({ left: Math.round((m.width - w) / 2), top: Math.round((m.height - h) / 2), width: w, height: h })
    .grayscale()
    .resize(17, 16, { fit: "fill" })
    .raw()
    .toBuffer();
  const bits = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) bits.push(buf[y * 17 + x] > buf[y * 17 + x + 1] ? 1 : 0);
  return { bits, w: m.width, h: m.height, ar: m.width / m.height };
}
const dist = (a, b) => a.reduce((n, v, i) => n + (v !== b[i]), 0);

const pool = [...(await files(CACHE)), ...(await files(path.join(ROOT, "public/media")))];
const index = [];
for (const f of pool) {
  try {
    const crops = [];
    for (const c of [1, 0.9, 0.8, 0.7]) crops.push((await dhash(f, c)).bits);
    const m = await sharp(f).metadata();
    index.push({ f, crops, w: m.width, h: m.height });
  } catch {
    /* skip undecodable */
  }
}
for (const t of targets) {
  const th = await dhash(path.join(ROOT, t));
  const hits = index
    .filter((e) => e.w > th.w * 1.3)
    .map((e) => ({ f: e.f, w: e.w, h: e.h, d: Math.min(...e.crops.map((c) => dist(c, th.bits))) }))
    .filter((e) => e.d <= 40)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
  console.log(`\n${t} (${th.w}x${th.h})`);
  for (const h of hits) console.log(`  d=${h.d}/256  ${h.w}x${h.h}  ${h.f.replace(ROOT + "/", "")}`);
  if (!hits.length) console.log("  no larger copy of this photograph found");
}

#!/usr/bin/env node
/**
 * Downloads every public image referenced by extracted content (research/media-queue.json)
 * from www.healthsourcechiro.com/wp-content/uploads (allowed by robots.txt) into
 * public/media, normalising large rasters to WebP (max 1800px wide) with sharp.
 * Writes research/media-manifest.json: original URL -> { local, w, h } | { failed }.
 *
 * Usage: node scripts/download-media.mjs [--delay=250]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DEST = path.join(ROOT, 'public/media');
const MANIFEST = path.join(ROOT, 'research/media-manifest.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36 (site-migration-crawler)';
const DELAY = Number((process.argv.find((a) => a.startsWith('--delay=')) || '--delay=250').split('=')[1]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const queue = JSON.parse(await fs.readFile(path.join(ROOT, 'research/media-queue.json'), 'utf8'));
let manifest = {};
try {
  manifest = JSON.parse(await fs.readFile(MANIFEST, 'utf8'));
} catch {}

async function fetchBuf(url, attempt = 0) {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'image/avif,image/webp,image/*,*/*' } });
  if ((res.status === 429 || res.status === 503) && attempt < 4) {
    const ra = Number(res.headers.get('retry-after'));
    await sleep((ra > 0 ? ra * 1000 : 10000 * 2 ** attempt) + 500);
    return fetchBuf(url, attempt + 1);
  }
  if (!res.ok) return { status: res.status };
  return { status: res.status, buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') || '' };
}

/** NitroPack serves converted copies like "photo-jpg.webp"; the original upload is "photo.jpg". */
function candidates(item) {
  const list = [item.original];
  const m = item.original.match(/^(.*)-(jpe?g|png|gif)\.webp$/i);
  if (m) list.push(`${m[1]}.${m[2]}`);
  if (item.nitro) list.push(item.nitro);
  return [...new Set(list)];
}

let done = 0;
let failed = 0;
for (const item of queue) {
  if (manifest[item.original]?.local) continue;
  const rel = item.original.split('/wp-content/uploads/')[1];
  let got = null;
  let lastStatus = 0;
  for (const url of candidates(item)) {
    await sleep(DELAY);
    try {
      const r = await fetchBuf(url);
      lastStatus = r.status;
      if (r.buf && r.buf.length > 0 && !/text\/html/.test(r.type)) {
        got = r;
        break;
      }
    } catch (e) {
      lastStatus = String(e);
    }
  }
  if (!got) {
    manifest[item.original] = { failed: true, status: lastStatus };
    failed++;
    console.log('FAIL', lastStatus, item.original);
    continue;
  }
  const ext = path.extname(rel).toLowerCase();
  const dir = path.join(DEST, path.dirname(rel));
  await fs.mkdir(dir, { recursive: true });
  try {
    if (ext === '.svg') {
      const out = path.join(dir, path.basename(rel));
      await fs.writeFile(out, got.buf);
      const vb = got.buf.toString('utf8').match(/viewBox="[\d.\-]+\s+[\d.\-]+\s+([\d.]+)\s+([\d.]+)"/);
      manifest[item.original] = { local: '/media/' + rel, w: vb ? Math.round(+vb[1]) : 64, h: vb ? Math.round(+vb[2]) : 64 };
    } else {
      const img = sharp(got.buf, { animated: false });
      const metaIn = await img.metadata();
      const base = path.basename(rel, ext);
      const out = path.join(dir, `${base}.webp`);
      const info = await img
        .rotate()
        .resize({ width: Math.min(metaIn.width || 1800, 1800), withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(out);
      manifest[item.original] = { local: '/media/' + path.join(path.dirname(rel), `${base}.webp`), w: info.width, h: info.height };
    }
    done++;
    if (done % 25 === 0) console.log('downloaded', done);
  } catch (e) {
    manifest[item.original] = { failed: true, status: 'decode: ' + e.message };
    failed++;
    console.log('FAIL decode', item.original, e.message);
  }
  if ((done + failed) % 50 === 0) await fs.writeFile(MANIFEST, JSON.stringify(manifest, null, 2));
}
await fs.writeFile(MANIFEST, JSON.stringify(manifest, null, 2));
console.log(`media: ${done} new, ${failed} failed, ${Object.values(manifest).filter((m) => m.local).length} total local`);

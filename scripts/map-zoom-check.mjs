#!/usr/bin/env node
/**
 * Clinic-finder map gestures (Playwright + Chrome DevTools Protocol input):
 * trackpad pinch (= ctrl+wheel), Ctrl/⌘+wheel, plain wheel, Safari gesture events (synthetic) and
 * two-finger touch pinch on a phone. Asserts the MAP zoom changes while page zoom/visual viewport/layout
 * stay unchanged, and that gestures outside the map keep their browser default.
 * Usage: node scripts/map-zoom-check.mjs [base] [shotsDir]
 */
import { chromium } from 'playwright';
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const shots = process.argv[3] || '/tmp/hs-map-zoom-review';
const FINDER_URL = base + '/find-clinic/?q=California&service=wellness-club';
const results = []; const ok = (n, p, i = '') => results.push(`${p ? 'PASS' : 'FAIL'}  ${n}${i ? ' — ' + i : ''}`);
const b = await chromium.launch();

const mapZoom = (p) => p.evaluate(() => {
  const z = [...document.querySelectorAll('.leaflet-tile-container')].flatMap((c) => [...c.querySelectorAll('img.leaflet-tile')].map((t) => +t.src.split('/').at(-3))).filter(Number.isFinite);
  const scale = document.querySelector('.leaflet-proxy')?.style.transform.match(/scale\(([\d.e-]+)\)/)?.[1];
  return { tileZ: z.length ? Math.max(...z) : null, proxyScale: scale ? +(+scale).toPrecision(6) : null };
});
const pageState = (p) => p.evaluate(() => ({ vv: visualViewport.scale, dpr: devicePixelRatio, w: document.documentElement.clientWidth, sy: Math.round(scrollY) }));
const trackPrevent = (p) => p.evaluate(() => { window.__prev = []; addEventListener('wheel', (e) => window.__prev.push(e.defaultPrevented), { passive: true }); });
const lastPrevent = (p) => p.evaluate(() => window.__prev.at(-1));

// ---------------- desktop: ctrl-wheel (trackpad pinch), plain wheel, Safari gesture
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(FINDER_URL, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(p);
  await trackPrevent(p);
  const mb = await p.locator('.clinic-map__canvas').boundingBox();
  const cx = mb.x + mb.width / 2, cy = mb.y + mb.height / 2;
  const wheel = (x, y, dy, modifiers = 0) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy, modifiers });
  const before = await mapZoom(p); const s0 = await pageState(p);
  for (let i = 0; i < 6; i++) { await wheel(cx, cy, -40, 2 /* Ctrl */); await p.waitForTimeout(30); }
  await p.waitForTimeout(700);
  const afterIn = await mapZoom(p); const s1 = await pageState(p);
  ok('desktop: trackpad pinch-out (ctrl+wheel) over map zooms the MAP in', afterIn.tileZ > before.tileZ, `${JSON.stringify(before)} → ${JSON.stringify(afterIn)}`);
  ok('desktop: …browser default prevented (no page zoom)', (await lastPrevent(p)) === true);
  ok('desktop: …page zoom, visual viewport and layout unchanged', s1.vv === s0.vv && s1.dpr === s0.dpr && s1.w === s0.w && s1.sy === s0.sy, `${JSON.stringify(s0)} → ${JSON.stringify(s1)}`);
  await p.screenshot({ path: `${shots}/desktop-after-pinch-zoom-in.png` });
  for (let i = 0; i < 6; i++) { await wheel(cx, cy, 40, 2); await p.waitForTimeout(30); }
  await p.waitForTimeout(700);
  const afterOut = await mapZoom(p);
  ok('desktop: pinch-in zooms the map back out', afterOut.tileZ < afterIn.tileZ, `${afterIn.tileZ} → ${afterOut.tileZ}`);
  await wheel(cx, cy, -100, 4 /* Meta */); await p.waitForTimeout(700);
  ok('desktop: ⌘ + mouse wheel zooms the map', (await mapZoom(p)).tileZ > afterOut.tileZ && (await lastPrevent(p)) === true);
  // plain wheel over the map: page scrolls, map zoom unchanged, hint shown
  const z2 = await mapZoom(p); const sy0 = (await pageState(p)).sy;
  await wheel(cx, cy, 300); await p.waitForTimeout(500);
  const z3 = await mapZoom(p); const sy1 = (await pageState(p)).sy;
  ok('desktop: plain wheel over map scrolls the page (not prevented) and leaves map zoom alone', (await lastPrevent(p)) === false && sy1 > sy0 && z3.tileZ === z2.tileZ, `scrollY ${sy0}→${sy1}, z ${z2.tileZ}→${z3.tileZ}`);
  ok('desktop: hint explains Ctrl/⌘ or pinch to zoom', (await p.locator('.clinic-map__hint').getAttribute('data-show')) === 'true');
  await p.screenshot({ path: `${shots}/desktop-plain-wheel-hint.png` });
  // ctrl-wheel OUTSIDE the map is untouched (browser keeps page zoom)
  const lb = await p.locator('.cf__list').boundingBox();
  await wheel(lb.x + 100, Math.min(lb.y + 300, 800), -40, 2); await p.waitForTimeout(200);
  ok('desktop: ctrl+wheel outside the map is NOT prevented (normal page zoom kept)', (await lastPrevent(p)) === false);
  // Safari gesture events (synthetic — Chromium has no GestureEvent): the handler path
  const zs = await mapZoom(p);
  const gest = await p.evaluate(([x, y]) => {
    const el = document.querySelector('.clinic-map__canvas');
    const fire = (type, scale) => { const e = new Event(type, { bubbles: true, cancelable: true }); Object.assign(e, { scale, clientX: x, clientY: y }); el.dispatchEvent(e); return e.defaultPrevented; };
    return [fire('gesturestart', 1), fire('gesturechange', 1.5), fire('gesturechange', 2.2), fire('gestureend', 2.2)];
  }, [cx, cy]);
  await p.waitForTimeout(700);
  ok('desktop: Safari gesture events are consumed and zoom the map', gest.every(Boolean) && (await mapZoom(p)).tileZ > zs.tileZ, `${JSON.stringify(gest)} z ${zs.tileZ}→${(await mapZoom(p)).tileZ}`);
  // +/- controls
  const zc = (await mapZoom(p)).tileZ;
  const zoomOut = p.locator('.leaflet-control-zoom-out'); const zoomIn = p.locator('.leaflet-control-zoom-in');
  const uncovered = (pp) => pp.evaluate(() => { const c = document.querySelector('.leaflet-control-zoom-in'); const r = c.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { top: Math.round(r.top), visible: r.top >= 0 && r.bottom <= innerHeight, hitIsControl: !!hit && (hit === c || c.contains(hit)) }; });
  for (const y of [0, 300]) { await p.evaluate((yy) => scrollTo(0, yy), y); await p.waitForTimeout(300); const u = await uncovered(p); ok(`desktop short list (scrollY ${y}): +/− controls on screen, not covered by sticky nav/search bar`, u.visible && u.hitIsControl, JSON.stringify(u)); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
  {
    const p2 = await ctx.newPage(); await p2.goto(base + '/find-clinic/', { waitUntil: 'networkidle' }); await p2.waitForTimeout(600);
    for (const y of [0, 600, 1800]) { await p2.evaluate((yy) => scrollTo(0, yy), y); await p2.waitForTimeout(300); const u = await uncovered(p2); const barPinned = await p2.evaluate(() => getComputedStyle(document.querySelector('.cf__bar')).position); ok(`desktop long list (scrollY ${y}, bar ${barPinned}): map controls visible and uncovered`, u.visible && u.hitIsControl, JSON.stringify(u)); }
    await p2.screenshot({ path: `${shots}/desktop-long-list-scrolled.png` });
    await p2.close();
  }
  await zoomOut.click(); await p.waitForTimeout(700);
  await zoomIn.click(); await p.waitForTimeout(700); await zoomIn.click(); await p.waitForTimeout(900);
  ok('desktop: +/− controls zoom the map', (await mapZoom(p)).tileZ === zc + 1, `${zc} → ${(await mapZoom(p)).tileZ}`);
  // list hover / selection must not change zoom
  const zh = (await mapZoom(p)).proxyScale;
  await p.locator('.cf-row').nth(2).hover(); await p.waitForTimeout(600);
  await p.locator('.cf-row').nth(0).hover(); await p.waitForTimeout(600);
  ok('desktop: hovering list rows highlights pins without changing map zoom', (await mapZoom(p)).proxyScale === zh && (await p.locator('.map-pin.is-active').count()) === 1);
  ok('desktop: OpenStreetMap attribution present', /OpenStreetMap/.test(await p.locator('.leaflet-control-attribution').textContent()));
  ok('desktop: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------- mobile: native two-finger pinch on the map (Map view)
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const p = await ctx.newPage();
  await p.goto(FINDER_URL, { waitUntil: 'networkidle' });
  ok('mobile: List view first, map hidden', !(await p.locator('.cf__map').isVisible()));
  await p.getByRole('button', { name: 'Map' }).click(); await p.waitForTimeout(1000);
  ok('mobile: Map toggle shows the real map', await p.locator('.clinic-map__canvas').isVisible());
  const cdp = await ctx.newCDPSession(p);
  const mb = await p.locator('.clinic-map__canvas').boundingBox();
  const cx = mb.x + mb.width / 2, cy = mb.y + mb.height / 2;
  const z0 = await mapZoom(p); const s0 = await pageState(p);
  const pts = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(30) });
  for (let d = 40; d <= 150; d += 10) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(900);
  const z1 = await mapZoom(p); const s1 = await pageState(p);
  ok('mobile: two-finger pinch on the map zooms the MAP', z1.tileZ > z0.tileZ, `${z0.tileZ} → ${z1.tileZ}`);
  ok('mobile: …page visual viewport/layout unchanged', s1.vv === s0.vv && s1.w === s0.w, `${JSON.stringify(s0)} → ${JSON.stringify(s1)}`);
  await p.screenshot({ path: `${shots}/mobile-map-after-pinch.png` });
  await p.getByRole('button', { name: 'List' }).click(); await p.waitForTimeout(400);
  ok('mobile: List toggle returns to the rows', (await p.locator('.cf-row').first().isVisible()) && !(await p.locator('.cf__map').isVisible()));
  await p.screenshot({ path: `${shots}/mobile-list.png` });
  await ctx.close();
}
console.log(results.join('\n'));
await b.close();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);

#!/usr/bin/env node
/**
 * Verifies the closing-CTA tile hover ("spotlight fill") on both tiles:
 * entrance + exit timing, cursor follow, keyboard focus, touch and reduced motion.
 * Usage: node scripts/cta-hover-check.mjs http://localhost:3000 [screenshotDir]
 */
import { chromium } from 'playwright';

const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const shots = process.argv[3] || '/tmp/hs-shots';
const browser = await chromium.launch();
const results = [];
const ok = (name, pass, info = '') => results.push(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`);

const read = (page, i) =>
  page.evaluate((i) => {
    const t = document.querySelectorAll('.cta-tile')[i];
    const bg = t.querySelector('.cta-tile__bg');
    const cs = getComputedStyle(bg);
    const r = bg.getBoundingClientRect();
    return {
      t: performance.now(),
      scale: cs.scale === 'none' ? 1 : parseFloat(cs.scale),
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      color: getComputedStyle(t.querySelector('.t-h4')).color,
    };
  }, i);
const isBlack = (c) => c === 'rgb(0, 0, 0)';
const isWhite = (c) => c === 'rgb(255, 255, 255)';

async function samples(page, i, ms) {
  const out = [];
  const start = Date.now();
  while (Date.now() - start < ms) {
    out.push(await read(page, i));
    await page.waitForTimeout(16);
  }
  return out;
}
const firstTime = (arr, pred) => {
  const t0 = arr[0].t;
  const hit = arr.find(pred);
  return hit ? Math.round(hit.t - t0) : null;
};

// ------------------------------------------------------------ desktop
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.locator('.cta-tile').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  for (const i of [0, 1]) {
    const name = i === 0 ? 'Find a Clinic' : 'Schedule an Appointment';
    const box = await page.locator('.cta-tile').nth(i).boundingBox();
    const rest = await read(page, i);
    ok(`desktop ${name}: rest state hidden disc + white text`, rest.scale === 0 && isWhite(rest.color), `scale=${rest.scale} ${rest.color}`);

    // enter from outside, land at 25% / 40%
    await page.mouse.move(box.x + box.width * 0.25, box.y - 30);
    await page.waitForTimeout(200);
    const px = box.x + box.width * 0.25;
    const py = box.y + box.height * 0.4;
    await page.mouse.move(px, py, { steps: 3 });
    const inS = await samples(page, i, 950);
    const start = firstTime(inS, (s) => s.scale > 0.01);
    const full = firstTime(inS, (s) => s.scale >= 1.999);
    const colorStart = firstTime(inS, (s) => !isWhite(s.color));
    const black = firstTime(inS, (s) => isBlack(s.color));
    const mid = inS.find((s) => s.t - inS[0].t >= 400);
    ok(`desktop ${name}: entrance disc starts ≈0.1s`, start !== null && start >= 50 && start <= 220, `${start}ms`);
    ok(`desktop ${name}: entrance disc reaches scale 2 ≈0.7s`, full !== null && full >= 580 && full <= 860, `${full}ms`);
    ok(`desktop ${name}: entrance is ease-in (slow start)`, mid && mid.scale < 1, `scale@400ms=${mid?.scale.toFixed(2)}`);
    ok(`desktop ${name}: text starts darkening ≈0.2s, black ≈0.7s`, colorStart >= 150 && colorStart <= 360 && black >= 580 && black <= 860, `${colorStart}ms / ${black}ms`);
    const end = inS[inS.length - 1];
    ok(`desktop ${name}: disc snaps under cursor on entry`, Math.abs(end.cx - px) < 3 && Math.abs(end.cy - py) < 3, `centre ${end.cx.toFixed(0)},${end.cy.toFixed(0)} vs ${px.toFixed(0)},${py.toFixed(0)}`);
    await page.screenshot({ path: `${shots}/cta-${i}-hover.png` });

    // follow
    const fx = box.x + box.width * 0.7;
    const fy = box.y + box.height * 0.75;
    await page.mouse.move(fx, fy, { steps: 6 });
    await page.waitForTimeout(400);
    const f = await read(page, i);
    ok(`desktop ${name}: disc follows cursor`, Math.abs(f.cx - fx) < 3 && Math.abs(f.cy - fy) < 3, `centre ${f.cx.toFixed(0)},${f.cy.toFixed(0)} vs ${fx.toFixed(0)},${fy.toFixed(0)}`);

    // exit downward out of the section
    await page.mouse.move(fx, box.y + box.height + 80);
    const outS = await samples(page, i, 850);
    const shrink = firstTime(outS, (s) => s.scale < 1.99);
    const gone = firstTime(outS, (s) => s.scale <= 0.001);
    const white = firstTime(outS, (s) => isWhite(s.color));
    const midOut = outS.find((s) => s.t - outS[0].t >= 300);
    const last = outS[outS.length - 1];
    ok(`desktop ${name}: exit starts immediately`, shrink !== null && shrink <= 120, `${shrink}ms`);
    ok(`desktop ${name}: exit disc gone ≈0.6s`, gone !== null && gone >= 450 && gone <= 760, `${gone}ms`);
    ok(`desktop ${name}: exit is ease-in (holds then collapses)`, midOut && midOut.scale > 1.2, `scale@300ms=${midOut?.scale.toFixed(2)}`);
    ok(`desktop ${name}: text back to white ≈0.5s`, white !== null && white >= 350 && white <= 680, `${white}ms`);
    ok(`desktop ${name}: disc stays where pointer left`, Math.abs(last.cx - fx) < 3, `centre x ${last.cx.toFixed(0)}`);
  }
  // other tile untouched while hovering one
  const box0 = await page.locator('.cta-tile').first().boundingBox();
  await page.mouse.move(box0.x + 100, box0.y + 100, { steps: 3 });
  await page.waitForTimeout(900);
  ok('desktop: hovering one tile leaves the other at rest', (await read(page, 1)).scale === 0);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(900);

  // keyboard focus-visible
  await page.locator('.cta-tile').first().focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(900);
  const fk = await read(page, 0);
  const tbox = await page.locator('.cta-tile').first().boundingBox();
  const outline = await page.evaluate(() => { const a = getComputedStyle(document.activeElement, '::after'); return `${a.opacity} ${a.borderTopStyle} ${a.borderTopColor} z=${a.zIndex}`; });
  ok('keyboard: focus-visible fills tile from centre', fk.scale === 2 && isBlack(fk.color) && Math.abs(fk.cx - (tbox.x + tbox.width / 2)) < 3, `scale=${fk.scale} centre ${fk.cx.toFixed(0)}`);
  ok('keyboard: visible focus ring above the fill', /^1 solid rgb\(0, 0, 0\) z=2$/.test(outline), outline);
  await page.screenshot({ path: `${shots}/cta-focus.png` });
  await page.keyboard.press('Tab');
  await page.waitForTimeout(900);
  const blurred = await read(page, 0);
  ok('keyboard: blur reverses fill', blurred.scale === 0 && isWhite(blurred.color));
  await page.close();
}

// ------------------------------------------------------------ touch / mobile
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const tile = page.locator('.cta-tile').nth(1);
  await tile.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const box = await tile.boundingBox();
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.waitForTimeout(800);
  const h = await read(page, 1);
  ok('touch: no sticky hover fill', h.scale === 0, `scale=${h.scale}`);
  await page.mouse.down();
  await page.waitForTimeout(800); // same 0.6s grow as hover, no delay
  const a = await read(page, 1);
  ok('touch: pressed feedback fills from centre', a.scale === 2 && Math.abs(a.cx - (box.x + box.width / 2)) < 3, `scale=${a.scale} centre ${a.cx.toFixed(0)}`);
  await page.screenshot({ path: `${shots}/cta-touch-pressed.png` });
  await page.mouse.move(box.x + 40, box.y - 300);
  await page.mouse.up();
  await ctx.close();
}

// ------------------------------------------------------------ reduced motion
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const tile = page.locator('.cta-tile').first();
  await tile.scrollIntoViewIfNeeded();
  const box = await tile.boundingBox();
  await page.mouse.move(box.x + 200, box.y + 150, { steps: 2 });
  await page.waitForTimeout(60);
  const r = await read(page, 0);
  ok('reduced motion: state changes instantly (no animation)', r.scale === 2 && isBlack(r.color), `scale=${r.scale} ${r.color} after 60ms`);
  await page.mouse.move(box.x + 200, box.y + box.height + 100);
  await page.waitForTimeout(60);
  const o = await read(page, 0);
  ok('reduced motion: exit instant', o.scale === 0 && isWhite(o.color));
  await page.close();
}

console.log(results.join('\n'));
await browser.close();
process.exit(results.some((x) => x.startsWith('FAIL')) ? 1 : 0);

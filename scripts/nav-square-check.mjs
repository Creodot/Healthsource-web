#!/usr/bin/env node
/**
 * Checks the minimal dark navbar + full-height menu and the corner-radius rules:
 * moderate ≤8px corners (buttons + form shells exactly 8px, never pills), sharp logos / flush navbar, and round dots / icon controls.
 * Usage: node scripts/nav-square-check.mjs http://localhost:3000
 */
import { chromium } from 'playwright';

const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const b = await chromium.launch();
const results = [];
const ok = (n, p, i = '') => results.push(`${p ? 'PASS' : 'FAIL'}  ${n}${i ? ' — ' + i : ''}`);

const PAGES = ['/', '/find-clinic/', '/service/laser-therapy/', '/location/bismarck/', '/blog/', '/pain-injuries/', '/privacy-policy/', '/schedule-appointment/'];

for (const [label, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 375, height: 812 }]]) {
  const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
  const p = await ctx.newPage();
  for (const path of PAGES) {
    await p.goto(base + path, { waitUntil: 'networkidle' });
    const r = await p.evaluate(() => {
      // naturally round details: [selector, pseudo-element]
      const ROUND = [['.cta-tile__bg', null], ['.cta-tile__go', null], ['.arrow-link__icon', null], ['.video-link__play', null], ['.open-pill', '::before'], ['.map-pin', null], ['.cf-row__num', null], ['.svc-index__go', null]];
      const bad = [];
      const roundWrong = [];
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('svg') || el.closest('nextjs-portal')) continue;
        for (const pseudo of [null, '::before', '::after']) {
          const cs = getComputedStyle(el, pseudo);
          if (pseudo && cs.content === 'none') continue;
          const rad = parseFloat(cs.borderTopLeftRadius);
          const isRound = ROUND.some(([sel, ps]) => ps === pseudo && el.matches(sel));
          if (isRound) {
            if (cs.borderTopLeftRadius !== '50%') roundWrong.push(`${String(el.className).split(' ')[0]}${pseudo || ''}=${cs.borderTopLeftRadius}`);
            continue;
          }
          if (rad > 8) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}${pseudo || ''}=${cs.borderTopLeftRadius}`);
        }
      }
      const btns = [...document.querySelectorAll('.btn')].map((b) => getComputedStyle(b).borderTopLeftRadius);
      const logos = [...document.querySelectorAll('.brand-logo img, .cta__logo')].map((l) => getComputedStyle(l).borderTopLeftRadius);
      const nav = getComputedStyle(document.querySelector('.site-nav')).borderTopLeftRadius;
      const formEl = document.querySelector('.hero-search__bar');
      const form = formEl ? getComputedStyle(formEl).borderTopLeftRadius : null;
      return { bad: [...new Set(bad)], roundWrong: [...new Set(roundWrong)], btns: [...new Set(btns)], logos: [...new Set(logos)], nav, form, overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    ok(`${label} ${path}: no radius above 8px outside round details`, r.bad.length === 0, r.bad.slice(0, 6).join(', '));
    ok(`${label} ${path}: round details stay round`, r.roundWrong.length === 0, r.roundWrong.join(', '));
    ok(`${label} ${path}: buttons have moderate 8px corners`, r.btns.every((x) => x === '8px'), r.btns.join(',') || 'no .btn');
    ok(`${label} ${path}: navbar stays flush (0)`, r.nav === '0px', r.nav);
    if (r.form) ok(`${label} ${path}: hero form shell 8px`, r.form === '8px', r.form);
    ok(`${label} ${path}: logos sharp`, r.logos.every((x) => x === '0px'), r.logos.join(','));
    ok(`${label} ${path}: no sideways overflow`, r.overflow <= 1, `${r.overflow}px`);
  }

  await p.goto(base + '/', { waitUntil: 'networkidle' });
  const logo = await p.evaluate(() => [...document.querySelectorAll('.site-nav .brand-logo img')].filter((i) => i.offsetParent !== null).map((i) => {
    const r = i.getBoundingClientRect();
    return { src: i.getAttribute('src'), ratio: +(r.width / r.height).toFixed(3), natural: +(i.naturalWidth / i.naturalHeight).toFixed(3), w: Math.round(r.width), h: Math.round(r.height) };
  }));
  ok(`${label}: square mark left of horizontal lockup`, logo.length === 2 && /HS-mark\.svg/.test(logo[0].src) && /Logo-full-reversed\.svg/.test(logo[1].src), logo.map((l) => `${l.src.split('/').pop()} ${l.w}×${l.h}`).join(' | '));
  ok(`${label}: logos undistorted (square 1:1 mark, 245:55 lockup)`, Math.abs(logo[0].ratio - 1) < 0.02 && Math.abs(logo[1].ratio - 245 / 55) < 0.05, logo.map((l) => l.ratio).join(', '));
  const findVisible = await p.locator('.site-nav__find').isVisible();
  ok(`${label}: Find a Clinic link ${vp.width < 480 ? 'moves into menu' : 'visible in bar'}`, vp.width < 480 ? !findVisible : findVisible);

  // section-aware bar: matches the section under it, no shadow, hairline border, phone link on the right
  const navAt = async (sel, whollyUnder = false) => {
    await p.evaluate(([sel, whollyUnder]) => {
      const el = document.querySelector(sel);
      const h = document.querySelector('.site-nav').getBoundingClientRect().height;
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (whollyUnder ? -10 : h - 60), behavior: 'instant' });
    }, [sel, whollyUnder]);
    await p.waitForTimeout(700);
    return p.evaluate(() => {
      const n = document.querySelector('.site-nav');
      const cs = getComputedStyle(n);
      return {
        tone: n.dataset.tone,
        bg: cs.backgroundColor,
        fg: cs.color,
        shadow: cs.boxShadow,
        border: cs.borderBottomColor,
        lockup: [...n.querySelectorAll('.brand-logo__full')].filter((i) => i.offsetParent !== null).map((i) => i.getAttribute('src').split('/').pop()).join(),
      };
    });
  };
  const hero = await navAt('section.hero');
  ok(`${label}: transparent over the hero photo (reversed lockup)`, hero.tone === 'photo' && /0\)$|transparent/.test(hero.bg) && hero.lockup === 'HealthSource-Logo-full-reversed.svg', JSON.stringify(hero));
  const white = await navAt('section[aria-labelledby="about-title"]');
  ok(`${label}: white section → white bar, navy text, navy-tagline lockup`, white.bg === 'rgb(255, 255, 255)' && white.fg === 'rgb(29, 37, 45)' && white.lockup === 'HealthSource-Logo-full.svg', JSON.stringify(white));
  ok(`${label}: no drop shadow, hairline light border`, white.shadow === 'none' && /rgba\(29, 37, 45, 0\.08\)/.test(white.border), white.border);
  const black = await navAt('.services-intro');
  ok(`${label}: black section → exact black bar, white text, reversed lockup`, black.bg === 'rgb(0, 0, 0)' && black.fg === 'rgb(255, 255, 255)' && black.lockup === 'HealthSource-Logo-full-reversed.svg' && black.shadow === 'none' && /rgba\(255, 255, 255, 0\.1\)/.test(black.border), JSON.stringify(black));
  if (vp.width > 991) {
    const gray = await navAt('.svc-card:nth-child(2)');
    ok(`${label}: gray section → matching gray bar`, gray.bg === 'rgb(244, 244, 244)' && gray.fg === 'rgb(29, 37, 45)', JSON.stringify(gray));
  }
  const stats = await navAt('.info');
  ok(`${label}: black stats section → black bar`, stats.bg === 'rgb(0, 0, 0)' && stats.tone === 'dark', JSON.stringify(stats));
  const grad = await navAt('.cta', true);
  ok(`${label}: gradient CTA → transparent bar over the real gradient, white text`, grad.tone === 'gradient' && /0\)$|transparent/.test(grad.bg) && grad.fg === 'rgb(255, 255, 255)', JSON.stringify(grad));
  const foot = await navAt('.footer');
  ok(`${label}: footer → black bar`, foot.bg === 'rgb(0, 0, 0)', JSON.stringify(foot));
  const phone = await p.evaluate(() => { const a = document.querySelector('.site-nav__phone'); const num = a.querySelector('.site-nav__phone-num'); return { href: a.getAttribute('href'), label: a.getAttribute('aria-label'), numVisible: num.getBoundingClientRect().width > 2 }; });
  ok(`${label}: phone CTA tel:+18039390785 (${vp.width < 768 ? 'icon with label' : 'number visible'})`, phone.href === 'tel:+18039390785' && phone.label === 'Call (803) 939-0785' && (vp.width < 768 ? !phone.numVisible : phone.numVisible), JSON.stringify(phone));

  // menu over a black section: panel stays dark, bar theme restored after closing
  await navAt('.services-intro');
  await p.click('.site-nav__menu');
  await p.waitForTimeout(500);
  const m = await p.evaluate(() => ({
    bg: getComputedStyle(document.querySelector('#site-menu')).backgroundColor,
    brand: !!document.querySelector('#site-menu .site-menu__brand')?.offsetParent,
    secondaryTops: [...document.querySelectorAll('.site-menu__secondary li')].map((l) => Math.round(l.getBoundingClientRect().top)),
  }));
  ok(`${label}: menu panel dark`, m.bg === 'rgb(15, 16, 18)');
  ok(`${label}: panel logo ${vp.width >= 768 ? 'hidden on desktop' : 'kept on mobile'}`, vp.width >= 768 ? !m.brand : m.brand);
  ok(`${label}: “More from HealthSource” links stack one per row`, m.secondaryTops.length === 7 && m.secondaryTops.every((t, i, arr) => i === 0 || t > arr[i - 1]), m.secondaryTops.join(','));
  const chev = p.locator('#site-menu button[aria-controls="site-menu-pain"]');
  const rot0 = await p.evaluate(() => getComputedStyle(document.querySelector('.site-menu__chev')).transform);
  await chev.click();
  await p.waitForTimeout(450);
  const rot1 = await p.evaluate(() => getComputedStyle(document.querySelector('.site-menu__chev')).transform);
  ok(`${label}: Pain + Injuries chevron rotates when expanded (no “+”)`, (await p.locator('.site-menu__plus').count()) === 0 && rot0 === 'none' && /matrix\(-1, 0, 0, -1/.test(rot1), `${rot0} → ${rot1}`);
  await chev.click();
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  const after = await p.evaluate(() => ({ tone: document.querySelector('.site-nav').dataset.tone, focus: document.activeElement?.classList.contains('site-nav__menu') }));
  ok(`${label}: Escape closes menu, focus back on MENU, bar theme restored`, after.tone === 'dark' && after.focus, JSON.stringify(after));
  await navAt('section[aria-labelledby="about-title"]');

  // menu: open, scroll lock, accordion, backdrop close, focus return
  await p.click('.site-nav__menu');
  await p.waitForTimeout(500);
  const lock = await p.evaluate(() => document.documentElement.style.overflow);
  ok(`${label}: menu locks page scroll`, lock === 'hidden');
  const acc = p.locator('#site-menu button[aria-controls="site-menu-pain"]');
  await acc.click();
  await p.waitForTimeout(200);
  const subLinks = await p.locator('#site-menu-pain a').count();
  ok(`${label}: Pain + Injuries accordion lists conditions`, (await acc.getAttribute('aria-expanded')) === 'true' && subLinks >= 13, `${subLinks} links`);
  const scrollable = await p.evaluate(() => { const m = document.querySelector('#site-menu'); m.scrollTo(0, 99999); return m.scrollTop > 0 || m.scrollHeight <= m.clientHeight; });
  ok(`${label}: menu panel scrolls internally`, scrollable);
  const cta = await p.locator('#site-menu .site-menu__cta').isVisible();
  ok(`${label}: Schedule Appointment reachable in menu`, cta);
  if (vp.width > 600) {
    await p.mouse.click(100, 400); // backdrop
  } else {
    await p.locator('#site-menu .site-menu__close').click();
  }
  await p.waitForTimeout(500);
  const closed = (await p.getAttribute('.site-nav__menu', 'aria-expanded')) === 'false';
  const unlock = await p.evaluate(() => document.documentElement.style.overflow);
  ok(`${label}: ${vp.width > 600 ? 'backdrop click' : 'Close button'} closes menu and unlocks scroll`, closed && unlock === '');

  // menu link navigates (client side) and closes
  await p.click('.site-nav__menu');
  await p.waitForTimeout(400);
  await p.locator('#site-menu a', { hasText: 'Healthy Living' }).first().click();
  await p.waitForURL('**/blog/', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(500);
  ok(`${label}: menu link navigates and closes`, p.url().endsWith('/blog/') && (await p.getAttribute('.site-nav__menu', 'aria-expanded')) === 'false', p.url());
  await ctx.close();
}
console.log(results.join('\n'));
await b.close();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);

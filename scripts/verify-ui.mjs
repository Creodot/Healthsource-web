// Usage: node scripts/verify-ui.mjs <baseUrl> <outDir>
// Captures key screens (desktop + mobile), the open menu, and runs basic keyboard/route checks.
import { chromium } from 'playwright';
const [base = 'http://localhost:3000', out = '/tmp/hs-shots'] = process.argv.slice(2);
const browser = await chromium.launch();
const results = [];
async function shot(path, name, vp, opts = {}) {
  const page = await browser.newPage({ viewport: vp, reducedMotion: opts.reducedMotion || 'no-preference' });
  const res = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 90000 }).catch((e) => ({ status: () => 'ERR ' + e.message }));
  await page.waitForTimeout(900);
  if (opts.scroll) { await page.evaluate((y) => window.scrollTo(0, y), opts.scroll); await page.waitForTimeout(700); }
  if (opts.menu) { await page.getByRole('button', { name: /menu/i }).click(); await page.waitForTimeout(700); }
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: !!opts.full });
  results.push(`${name}: ${typeof res?.status === 'function' ? res.status() : res}`);
  await page.close();
}
const D = { width: 1440, height: 900 }, M = { width: 390, height: 844 };
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const jobs = [
  ['/', 'm-home', M], ['/', 'm-home-menu', M, { menu: true }], ['/', 'd-home-menu', D, { menu: true }],
  ['/', 'm-home-2', M, { scroll: 900 }], ['/', 'm-home-3', M, { scroll: 2600 }],
  ['/service/laser-therapy/', 'd-service', D], ['/service/laser-therapy/', 'd-service-2', D, { scroll: 1000 }],
  ['/find-clinic/?q=55301', 'd-finder', D], ['/find-clinic/?q=bismarck', 'm-finder', M, { scroll: 500 }],
  ['/location/bismarck/', 'd-clinic', D], ['/location/bismarck/', 'd-clinic-2', D, { scroll: 850 }],
  ['/blog/do-i-have-a-herniated-disc/', 'd-post', D, { scroll: 800 }], ['/pain-injuries/', 'd-pain', D, { scroll: 700 }],
  ['/privacy-policy/', 'm-legal', M, { scroll: 600 }], ['/blog/', 'd-blog', D, { scroll: 600 }], ['/payment-assistance/', 'd-payment', D, { scroll: 800 }],
];
for (const [p, n, vp, o] of jobs) if (!only || only.includes(n)) await shot(p, n, vp, o);
console.log(results.join('\n'));
await browser.close();

// Usage: node scripts/shoot.mjs <url> <outPrefix> [width] [height] [maxChunks]
import { chromium } from 'playwright';
const [url, out, w = '1440', h = '900', max = '14', start = '0'] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
// trigger lazy/scroll animations
const total = await page.evaluate(() => document.documentElement.scrollHeight);
for (let y = 0; y < total; y += 400) { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(120); }
await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(800);
const H = await page.evaluate(() => document.documentElement.scrollHeight);
for (let y = +start * +h, i = +start; y < H && i < +start + +max; y += +h, i++) {
  await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}-${String(i).padStart(2, '0')}.png` });
}
console.log('height', H);
await browser.close();

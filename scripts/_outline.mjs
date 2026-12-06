import * as cheerio from 'cheerio';
import fs from 'node:fs';
const $ = cheerio.load(fs.readFileSync(process.argv[2], 'utf8'));
$('script,style,noscript,svg,iframe').remove();
const root = process.argv[3] ? $(process.argv[3]) : $('body');
root.find('h1,h2,h3,h4,h5,p,li,a.elementor-button,img,button').each((_, el) => {
  const t = el.tagName;
  if (t === 'img') { const s = $(el).attr('nitro-lazy-src') || $(el).attr('data-src') || $(el).attr('src') || ''; console.log('IMG', (s.match(/uploads\/.*/)||[s])[0].slice(0,90), '|', $(el).attr('alt')||''); return; }
  const txt = $(el).text().replace(/\s+/g, ' ').trim();
  if (txt) console.log(t.toUpperCase(), txt.slice(0, 220), t==='a'? '-> '+$(el).attr('href'):'');
});

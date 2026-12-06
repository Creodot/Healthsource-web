import * as cheerio from 'cheerio'; import fs from 'node:fs';
const $ = cheerio.load(fs.readFileSync(process.argv[2],'utf8'));
$('script,style,noscript').remove();
$('.wp-site-blocks').children().each((_,c)=>{ console.log(c.tagName, ($(c).attr('class')||'').slice(0,90), '['+$(c).text().replace(/\s+/g,' ').trim().slice(0,70)+']'); });

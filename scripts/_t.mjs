import * as cheerio from 'cheerio'; import fs from 'node:fs';
const strip = (s)=>s.replace(/\s+/g,' ').replace(/ (class|data-[\w-]+|nitro[\w-]*|aria-labelledby|decoding|style|srcset|sizes|src|width|height|loading|fetchpriority)="[^"]*"/g,'');
const $ = cheerio.load(fs.readFileSync('research/raw/pages/location_bismarck_df607c.html','utf8')); $('script,style,noscript,svg').remove();
const b = $('button').filter((_,x)=>$(x).text().trim()==='Orthotic Care').first();
console.log(strip($.html(b.parent().parent())).slice(0,900));
const mt = $('h2').filter((_,h)=>/meet the team/i.test($(h).text())).first();
console.log('\nMEET', strip($.html(mt.parent())).slice(0,700));

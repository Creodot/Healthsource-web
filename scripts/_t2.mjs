import * as cheerio from 'cheerio'; import fs from 'node:fs';
const $ = cheerio.load(fs.readFileSync(process.argv[2],'utf8'));
$('script,style,noscript').remove();
$('h1').each((_,h)=>{ const chain=[]; let p=$(h); while(p.length && p[0].tagName!=='body'){ chain.push(p[0].tagName+'.'+(($(p).attr('class')||'').split(' ')[0])); p=p.parent(); } console.log($(h).text().trim().slice(0,60),'<=',chain.join(' < ')); });
console.log($('.entry-content').prevAll().map((_,e)=>e.tagName+'.'+($(e).attr('class')||'').slice(0,60)).get());

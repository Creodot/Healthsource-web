#!/usr/bin/env node
/**
 * Rendered-image audit (Playwright): for every raster on representative routes at desktop 2x and mobile 3x,
 * compares the pixels the screen needs (CSS box x DPR, cover-aware) with what is actually delivered
 * (min of srcset width and the master file width). Also reports broken images. Writes <out>/<phase>-images.json.
 * Usage: node scripts/image-audit.mjs before|after   (expects the dev server on :3000)
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import sharp from 'sharp';
const metaCache = new Map();
// pixel width of the master file in public/ (0 when unreadable), cached per src
async function fileW(src) {
  if (metaCache.has(src)) return metaCache.get(src);
  let w = 0;
  try {
    w = (await sharp(new URL('../public' + src, import.meta.url).pathname).metadata()).width;
  } catch {
    /* missing or undecodable */
  }
  metaCache.set(src, w);
  return w;
}
const phase=process.argv[2]||'before'; const out=process.argv[3]||'/tmp/hs-image-quality-review';
const routes=['/service/chiropractic-care/','/service/laser-therapy/','/pain-injuries/spinal-pain/back-pain/','/pain-injuries/','/location/bismarck/','/location/naperville/','/blog/','/blog/do-i-have-a-herniated-disc/','/about-healthsource/','/products/','/service/','/find-clinic/','/'];
const b=await chromium.launch(); const rows=[]; let broken=0;
for (const [tag,vp,dpr] of [['desktop',{width:1440,height:900},2],['mobile',{width:390,height:844},3]]) {
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:dpr,reducedMotion:'reduce'}); const p=await ctx.newPage();
  for (const r of routes){
    await p.goto('http://localhost:3000'+r,{waitUntil:'networkidle',timeout:90000});
    await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=600){scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}scrollTo(0,0)});
    await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
    const imgs=await p.evaluate(()=>[...document.images].filter(i=>!i.src.endsWith('.svg')&&!i.currentSrc.includes('.svg')&&!i.closest('.leaflet-container')).map(i=>{const r=i.getBoundingClientRect();const u=new URL(i.currentSrc||i.src);const pe=performance.getEntriesByName(i.currentSrc)[0];return {bytes:pe?pe.encodedBodySize||pe.transferSize:0,src:decodeURIComponent(u.searchParams.get('url')||u.pathname),served:u.searchParams.get('w'),nw:i.naturalWidth,nh:i.naturalHeight,cw:Math.round(r.width),ch:Math.round(r.height),ok:i.complete&&i.naturalWidth>0,loading:i.loading,fp:i.fetchPriority,top:Math.round(r.top+scrollY)}}));
    for(const i of imgs){ if(!i.ok)broken++; const fw=await fileW(i.src); const eff=Math.min(Number(i.served)||fw,fw); /* object-fit:cover needs the larger of width/height coverage */ const ar=i.nw&&i.nh? i.nw/i.nh:1; const needW=Math.max(i.cw, i.ch*ar)*dpr; rows.push({phase,tag,route:r,...i,fileW:fw,effW:eff,needW:Math.round(needW),upscale:eff? +(needW/eff).toFixed(2):null}); }
    if(['/service/chiropractic-care/','/location/bismarck/','/blog/','/blog/do-i-have-a-herniated-disc/','/pain-injuries/spinal-pain/back-pain/','/products/'].includes(r)) await p.screenshot({path:`${out}/${phase}-${tag}${r.replace(/\//g,'_')}.png`});
  }
  await ctx.close();
}
fs.writeFileSync(`${out}/${phase}-images.json`,JSON.stringify(rows,null,1));
const s=rows.filter(r=>r.ok);
const up=s.filter(r=>r.upscale>1.25);
console.log(phase,'images',rows.length,'broken',broken,'upscaled >1.25x (needs more px than file has)',up.length,'worst',up.sort((a,b)=>b.upscale-a.upscale).slice(0,8).map(r=>`${r.tag} ${r.route} ${r.src.split('/').pop()} file ${r.fileW}px, needs ${r.needW}px (x${r.upscale})`).join('\n  '));
const tot=s.reduce((a,r)=>a+(r.bytes||0),0);console.log('delivered image bytes (all routes, both viewports):',(tot/1048576).toFixed(1)+' MB');
await b.close();

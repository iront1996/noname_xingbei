#!/usr/bin/env node
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
const {chromium}=createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");
const m=JSON.parse(readFileSync("ops/v2-174-comics-review.json","utf8"));
const manifest=JSON.parse(readFileSync("game/preload-manifest.json","utf8"));
assert.ok(m.images.every(p=>manifest.assets.some(a=>a.path===p)),"Comics images must all be in V2 preload manifest");
mkdirSync("artifacts/v2-comics",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const origin="http://127.0.0.1:8765";
try{
 for(const view of [{name:"desktop",width:1440,height:900},{name:"mobile",width:390,height:844,isMobile:true,hasTouch:true}]){
  const ctx=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:!!view.isMobile,hasTouch:!!view.hasTouch,serviceWorkers:"allow"});
  const page=await ctx.newPage(),errors=[],failures=[];
  page.on("dialog",d=>/GPL|开源声明/.test(d.message())?d.accept():d.dismiss());
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("response",r=>{if(/\/(?:image\/comics\/|mode\/comics\.js|layout\/mode\/comics\.css)/.test(r.url())&&r.status()>=400)failures.push(r.status()+" "+r.url());});
  const res=await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:60000});
  assert.equal(res?.status(),200);
  const entry=page.getByText("星杯小漫画",{exact:true}).first();
  await entry.waitFor({state:"visible",timeout:90000});
  assert.ok(await page.evaluate(async()=>{const im=new Image();im.src="/image/comics/cover.webp";await im.decode();return im.naturalWidth>0&&im.naturalHeight>0;}));
  await entry.click();
  const root=page.locator(".xingbei-comics");
  await root.waitFor({state:"visible",timeout:90000});
  const cards=root.locator(".comic-card");
  assert.equal(await cards.count(),27);
  assert.equal(await root.locator(".comic-library > section").count(),8);
  const decoded=[];
  for(let i=0;i<27;i++){
   await cards.nth(i).click();
   const picture=root.locator(".comic-page img");
   await picture.waitFor({state:"visible"});
   const info=await picture.evaluate(async image=>{await image.decode();return {path:decodeURIComponent(new URL(image.currentSrc).pathname).slice(1),width:image.naturalWidth,height:image.naturalHeight};});
   assert.ok(info.width>0&&info.height>0);
   decoded.push(info.path);
   if(i===0){
    assert.equal(await root.locator(".comic-previous").isDisabled(),true);
    assert.equal(await root.locator(".comic-next").isDisabled(),false);
    await root.locator(".comic-next").click();
    assert.equal(await root.locator(".comic-position").innerText(),"2 / 4");
    await root.locator(".comic-previous").click();
    assert.equal(await root.locator(".comic-position").innerText(),"1 / 4");
    await root.locator(".comic-zoom").click();
    assert.equal(await root.locator(".comic-zoom").getAttribute("aria-pressed"),"true");
    await root.locator(".comic-zoom").click();
    assert.equal(await root.locator(".comic-zoom").getAttribute("aria-pressed"),"false");
    await page.screenshot({path:"artifacts/v2-comics/"+view.name+"-reader.png"});
    await root.locator(".comic-page").press("Escape");
    await root.locator(".comic-library").waitFor({state:"visible"});
   }else await root.locator(".comic-directory").click();
  }
  assert.deepEqual(decoded.sort(),m.images.filter(p=>!p.endsWith("/cover.webp")).sort());
  await page.screenshot({path:"artifacts/v2-comics/"+view.name+"-catalog.png"});
  await root.locator(".comic-home").click();
  await page.waitForFunction(()=>!document.querySelector(".xingbei-comics")&&document.body.innerText.includes("星杯小漫画"),null,{timeout:90000});
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
  console.log("V2_174_NATIVE_COMICS_PASS",JSON.stringify({viewport:view.name,chapters:decoded.length,categories:8}));
  await ctx.close();
 }
}finally{await browser.close();}

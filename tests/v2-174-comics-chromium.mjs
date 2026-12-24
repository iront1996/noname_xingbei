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
  page.on("dialog",d=>/GPL|开源声明|触屏|触摸/.test(d.message())?d.accept():d.dismiss());
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("response",r=>{if(/\/(?:image\/comics\/|mode\/comics\.js|layout\/mode\/comics\.css)/.test(r.url())&&r.status()>=400)failures.push(r.status()+" "+r.url());});
  const act=el=>view.hasTouch?el.tap({timeout:90000}):el.click({timeout:90000});
  try {
  const res=await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:60000});
  assert.equal(res?.status(),200);
  // A fresh profile enters the original tutorial. Follow native controls:
  // skip the optional tutorial, then the actual system Home button, not a
  // mode menu button under the tutorial overlay. No forced clicks or DOM edits.
  const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true});
  const entry=page.locator('[link="comics"]').filter({visible:true});
  const systemHome=page.locator("#system").getByText("主页",{exact:true}).filter({visible:true});
  await skip.or(entry).first().waitFor({state:"visible",timeout:90000});
  if(await skip.isVisible()){
    await act(skip);
    await page.waitForFunction(()=>!document.querySelector("#arena.only_dialog"),null,{timeout:90000});
    await entry.or(systemHome).first().waitFor({state:"visible",timeout:90000});
    if(!(await entry.isVisible())){
      await act(systemHome);
    }
  }
  await entry.waitFor({state:"visible",timeout:90000});
  await page.screenshot({path:"artifacts/v2-comics/"+view.name+"-native-home-before-comics.png"});
  console.log("V2_NATIVE_COMICS_HOME_ENTRY_VISIBLE",view.name);
  assert.ok(await page.evaluate(async()=>{const im=new Image();im.src="/image/comics/cover.webp";await im.decode();return im.naturalWidth>0&&im.naturalHeight>0;}));
  await act(entry);
  const root=page.locator(".xingbei-comics");
  await root.waitFor({state:"visible",timeout:90000});
  const cards=root.locator(".comic-card");
  assert.equal(await cards.count(),27);
  assert.equal(await root.locator(".comic-library > section").count(),8);
  const decoded=[];
  for(let i=0;i<27;i++){
   await act(cards.nth(i));
   const picture=root.locator(".comic-page img");
   await picture.waitFor({state:"visible"});
   const info=await picture.evaluate(async image=>{await image.decode();return {path:decodeURIComponent(new URL(image.currentSrc).pathname).slice(1),width:image.naturalWidth,height:image.naturalHeight};});
   assert.ok(info.width>0&&info.height>0);
   decoded.push(info.path);
   if(i===0){
    assert.equal(await root.locator(".comic-previous").isDisabled(),true);
    assert.equal(await root.locator(".comic-next").isDisabled(),false);
    await act(root.locator(".comic-next"));
    assert.equal(await root.locator(".comic-position").innerText(),"2 / 4");
    await act(root.locator(".comic-previous"));
    assert.equal(await root.locator(".comic-position").innerText(),"1 / 4");
    await act(root.locator(".comic-zoom"));
    assert.equal(await root.locator(".comic-zoom").getAttribute("aria-pressed"),"true");
    await act(root.locator(".comic-zoom"));
    assert.equal(await root.locator(".comic-zoom").getAttribute("aria-pressed"),"false");
    await page.screenshot({path:"artifacts/v2-comics/"+view.name+"-reader.png"});
    if(view.hasTouch) await act(root.locator(".comic-directory"));
    else await root.locator(".comic-page").press("Escape");
    await root.locator(".comic-library").waitFor({state:"visible"});
   }else await act(root.locator(".comic-directory"));
  }
  assert.deepEqual(decoded.sort(),m.images.filter(p=>!p.endsWith("/cover.webp")).sort());
  await page.screenshot({path:"artifacts/v2-comics/"+view.name+"-catalog.png"});
  await act(root.locator(".comic-home"));
  await root.waitFor({state:"detached",timeout:90000});
  await entry.waitFor({state:"visible",timeout:90000});
  await entry.click({trial:true,timeout:90000});
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
  console.log("V2_174_NATIVE_COMICS_PASS",JSON.stringify({viewport:view.name,chapters:decoded.length,categories:8}));
  }catch(error){
   await page.screenshot({path:"artifacts/v2-comics/"+view.name+"-failure.png"}).catch(()=>{});
   console.log("V2_NATIVE_COMICS_FAILURE",JSON.stringify({viewport:view.name,url:page.url(),visibleText:(await page.locator("body").innerText().catch(()=>"")).slice(0,1500),errors,failures}));
   throw error;
  }finally{await ctx.close();}
 }
}finally{await browser.close();}

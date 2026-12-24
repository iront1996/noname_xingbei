#!/usr/bin/env node
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
const {chromium}=createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");
const m=JSON.parse(readFileSync("ops/v2-174-comics-review.json","utf8"));
const manifest=JSON.parse(readFileSync("game/preload-manifest.json","utf8"));
assert.ok(m.images.every(p=>manifest.assets.some(a=>a.path===p)),"Comics images must all be in V2 preload manifest");
mkdirSync("artifacts/v2-comics",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const sites=[{name:"official",base:"https://rancherjie.github.io/noname_xingbei/"},{name:"candidate",base:"http://127.0.0.1:8765/"}];
const results=[];
const sourceEvidence=[];
const sha=b=>createHash("sha256").update(b).digest("hex");
try{
 for(const site of sites) for(const view of [{name:"desktop",width:1440,height:900},{name:"mobile",width:390,height:844,isMobile:true,hasTouch:true}]){
  const label=site.name+"-"+view.name;
  let phase="startup",completed=false,operationError=null;
  const milestones=[];
  const mark=p=>{phase=p;milestones.push(p);console.log("V2_COMICS_PHASE",JSON.stringify({site:site.name,viewport:view.name,phase:p}));};
  // Identical local diagnostics on both sites. This comics path does not
  // require music or connection to any hall. Block media and WebSocket
  // traffic before making requests; the independent V2 cache test stays intact.
  const ctx=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:!!view.isMobile,hasTouch:!!view.hasTouch,serviceWorkers:"block"});
  const blockedMedia=[],blockedSockets=[];
  await ctx.route("**/*",async route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.resourceType()==="media"||/\.(?:mp3|ogg|oga|wav|m4a|aac|flac|opus|mp4|webm|m3u8)(?:$)/i.test(u.pathname)){
      blockedMedia.push(u.pathname);await route.abort();return;
    }
    await route.continue();
  });
  await ctx.routeWebSocket(/.*/,ws=>{blockedSockets.push(ws.url());ws.close({code:1000,reason:"isolated comics diagnostic"});});
  const page=await ctx.newPage(),errors=[],failures=[];
  page.on("dialog",d=>/GPL|开源声明|触屏|触摸/.test(d.message())?d.accept():d.dismiss());
  page.on("pageerror",e=>{const item={phase,url:page.url(),message:String(e),stack:e.stack||null};errors.push(item);console.log("V2_COMICS_PAGEERROR",JSON.stringify({site:site.name,viewport:view.name,...item}));});
  page.on("response",r=>{if(/\/(?:image\/comics\/|mode\/comics\.js|layout\/mode\/comics\.css)/.test(r.url())&&r.status()>=400)failures.push(r.status()+" "+r.url());});
  const act=el=>view.hasTouch?el.tap({timeout:90000}):el.click({timeout:90000});
  try {
  mark("initial-navigation");
  const res=await page.goto(site.base,{waitUntil:"domcontentloaded",timeout:60000});
  assert.equal(res?.status(),200);
  // A fresh profile enters the original tutorial. Follow native controls:
  // skip the optional tutorial, then the actual system Home button, not a
  // mode menu button under the tutorial overlay. No forced clicks or DOM edits.
  const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true});
  const entry=page.locator('[link="comics"]').filter({visible:true});
  const systemHome=page.locator("#system").getByText("主页",{exact:true}).filter({visible:true});
  await skip.or(entry).first().waitFor({state:"visible",timeout:90000});
  if(await skip.isVisible()){
    mark("tutorial-skip");
    await act(skip);
    mark("after-tutorial-skip");
    await page.waitForFunction(()=>!document.querySelector("#arena.only_dialog"),null,{timeout:90000});
    await entry.or(systemHome).first().waitFor({state:"visible",timeout:90000});
    if(!(await entry.isVisible())){
      mark("native-home-click");
      await act(systemHome);
      mark("after-native-home-click");
    }
  }
  mark("home-entry-visible");
  await entry.waitFor({state:"visible",timeout:90000});
  await page.screenshot({path:"artifacts/v2-comics/"+label+"-native-home-before-comics.png"});
  console.log("V2_NATIVE_COMICS_HOME_ENTRY_VISIBLE",view.name);
  assert.ok(await page.evaluate(async url=>{const im=new Image();im.src=url;await im.decode();return im.naturalWidth>0&&im.naturalHeight>0;},new URL("image/comics/cover.webp",site.base).href));
  mark("comics-entry-click");
  await act(entry);
  mark("comics-catalog");
  const root=page.locator(".xingbei-comics");
  await root.waitFor({state:"visible",timeout:90000});
  const cards=root.locator(".comic-card");
  assert.equal(await cards.count(),27);
  assert.equal(await root.locator(".comic-library > section").count(),8);
  const decoded=[];
  for(let i=0;i<27;i++){
   mark("chapter-"+(i+1));
   await act(cards.nth(i));
   const picture=root.locator(".comic-page img");
   await picture.waitFor({state:"visible"});
   const info=await picture.evaluate(async image=>{await image.decode();return {path:decodeURIComponent(new URL(image.currentSrc).pathname).replace(/^\/noname_xingbei\//,"/").slice(1),width:image.naturalWidth,height:image.naturalHeight};});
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
    await page.screenshot({path:"artifacts/v2-comics/"+label+"-reader.png"});
    if(view.hasTouch) await act(root.locator(".comic-directory"));
    else await root.locator(".comic-page").press("Escape");
    await root.locator(".comic-library").waitFor({state:"visible"});
   }else await act(root.locator(".comic-directory"));
  }
  assert.deepEqual(decoded.sort(),m.images.filter(p=>!p.endsWith("/cover.webp")).sort());
  await page.screenshot({path:"artifacts/v2-comics/"+label+"-catalog.png"});
  mark("comics-home-click");
  await act(root.locator(".comic-home"));
  mark("return-home");
  await root.waitFor({state:"detached",timeout:90000});
  await entry.waitFor({state:"visible",timeout:90000});
  await entry.click({trial:true,timeout:90000});
  mark("completed-native-navigation");
  completed=true;
  await page.waitForTimeout(1000);
  console.log("V2_COMICS_NATIVE_OPERATIONS_COMPLETE",JSON.stringify({site:site.name,viewport:view.name,chapters:decoded.length,categories:8,errors:errors.length,failures:failures.length}));
  }catch(error){
   await page.screenshot({path:"artifacts/v2-comics/"+label+"-failure.png"}).catch(()=>{});
   operationError={message:String(error),stack:error.stack||null,phase};
   console.log("V2_NATIVE_COMICS_FAILURE",JSON.stringify({site:site.name,viewport:view.name,url:page.url(),visibleText:(await page.locator("body").innerText().catch(()=>"")).slice(0,1500),errors,failures,operationError}));
  }finally{
   if(errors.length||failures.length||operationError) await page.screenshot({path:"artifacts/v2-comics/"+label+"-failure.png"}).catch(()=>{});
   results.push({site:site.name,viewport:view.name,milestones,completed,errors,failures,operationError,blockedMedia,blockedSockets});
   await ctx.close();
  }
 }
 }finally{await browser.close();}
const allowed=sites.map(s=>new URL(s.base));
const frames=new Map();
for(const result of results) for(const err of result.errors) for(const match of (err.stack||"").matchAll(/(https?:\/\/[^\s)]+?\.(?:js|mjs)(?:\?[^\s):]*)?):(\d+):(\d+)/g)){
 const u=new URL(match[1]);u.hash="";u.search="";
 const site=allowed.find(b=>u.origin===b.origin&&u.pathname.startsWith(b.pathname));
 if(!site)continue;
 const path=decodeURIComponent(u.pathname.slice(site.pathname.length));
 if(!/^(?:[A-Za-z0-9_./ -]|[^\x00-\x7F])+\.(?:js|mjs)$/.test(path)||path.split("/").includes(".."))continue;
 frames.set(path+"|"+match[2],{path,line:Number(match[2])});
}
for(const {path,line} of [...frames.values()].slice(0,25)){
 const evidence={path,line,sites:{}};
 for(const site of sites)try{
  const r=await fetch(new URL(path,site.base),{redirect:"error",signal:AbortSignal.timeout(20000)});
  if(!r.ok){evidence.sites[site.name]={status:r.status};continue;}
  const b=Buffer.from(await r.arrayBuffer());
  assert.ok(b.length<=10*1024*1024,"source exceeds limit");
  const lines=b.toString("utf8").split("\n");
  evidence.sites[site.name]={sha256:sha(b),lines:lines.slice(Math.max(0,line-3),line+2),containsGetTopCards:lines.slice(Math.max(0,line-3),line+2).some(x=>x.includes("getTopCards"))};
 }catch(e){evidence.sites[site.name]={error:String(e)}}
 sourceEvidence.push(evidence);
 console.log("V2_COMICS_STACK_SOURCE",JSON.stringify({path,line,official:evidence.sites.official?.sha256,candidate:evidence.sites.candidate?.sha256,identical:!!evidence.sites.official?.sha256&&evidence.sites.official.sha256===evidence.sites.candidate?.sha256,containsGetTopCards:evidence.sites.candidate?.containsGetTopCards??false}));
}
const grep=()=>{
 try{return execFileSync("git",["grep","-n","-F","getTopCards","HEAD","--","*.js","*.mjs"],{encoding:"utf8",maxBuffer:8*1024*1024});}catch(e){return e.status===1?"":String(e);}
};
writeFileSync("artifacts/v2-comics/getTopCards-comparison.json",JSON.stringify({results,sourceEvidence,trackedGetTopCards:grep()},null,2));
const summary=results.map(r=>({site:r.site,viewport:r.viewport,operationsComplete:r.completed,errorCount:r.errors.length,resourceFailureCount:r.failures.length,operationError:r.operationError?.message??null,getTopCards:r.errors.filter(e=>e.message.includes("getTopCards")).map(e=>({phase:e.phase,message:e.message,stack:e.stack})),socketAttempts:r.blockedSockets.length}));
console.log("V2_COMICS_COMPARISON",JSON.stringify(summary));
assert.equal(results.length,4,"All four independent cases must finish");
assert.ok(results.every(r=>r.completed&&!r.operationError&&!r.errors.length&&!r.failures.length&&!r.blockedSockets.length),"Original/candidate diagnostics found errors; fail closed, no candidate publication");
console.log("V2_174_FULL_COMICS_DESKTOP_MOBILE_PARITY_PASS");

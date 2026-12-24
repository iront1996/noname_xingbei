#!/usr/bin/env node
// Complete native offline automated matches. No runtime injection, forced damage,
// synthetic event outcome, game-over modification, or external network request.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");
const base="http://127.0.0.1:8765/";
const dir="artifacts/v2-sixth-full-match";mkdirSync(dir,{recursive:true});
const hash=()=>createHash("sha256").update(readFileSync("mode/xingBei.js")).digest("hex");
const original=hash();
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
async function match(name,mode,extension){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 const out={name,mode,extension,pass:false,errors:[],samples:[],externalBlocked:0};
 let page;
 try{
  await ctx.route("**/*",async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==new URL(base).origin||!["GET","HEAD"].includes(req.method())){out.externalBlocked++;await route.abort();return;}
   if(req.resourceType()==="media"||/\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|mp4|webm|m3u8|mid|midi)$/i.test(url.pathname)){await route.abort();return;}
   await route.continue();
  });
  await ctx.routeWebSocket(/.*/,s=>s.close({code:1000,reason:"isolated native match"}));
  page=await ctx.newPage();page.on("dialog",d=>/GPL|开源声明|触屏|触摸/.test(d.message())?d.accept():d.dismiss());
  page.on("pageerror",e=>{out.errors.push({message:String(e),stack:e.stack});console.log("V2_FULL_MATCH_PAGEERROR",name,String(e));});
  await page.goto(base,{waitUntil:"domcontentloaded",timeout:60000});
  const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true}),choose=page.getByText("选择角色",{exact:true}).filter({visible:true}),back=page.getByText("返回星杯传说",{exact:true}).filter({visible:true});
  await skip.waitFor({state:"visible",timeout:90000});
  await page.evaluate(async({mode,extension})=>{
   const {game}=await import("/noname.js");game.saveConfig("versus_mode",mode,"xingBei");game.saveConfig("choose_number",mode==="three"?5:3,"xingBei");
   game.saveConfig("game_speed","vvfast");game.saveConfig("speed","vvfast");game.saveConfig("animation",false);game.saveConfig("background_audio",false);game.saveConfig("background_music","music_off");
   if(extension){game.saveConfig("extension_百年战争·纷争_enable",true);game.saveExtensionConfig("百年战争·纷争","voiceAudio",false);}
  },{mode,extension});
  if(extension){await page.reload({waitUntil:"domcontentloaded",timeout:60000});await skip.or(back).or(choose).first().waitFor({state:"visible",timeout:60000});}
  if(await back.isVisible())await back.click();else if(await skip.isVisible())await skip.click();
  await choose.waitFor({state:"visible",timeout:45000});
  const selectable=page.locator(".dialog .button.selectable").filter({visible:true}).first();await selectable.waitFor({state:"visible",timeout:15000});await selectable.click();
  await page.waitForTimeout(900);
  const pending=await page.evaluate(async()=>{const {game,_status}=await import("/noname.js");return _status.event?.name==="chooseButton"&&!game.players.every(p=>!!p.name);});
  if(pending){const confirm=page.locator(".control").getByText("确定",{exact:true}).filter({visible:true});if(await confirm.count()===1)await confirm.click({timeout:3000});}
  await page.waitForFunction(async()=>{const {game}=await import("/noname.js");return game.players.length>0&&game.players.every(p=>!!p.name&&Array.isArray(p._start_cards)&&p._start_cards.length===4);},undefined,{timeout:45000});
  out.initial=await page.evaluate(async()=>{const {game,lib,ui,_status}=await import("/noname.js");if(!_status.auto)ui.click.auto();return {mode:lib.config.mode,versus:lib.config.mode_config.xingBei.versus_mode,auto:_status.auto===true,players:game.players.map(p=>({name:p.name,side:p.side,initialCards:p._start_cards.length})),extension:lib.config["extension_百年战争·纷争_enable"]===true,registered:Object.keys(lib.character).filter(k=>k.startsWith("bnzz_fz_")).length};});
  assert.equal(out.initial.players.length,mode==="three"?6:4);assert.equal(out.initial.auto,true);assert.equal(out.initial.extension,extension);
  if(extension)assert.equal(out.initial.registered,16);
  const started=Date.now();
  while(Date.now()-started<180000){
   const sample=await page.evaluate(async()=>{const {game,_status}=await import("/noname.js");let hist=game.getGlobalHistory("everything");return {over:!!_status.over,auto:!!_status.auto,phase:game.phaseNumber,round:game.roundNumber,redMorale:game.hongShiQi,blueMorale:game.lanShiQi,redCups:game.hongXingBei,blueCups:game.lanXingBei,maxCups:game.xingBeiMax,localSide:game.me.side,event:_status.event?.name,damageEvents:hist.filter(e=>e.name==="damage").length,actionEvents:hist.filter(e=>e.name==="xingDong").length,resultText:[...document.querySelectorAll(".dialog")].filter(e=>e.offsetWidth>0).map(e=>e.innerText?.slice(0,180)).find(s=>/战斗胜利|战斗失败/.test(s||""))||null};});
   out.samples.push(sample);if(out.samples.length%4===1||sample.over)console.log("V2_FULL_MATCH_SAMPLE",name,JSON.stringify(sample));
   if(sample.over){await page.waitForTimeout(1000);out.final=await page.evaluate(async()=>{const {game,_status}=await import("/noname.js");let hist=game.getGlobalHistory("everything");return {over:!!_status.over,phase:game.phaseNumber,round:game.roundNumber,redMorale:game.hongShiQi,blueMorale:game.lanShiQi,redCups:game.hongXingBei,blueCups:game.lanXingBei,maxCups:game.xingBeiMax,localSide:game.me.side,damageEvents:hist.filter(e=>e.name==="damage").length,actionEvents:hist.filter(e=>e.name==="xingDong").length,resultText:[...document.querySelectorAll(".dialog")].filter(e=>e.offsetWidth>0).map(e=>e.innerText?.slice(0,180)).find(s=>/战斗胜利|战斗失败/.test(s||""))||null};});break;}
   if(out.errors.length)break;
   await page.waitForTimeout(3000);
  }
  const f=out.final;assert.ok(f?.over,"No natural terminal state within observation budget");assert.ok(f.phase>0&&f.actionEvents>0,"No genuine phase/action history");
  const redLost=f.redMorale<=0||f.blueCups>=f.maxCups,blueLost=f.blueMorale<=0||f.redCups>=f.maxCups;
  assert.ok(redLost||blueLost,"Terminal result not supported by native morale/cups");
  const localLost=f.localSide?redLost:blueLost;
  assert.match(f.resultText||"",localLost?/战斗失败/:/战斗胜利/,"Native outcome dialogue mismatch");
  assert.equal(out.errors.length,0,"Native page errors");out.pass=true;
 }catch(e){out.error=String(e);console.log("V2_FULL_MATCH_FAIL",name,out.error);if(page)await page.screenshot({path:dir+"/"+name+"-failure.png"}).catch(()=>{});}
 finally{await ctx.close();writeFileSync(dir+"/"+name+".json",JSON.stringify(out,null,2));console.log("V2_FULL_MATCH_RESULT",JSON.stringify({...out,samples:out.samples.slice(-3)}));}
 return out;
}
let rows;
try{rows=await Promise.all([match("native-2v2","two",false),match("native-3v3-extension","three",true)]);}
finally{await browser.close();assert.equal(hash(),original,"Runtime file mutated");}
assert.equal(rows.length,2);assert.ok(rows.every(x=>x.pass),"A complete native match was not observed");

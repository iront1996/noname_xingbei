#!/usr/bin/env node
// Runs the actual committed compatibility source; does not patch runtime.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
const {chromium}=createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");
const runtime=readFileSync("mode/xingBei.js","utf8");
const sha=s=>createHash("sha256").update(s).digest("hex");
const runtimeHash=sha(runtime);
mkdirSync("artifacts/v2-gameplay-theme-impact",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const cases=[{name:"saved-simple-theme",mobile:false,count:4,versus:"two",choose:3,theme:"simple",cardStyle:"simple"},{name:"saved-legacy-card-style",mobile:false,count:4,versus:"two",choose:3,theme:"music",cardStyle:"new"}];
const results=[];
try{
 console.log("V2_APPROVED_RUNTIME",JSON.stringify({runtimeHash,committedRuntime:true}));
 for(const c of cases){
  const ctx=await browser.newContext({viewport:c.mobile?{width:390,height:844}:{width:1440,height:900},isMobile:c.mobile,hasTouch:c.mobile,serviceWorkers:"block"});
  const base="http://127.0.0.1:8765/";
  // Use the original localStorage configuration loader in a disposable isolated browser.
  await ctx.addInitScript(({theme,cardStyle})=>{const prefix="noname_0.9_";if(!localStorage.getItem(prefix+"config")){localStorage.setItem(prefix+"nodb","true");localStorage.setItem(prefix+"config",JSON.stringify({theme,card_style:cardStyle}));}},{theme:c.theme,cardStyle:c.cardStyle});
  await ctx.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==new URL(base).origin||req.resourceType()==="media"||/\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|mp4|webm|m3u8|mid|midi)$/i.test(u.pathname)){await route.abort();return;}
   await route.continue();
  });
  await ctx.routeWebSocket(/.*/,s=>s.close({code:1000,reason:"isolated feasibility test"}));
  const page=await ctx.newPage(), errors=[];
  let evidence={name:c.name,complete:false,initializationPass:false,drawPass:false}, phase="startup";
  page.on("dialog",d=>/GPL|开源声明|触屏|触摸/.test(d.message())?d.accept():d.dismiss());
  page.on("pageerror",e=>{const row={phase,message:String(e),stack:e.stack||null};errors.push(row);console.log("V2_THEME_IMPACT_ERROR",JSON.stringify({name:c.name,...row}));});
  const act=el=>c.mobile?el.tap({timeout:15000}):el.click({timeout:15000});
  const state=()=>page.evaluate(async()=>{
   const {lib,game,_status}=await import("/noname.js");
   return {theme:lib.config.theme,cardStyle:lib.config.card_style,mode:lib.config.mode,versus:lib.config.mode_config.xingBei?.versus_mode??null,choose:lib.config.mode_config.xingBei?.choose_number??null,chooseMode:lib.config.mode_config.xingBei?.choose_mode??null,teamSequence:lib.config.mode_config.xingBei?.team_sequence??null,freeChoose:lib.config.mode_config.xingBei?.free_choose??null,playerCount:game.players.length,meExists:!!game.me,firstActExists:!!_status.firstAct,handCounts:game.players.map(p=>p.countCards("h")),startCardCounts:game.players.map(p=>Array.isArray(p._start_cards)?p._start_cards.length:null),allInitialized:game.players.every(p=>!!p.name),eventName:_status.event?.name??null};
  });
  try{
   await page.goto(base,{waitUntil:"domcontentloaded",timeout:60000});
   const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true});
   await skip.waitFor({state:"visible",timeout:90000});
   // One isolated test profile uses the existing native persistence API to
   // set legal non-default preferences. This is a configuration fixture,
   // not a modification of any player, card, skill, or event outcome.
   if(c.custom)await page.evaluate(async()=>{
    const {game}=await import("/noname.js");
    game.saveConfig("versus_mode","three","xingBei");
    game.saveConfig("choose_number",5,"xingBei");
    game.saveConfig("team_sequence","crossed","xingBei");
    game.saveConfig("free_choose",false,"xingBei");
   });
   phase="skip-tutorial";
   await act(skip);
   phase="native-selection";
   const choose=page.getByText("选择角色",{exact:true}).filter({visible:true});
   await choose.waitFor({state:"visible",timeout:45000});
   evidence.before=await state();
   assert.equal(evidence.before.playerCount,c.count);
   assert.equal(evidence.before.mode,"xingBei");
   assert.equal(evidence.before.theme,c.theme,"Saved theme must not be silently overwritten");assert.equal(evidence.before.cardStyle,c.cardStyle,"Saved card style must not be silently overwritten");
   assert.equal(evidence.before.versus,c.versus);
   assert.equal(evidence.before.choose,c.choose);
   assert.equal(evidence.before.chooseMode,"多选1");
   assert.equal(evidence.before.meExists,true);
   assert.equal(evidence.before.firstActExists,true);
   if(c.custom){assert.equal(evidence.before.teamSequence,"crossed");assert.equal(evidence.before.freeChoose,false);}
   evidence.initializationPass=true;
   console.log("V2_THEME_IMPACT_INITIALIZATION",JSON.stringify(evidence));
   phase="native-character-choice";
   const selectable=page.locator(".dialog .button.selectable").filter({visible:true});
   await selectable.first().waitFor({state:"visible",timeout:15000});
   await act(selectable.first());
   // Native auto-confirm may already advance the event and remove the button.
   // Resolve this from the actual engine event, never from a fabricated outcome.
   await page.waitForTimeout(1500);
   const selectedState=await state();
   console.log("V2_THEME_IMPACT_AFTER_CHOICE",JSON.stringify({name:c.name,state:selectedState}));
   if(selectedState.eventName==="chooseButton"&&!selectedState.allInitialized){
    const confirm=page.locator(".control").getByText("确定",{exact:true}).filter({visible:true});
    if(await confirm.count()===1&&await confirm.isVisible()){
     try{await (c.mobile?confirm.tap({timeout:3000}):confirm.click({timeout:3000}));}
     catch(e){const now=await state();if(now.eventName==="chooseButton"&&!now.allInitialized)throw e;}
    }
   }
   phase="wait-native-deal";
   for(let i=0;i<35;i++){
    await page.waitForTimeout(500);
    evidence.after=await state();
    if(evidence.after.playerCount===c.count&&evidence.after.allInitialized&&evidence.after.startCardCounts.every(n=>n!==null&&n>=4)&&!evidence.after.eventName?.includes("chooseCharacter"))break;
   }
   assert.equal(evidence.after.playerCount,c.count);
   assert.equal(evidence.after.allInitialized,true);
   assert.ok(evidence.after.startCardCounts.every(n=>n!==null&&n>=4),"Native gameDraw recorded initial hands not observed");
   assert.equal(errors.length,0,"Page error after startup");
   evidence.drawPass=true;
   phase="actual-hand-render-and-canonical-portrait";
   evidence.render=await page.evaluate(async()=>{const {game,lib}=await import("/noname.js");const cards=game.me.getCards("h").map(card=>{const box=card.getBoundingClientRect(),style=getComputedStyle(card);return {name:card.name,width:box.width,height:box.height,display:style.display,visibility:style.visibility,inViewport:box.right>0&&box.bottom>0&&box.left<innerWidth&&box.top<innerHeight};});const resp=await fetch("/image/character/nong_baoShiShaoNv.jpg");const bmp=await createImageBitmap(await resp.blob());const portrait={status:resp.status,width:bmp.width,height:bmp.height};bmp.close();return {theme:lib.config.theme,cardStyle:lib.config.card_style,cards,portrait};});
   assert.equal(evidence.render.theme,c.theme);assert.equal(evidence.render.cardStyle,c.cardStyle);assert.ok(evidence.render.cards.some(x=>x.name&&x.width>0&&x.height>0&&x.display!=="none"&&x.visibility!=="hidden"&&x.inViewport),"No visible native hand card under saved visual settings");assert.equal(evidence.render.portrait.status,200);assert.ok(evidence.render.portrait.width>0&&evidence.render.portrait.height>0);
   phase="native-skill-predicates";
   evidence.predicates=await page.evaluate(async()=>{
     const {lib,game}=await import("/noname.js");
     const p=game.me, friend=game.players.find(x=>x!==p&&x.side===p.side),enemy=game.players.find(x=>x.side!==p.side);
     const link=lib.skill.san_lingHunLianJie, taunt=lib.skill.san_tiaoXin, bard=lib.skill.yongHengQiuTuXingTai, wave=lib.skill.boYongZhiLi;
     return {soulLink2v2Denied:game.players.length===4?(typeof link?.filter==="function"?!link.filter({},p):null):null,tauntFriendlyDenied:!!friend&&typeof taunt?.filterTarget==="function"?!taunt.filterTarget(null,p,friend):null,tauntEnemyAllowed:!!enemy&&typeof taunt?.filterTarget==="function"?!!taunt.filterTarget(null,p,enemy):null,bardPhysicalDenied:typeof bard?.filter==="function"?!bard.filter({num:1,faShu:false},p):null,waveBasicEffectAccepted:typeof wave?.filter==="function"?!!wave.filter({},p,"otherJiChuXiaoGuo"):null,newExtensionRegistered:lib.config.extensions.includes("百年战争·纷争"),newExtensionDisabled:lib.config["extension_百年战争·纷争_enable"]===false};
   });
   console.log("V2_APPROVED_NATIVE_PREDICATES",JSON.stringify({name:c.name,predicates:evidence.predicates}));
   // Explicitly only predicate/registry checks, not complete skill resolution.
   if(c.count===4)assert.equal(evidence.predicates.soulLink2v2Denied,true);
   for(const k of ["tauntFriendlyDenied","tauntEnemyAllowed","bardPhysicalDenied","waveBasicEffectAccepted","newExtensionRegistered","newExtensionDisabled"])assert.equal(evidence.predicates[k],true,k);
   evidence.complete=true;
  }catch(e){evidence.error={phase,message:String(e)};console.log("V2_THEME_IMPACT_CASE_ERROR",JSON.stringify({name:c.name,...evidence.error}));}
  finally{
   evidence.errors=errors;results.push(evidence);
   console.log("V2_THEME_IMPACT_CASE",JSON.stringify(evidence));
   await ctx.close();
  }
 }
}finally{
 await browser.close();
 assert.equal(sha(readFileSync("mode/xingBei.js","utf8")),runtimeHash,"Committed runtime changed during test");
 writeFileSync("artifacts/v2-gameplay-theme-impact/results.json",JSON.stringify({runtimeHash,results,note:"Native saved Simple theme and legacy New card-style startup, visible character selection, starting-card deal, visible hand and canonical portrait decode; cosmetic missing assets remain absent. Not visual equivalence."},null,2));
}
assert.equal(results.length,2);
assert.ok(results.every(r=>r.complete),"Feasibility test has not passed, no release approval");

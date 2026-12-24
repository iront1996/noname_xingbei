#!/usr/bin/env node
// This file is a disposable feasibility test, not a source inheritance change.
// The connected-fork runtime file is restored byte-for-byte before exit.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
const {chromium}=createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");
const path="mode/xingBei.js", original=readFileSync(path,"utf8");
const sha=s=>createHash("sha256").update(s).digest("hex");
const needle="\t\tname:'xingBei',\n\t\tstart:function(){";
assert.equal(original.split(needle).length,2);
const candidate=original.replace(needle,"\t\tname:'xingBei',\n"+
"\t\t// Disposed diagnostic: mirror the existing start-menu default initialization before the original startup.\n"+
"\t\tstartBefore:function(){\n"+
"\t\t\tif(lib.config.mode !== 'xingBei' || _status.connectMode) return;\n"+
"\t\t\tconst config=lib.config.mode_config.xingBei || {};\n"+
"\t\t\tfor(const key in lib.mode.xingBei.config){\n"+
"\t\t\t\tif(key==='update' || key in config) continue;\n"+
"\t\t\t\tconst cfg=get.copy(lib.mode.xingBei.config[key]);\n"+
"\t\t\t\tgame.saveConfig(key,cfg.init,'xingBei');\n"+
"\t\t\t}\n"+
"\t\t},\n\t\tstart:function(){");
assert.notEqual(candidate,original);
mkdirSync("artifacts/v2-lifecycle-feasibility",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const cases=[{name:"fresh-desktop",mobile:false,count:4,versus:"two",choose:3},{name:"fresh-mobile",mobile:true,count:4,versus:"two",choose:3},{name:"saved-3v3-desktop",mobile:false,count:6,versus:"three",choose:5,custom:true}];
const results=[];
try{
 writeFileSync(path,candidate);
 console.log("V2_FEASIBILITY_TEMP_SOURCE",JSON.stringify({original:sha(original),temporary:sha(candidate),noCommittedRuntimeChange:true}));
 for(const c of cases){
  const ctx=await browser.newContext({viewport:c.mobile?{width:390,height:844}:{width:1440,height:900},isMobile:c.mobile,hasTouch:c.mobile,serviceWorkers:"block"});
  const base="http://127.0.0.1:8765/";
  await ctx.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==new URL(base).origin||req.resourceType()==="media"||/\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|mp4|webm|m3u8|mid|midi)$/i.test(u.pathname)){await route.abort();return;}
   await route.continue();
  });
  await ctx.routeWebSocket(/.*/,s=>s.close({code:1000,reason:"isolated feasibility test"}));
  const page=await ctx.newPage(), errors=[];
  let evidence={name:c.name,complete:false,initializationPass:false,drawPass:false}, phase="startup";
  page.on("dialog",d=>/GPL|开源声明|触屏|触摸/.test(d.message())?d.accept():d.dismiss());
  page.on("pageerror",e=>{const row={phase,message:String(e),stack:e.stack||null};errors.push(row);console.log("V2_FEASIBILITY_ERROR",JSON.stringify({name:c.name,...row}));});
  const act=el=>c.mobile?el.tap({timeout:15000}):el.click({timeout:15000});
  const state=()=>page.evaluate(async()=>{
   const {lib,game,_status}=await import("/noname.js");
   return {mode:lib.config.mode,versus:lib.config.mode_config.xingBei?.versus_mode??null,choose:lib.config.mode_config.xingBei?.choose_number??null,chooseMode:lib.config.mode_config.xingBei?.choose_mode??null,teamSequence:lib.config.mode_config.xingBei?.team_sequence??null,freeChoose:lib.config.mode_config.xingBei?.free_choose??null,playerCount:game.players.length,meExists:!!game.me,firstActExists:!!_status.firstAct,handCounts:game.players.map(p=>p.countCards("h")),startCardCounts:game.players.map(p=>Array.isArray(p._start_cards)?p._start_cards.length:null),allInitialized:game.players.every(p=>!!p.name),eventName:_status.event?.name??null};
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
   assert.equal(evidence.before.versus,c.versus);
   assert.equal(evidence.before.choose,c.choose);
   assert.equal(evidence.before.chooseMode,"多选1");
   assert.equal(evidence.before.meExists,true);
   assert.equal(evidence.before.firstActExists,true);
   if(c.custom){assert.equal(evidence.before.teamSequence,"crossed");assert.equal(evidence.before.freeChoose,false);}
   evidence.initializationPass=true;
   console.log("V2_FEASIBILITY_INITIALIZATION",JSON.stringify(evidence));
   phase="native-character-choice";
   const selectable=page.locator(".dialog .button.selectable").filter({visible:true});
   await selectable.first().waitFor({state:"visible",timeout:15000});
   await act(selectable.first());
   // Native auto-confirm may already advance the event and remove the button.
   // Resolve this from the actual engine event, never from a fabricated outcome.
   await page.waitForTimeout(1500);
   const selectedState=await state();
   console.log("V2_FEASIBILITY_AFTER_CHOICE",JSON.stringify({name:c.name,state:selectedState}));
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
   evidence.drawPass=true;evidence.complete=true;
  }catch(e){evidence.error={phase,message:String(e)};console.log("V2_FEASIBILITY_CASE_ERROR",JSON.stringify({name:c.name,...evidence.error}));}
  finally{
   evidence.errors=errors;results.push(evidence);
   console.log("V2_FEASIBILITY_CASE",JSON.stringify(evidence));
   await ctx.close();
  }
 }
}finally{
 await browser.close();
 writeFileSync(path,original);
 assert.equal(sha(readFileSync(path,"utf8")),sha(original),"Runtime file not restored");
 console.log("V2_FEASIBILITY_ORIGINAL_RESTORED",sha(original));
 writeFileSync("artifacts/v2-lifecycle-feasibility/results.json",JSON.stringify({originalHash:sha(original),temporaryHash:sha(candidate),results,disclaimer:"Only a disposable existing V2 review base; not the built 1.7.4 candidate or source parity acceptance."},null,2));
}
assert.equal(results.length,3);
assert.ok(results.every(r=>r.complete),"Feasibility test has not passed, no release approval");

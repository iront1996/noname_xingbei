#!/usr/bin/env node
// Controlled native settlement probes. The disposable browser response alone
// queues a fixture between native initial deal and native phaseLoop. All skills,
// hooks, mark changes and damage are executed by the unmodified game engine.
// No production file, network service or persisted game state is modified.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");
const base="http://127.0.0.1:8765/";
const runtime=readFileSync("mode/xingBei.js","utf8");
const sha=s=>createHash("sha256").update(s).digest("hex");
const anchor="game.gameDraw(firstChoose);\n            game.phaseLoop(firstChoose);";
assert.equal(runtime.split(anchor).length,2,"Native startup anchor drift");
const fixture=async function(event){
 const {game,lib}=await import("/noname.js");
 const executions=globalThis.__v2NativeSettlementExecutions=(globalThis.__v2NativeSettlementExecutions||0)+1;
 const report=globalThis.__v2NativeSettlementReview={executions,finished:false,initialHands:game.players.map(p=>p._start_cards?.length??null),cases:[]};
 const check=(value,label)=>{if(!value)throw Error(label);};
 const run=async(name,fn)=>{
  const entry={name,pass:false};report.cases.push(entry);
  try{entry.detail=await fn();entry.pass=true;}catch(e){entry.error=String(e);entry.stack=e.stack||null;}
  console.log("V2_NATIVE_SETTLEMENT_CASE",JSON.stringify(entry));
 };
 try{
  check(executions===1,"Fixture executed more than once");
  check(game.players.length===4&&report.initialHands.every(n=>n===4),"Initial native deal not observed");
  const actor=game.players.find(p=>p!==game.me&&p.side===game.me.side);
  const enemy=game.players.find(p=>p.side!==actor.side);
  check(actor&&enemy,"No real fixture players");
  const mark=async(p,k,n)=>{const change=p.setZhiShiWu(k,n);if(change)await change;check(p.countZhiShiWu(k)===n,"Set fixture mark "+k+" wanted="+n+" actual="+p.countZhiShiWu(k)+" owned="+p.hasSkill(k));};
  const hook=async(name,trigger,player)=>{
   const x=game.createEvent(name,false);x.player=player;
   x.setContent(async function(event){const y=event.trigger(trigger);if(y)await y;});
   await x;return x;
  };
  await run("taunt-native-use-and-cleanup",async()=>{
   check(typeof lib.skill.san_tiaoXin?.content==="function","Taunt absent");
   actor.addSkill(["san_tiaoXin","nuQi","zhiXing"]);
   await mark(actor,"nuQi",1);await mark(actor,"zhiXing",0);
   check(!game.players.some(p=>p.side!==actor.side&&p.hasZhiShiWu("san_tiaoXinX")),"Unexpected pre-existing taunt");
   check(lib.skill.san_tiaoXin.filter(event,actor)&&lib.skill.san_tiaoXin.filterTarget(null,actor,enemy),"Taunt not legal for fixture");
   await actor.useSkill("san_tiaoXin",[enemy]);
   const settled={rage:actor.countZhiShiWu("nuQi"),execution:actor.countZhiShiWu("zhiXing"),targetMark:enemy.countZhiShiWu("san_tiaoXinX"),skill:enemy.hasSkill("san_tiaoXinX"),owner:enemy.storage.san_tiaoXinX_player===actor,repeatDenied:!lib.skill.san_tiaoXin.filter(event,actor)};
   check(settled.rage===0&&settled.execution===1&&settled.targetMark===1&&settled.skill&&settled.owner&&settled.repeatDenied,"Taunt native settlement mismatch "+JSON.stringify(settled));
   const begin=await hook("xingDong","xingDongBegin",enemy);
   check(begin.canTeShu===false&&enemy.hasSkill("san_tiaoXinX_xianZhi"),"Native action restriction missing");
   await hook("xingDong","xingDongAfter",enemy);
   const cleanup={mark:enemy.countZhiShiWu("san_tiaoXinX"),skill:enemy.hasSkill("san_tiaoXinX")};
   check(cleanup.mark===0&&!cleanup.skill,"Taunt did not clean up");
   if(enemy.hasSkill("san_tiaoXinX_xianZhi"))enemy.removeSkill("san_tiaoXinX_xianZhi");
   actor.removeSkill(["san_tiaoXin","nuQi","zhiXing"]);
   return {settled,actionRestriction:true,cleanup};
  });
  await run("wave-native-basic-effect-hook",async()=>{
   check(typeof lib.skill.boYongZhiLi?.content==="function","Wave absent");
   actor.addSkill(["boYongZhiLi","lingYong"]);await mark(actor,"lingYong",0);
   await hook("v2FixtureBasicEffect","otherJiChuXiaoGuo",enemy);
   const first=actor.countZhiShiWu("lingYong");
   await hook("v2FixtureBasicEffect","otherJiChuXiaoGuo",enemy);
   const second=actor.countZhiShiWu("lingYong");
   check(first===1&&second===2,"Wave native mark settlement mismatch: "+first+","+second);
   actor.removeSkill(["boYongZhiLi","lingYong"]);
   return {before:0,afterFirst:first,afterSecond:second,scope:"actual trigger dispatch; not a complete elemental card chain"};
  });
  await run("bard-native-spell-damage",async()=>{
   check(typeof lib.skill.yongHengQiuTuXingTai?.content==="function","Bard absent");
   actor.addSkill("yongHengQiuTuXingTai");
   if(!actor.isHengZhi()){const turn=actor.hengZhi();if(turn)await turn;}
   check(actor.isHengZhi(),"Native horizontal state missing");
   const before=actor.countCards("h");
   const damage=actor.faShuDamage(1,enemy,"nocard");
   await damage;
   const after=actor.countCards("h");
   const settled={before,after,num:damage.num,original_num:damage.original_num,faShu:damage.faShu,horizontal:actor.isHengZhi()};
   check(settled.faShu===true&&settled.num===0&&before===after,"Bard native spell damage did not cancel exactly one "+JSON.stringify(settled));
   actor.removeSkill("yongHengQiuTuXingTai");
   return settled;
  });
 }catch(e){report.fatal={message:String(e),stack:e.stack||null};}
 finally{report.finished=true;}
};
// The original startup source is served unchanged except for queueing one
// test-only native event. Its response is never persisted or released.
const injected=runtime.replace(anchor,"game.gameDraw(firstChoose);\n            game.createEvent('v2NativeSettlementFixture',false).setContent("+fixture.toString()+");\n            game.phaseLoop(firstChoose);");
const dir="artifacts/v2-native-settlement";
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
let report=null,failed=null,routeHits=0;const errors=[];
try{
 await ctx.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==new URL(base).origin||req.resourceType()==="media"||/\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|mp4|webm|m3u8|mid|midi)$/i.test(u.pathname)){await route.abort();return;}
  if(u.pathname==="/mode/xingBei.js"){
   const response=await route.fetch();assert.equal(await response.text(),runtime,"Unexpected runtime bytes");
   routeHits++;await route.fulfill({response,body:injected});return;
  }
  await route.continue();
 });
 await ctx.routeWebSocket(/.*/,s=>s.close({code:1000,reason:"isolated native review"}));
 const page=await ctx.newPage();
 page.on("dialog",d=>/GPL|开源声明|触屏|触摸/.test(d.message())?d.accept():d.dismiss());
 page.on("pageerror",e=>{errors.push({message:String(e),stack:e.stack});console.log("V2_NATIVE_PAGEERROR",String(e));});
 page.on("console",m=>{if(m.text().startsWith("V2_NATIVE_SETTLEMENT_CASE"))console.log(m.text());});
 await page.goto(base,{waitUntil:"domcontentloaded",timeout:60000});
 const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true});
 await skip.waitFor({state:"visible",timeout:90000});await skip.click();
 const choose=page.getByText("选择角色",{exact:true}).filter({visible:true});
 await choose.waitFor({state:"visible",timeout:45000});
 const selectable=page.locator(".dialog .button.selectable").filter({visible:true}).first();
 await selectable.waitFor({state:"visible",timeout:15000});await selectable.click();
 await page.waitForTimeout(1500);
 const state=await page.evaluate(async()=>{const {game,_status}=await import("/noname.js");return {name:_status.event?.name,initialized:game.players.every(p=>!!p.name)};});
 if(state.name==="chooseButton"&&!state.initialized){const confirm=page.locator(".control").getByText("确定",{exact:true}).filter({visible:true});if(await confirm.count()===1&&await confirm.isVisible())await confirm.click({timeout:3000});}
 try{await page.waitForFunction(()=>globalThis.__v2NativeSettlementReview?.finished===true,undefined,{timeout:90000});}
 finally{report=await page.evaluate(()=>globalThis.__v2NativeSettlementReview??null);}
 assert.ok(routeHits>=1,"Fixture runtime response not served");
 assert.equal(report?.executions,1,"Exactly one native fixture execution required; duplicate source reads are not duplicate events");
 assert.equal(errors.length,0,"Native page error");
 assert.equal(report?.finished,true,"Native fixture incomplete");
 assert.equal(report.fatal,undefined,"Native fixture fatal: "+JSON.stringify(report.fatal));
 assert.equal(report.cases.length,3);assert.ok(report.cases.every(x=>x.pass),"One or more native settlement probes failed");
}catch(e){failed=String(e);console.log("V2_NATIVE_SETTLEMENT_FAIL",failed);}
finally{
 await ctx.close();await browser.close();
 assert.equal(sha(readFileSync("mode/xingBei.js","utf8")),sha(runtime),"Runtime file changed");
 writeFileSync(dir+"/results.json",JSON.stringify({runtimeHash:sha(runtime),routeHits,report,errors,failed,note:"Controlled native fixture only. Not full character, extension, resource or release acceptance."},null,2));
 console.log("V2_NATIVE_SETTLEMENT_RESULT",JSON.stringify({routeHits,report,errors,failed}));
}
assert.equal(failed,null);

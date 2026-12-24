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
 const {game,lib,get,_status}=await import("/noname.js");
 const executions=globalThis.__v2NativeSettlementExecutions=(globalThis.__v2NativeSettlementExecutions||0)+1;
 const report=globalThis.__v2NativeSettlementReview={executions,profile:globalThis.__v2FifthProfile,finished:false,initialHands:game.players.map(p=>p._start_cards?.length??null),cases:[]};
 const check=(value,label)=>{if(!value)throw Error(label);};
 const run=async(name,fn)=>{const entry={name,pass:false};report.cases.push(entry);try{entry.detail=await fn();entry.pass=true;}catch(e){entry.error=String(e);entry.stack=e.stack||null;}console.log("V2_NATIVE_SETTLEMENT_CASE",JSON.stringify(entry));};
 const mark=async(p,k,n)=>{const x=p.setZhiShiWu(k,n);if(x)await x;check(p.countZhiShiWu(k)===n,"Fixture mark "+k+" expected "+n+" got "+p.countZhiShiWu(k));};
 const hook=async(name,trigger,player,extra={})=>{const x=game.createEvent(name,false);x.player=player;Object.assign(x,extra);
  x.setContent(async function(event){const y=event.trigger(event.reviewHook);if(y)await y;});x.reviewHook=trigger;await x;return x;};
 const beforePhase=_status.currentPhase;
 try{
  check(executions===1,"Fixture executed more than once");
  check(report.initialHands.every(n=>n===4),"Initial deal not observed");
  const aiEnemy=game.players.find(p=>p.side!==game.me.side);
  const aiMate=game.players.find(p=>p!==aiEnemy&&p.side===aiEnemy.side);
  check(aiEnemy&&aiMate,"Missing native AI players");
  if(report.profile==="soul"){
   check(game.players.length===6,"Expected 3v3");
   await run("soul-link-native-creation-and-transfer",async()=>{
    const actor=aiEnemy; _status.currentPhase=actor;
    actor.addSkill(["san_lingHunLianJie","huangSeLingHun","lanSeLingHun"]);
    await mark(actor,"huangSeLingHun",1);await mark(actor,"lanSeLingHun",1);
    check(lib.skill.san_lingHunLianJie.filter(event,actor),"Creation predicate false in 3v3");
    await hook("qiDong","qiDong",actor);
    const target=actor.storage.san_lingHunLianJieTarget;
    const creation={actor:actor.name,target:target?.name,yellow:actor.countZhiShiWu("huangSeLingHun"),blue:actor.countZhiShiWu("lanSeLingHun"),targetMark:target?.countZhiShiWu("san_lingHunLianJie"),teammate:target!==actor&&target?.side===actor.side,repeatDenied:!lib.skill.san_lingHunLianJie.filter(event,actor)};
    check(creation.yellow===0&&creation.blue===0&&creation.targetMark===1&&creation.teammate&&creation.repeatDenied,"Native creation mismatch "+JSON.stringify(creation));
    // Use native discard to establish sufficient hand space; do not synthesize cards or modify skill functions.
    for(const p of [actor,target]){const h=p.getCards("h");if(h.length)await p.discard(h);}
    const source=game.me, transfers=[];
    for(const [victim,receiver] of [[target,actor],[actor,target]]){
     for(const p of [actor,target]){const h=p.getCards("h");if(h.length)await p.discard(h);}
     await mark(actor,"lanSeLingHun",2);
     const before=game.getGlobalHistory("everything").length;
     const damage=victim.faShuDamage(2,source,"nocard");await damage;
     const events=game.getGlobalHistory("everything").slice(before).filter(e=>e.name==="damage"&&e.san_lingHunLianJie===true);
     const detail={victim:victim.name,receiver:receiver.name,remainingOriginal:damage.num,blueAfter:actor.countZhiShiWu("lanSeLingHun"),transfers:events.map(e=>({player:e.player?.name,amount:e.num,spell:e.faShu===true,receiver:e.player===receiver,chainFlag:e.san_lingHunLianJie===true})),victimHand:victim.countCards("h"),receiverHand:receiver.countCards("h")};
     transfers.push(detail);
     check(detail.remainingOriginal===1&&detail.blueAfter===1&&events.length===1&&events[0].player===receiver&&events[0].num===1&&events[0].faShu===true,"Native transfer/recursion mismatch "+JSON.stringify(detail));
     check(detail.victimHand===1&&detail.receiverHand===1,"Native damage draw mismatch "+JSON.stringify(detail));
    }
    actor.removeSkill(["san_lingHunLianJie","huangSeLingHun","lanSeLingHun"]);
    return {creation,transfers,scope:"AI native choices; both damage directions and one-transfer recursion guard"};
   });
   await run("five-element-restraint-real-weakness-removal",async()=>{
    const victim=aiEnemy, owner=aiMate, observer=game.players.find(p=>p!==victim&&p!==owner&&p!==game.me);
    check(observer,"No wave observer");
    observer.addSkill(["boYongZhiLi","lingYong"]);await mark(observer,"lingYong",0);
    victim.addSkill("wuXiShuFu_xiaoGuo");owner.storage.wuXiShuFu=true;victim.storage.wuXiShuFuPlayer=owner;
    await mark(victim,"wuXiShuFu_xiaoGuo",1);
    const actualCard=victim.getCards("h")[0]||get.cards(1)[0];
    await victim.addJiChuXiaoGuo(actualCard,"_xuRuo",owner);
    check(victim.hasJiChuXiaoGuo("_xuRuo"),"Real weakness card not present");
    const before=observer.countZhiShiWu("lingYong");
    const act=await hook("xingDong","xingDongBefore",victim);
    const result={before,after:observer.countZhiShiWu("lingYong"),weakness:victim.hasJiChuXiaoGuo("_xuRuo"),restraint:victim.hasZhiShiWu("wuXiShuFu_xiaoGuo"),ownerFlag:!!owner.storage.wuXiShuFu,skipped:act.xuRuo===true,discarded:get.position(actualCard,true)==="d"};
    check(result.after===before+1&&!result.weakness&&!result.restraint&&!result.ownerFlag&&result.discarded,"Five-element restraint did not settle "+JSON.stringify(result));
    observer.removeSkill(["boYongZhiLi","lingYong"]);return result;
   });
   await run("bard-physical-damage-not-reduced",async()=>{
    const actor=aiEnemy;actor.addSkill("yongHengQiuTuXingTai");
    if(!actor.isHengZhi())await actor.hengZhi();
    const h=actor.getCards("h");if(h.length)await actor.discard(h);
    const dmg=actor.damage(1,game.me,"nocard");dmg.canZhiLiao=false;await dmg;
    const result={num:dmg.num,physical:!dmg.faShu,hand:actor.countCards("h")};
    check(result.num===1&&result.physical&&result.hand===1,"Physical damage incorrectly reduced "+JSON.stringify(result));actor.removeSkill("yongHengQiuTuXingTai");return result;
   });
  }else{
   await run("enabled-extension-16-character-registry",async()=>{
    check(lib.config["extension_百年战争·纷争_enable"]===true,"Extension not enabled in real profile");
    const ids=Object.keys(lib.character).filter(k=>k.startsWith("bnzz_fz_")).sort();
    const expected=["chenMoZhiShou","shouLingTanXianJia","chiChuiDouShi","heiGuangLieRen","siJiLvHu","tiDengRen","zangHunZhe","aoShuZhiHun","siXiangShenShi","fuWenXueZhe","shengDianFaGuan","yuanChuJingLing","yaoGuangShiZhe","heiYaMoYi","siShen","shouLingYingCi"].map(x=>"bnzz_fz_"+x).sort();
    check(JSON.stringify(ids)===JSON.stringify(expected),"Character registry mismatch "+JSON.stringify(ids));
    let count=0;for(const id of ids){const data=lib.character[id];const skills=data.skills||data[3];check(Array.isArray(skills)&&skills.length>0,"Character has no skills "+id);for(const k of skills){check(!!lib.skill[k],"Missing registered skill "+id+"/"+k);count++;}}
    return {ids,characterSkillReferences:count,voiceEnabled:game.getExtensionConfig("百年战争·纷争","voiceAudio")};
   });
   await run("extension-cattail-warmup-native",async()=>{
    const p=aiEnemy;p.addSkill(["bnzz_fz_reShen","bnzz_fz_huoLi"]);await mark(p,"bnzz_fz_huoLi",0);
    await hook("xingDong","xingDongBefore",p);const one=p.countZhiShiWu("bnzz_fz_huoLi");await hook("xingDong","xingDongBefore",p);const two=p.countZhiShiWu("bnzz_fz_huoLi");
    check(one===1&&two===2,"Warmup mismatch "+one+","+two);p.removeSkill(["bnzz_fz_reShen","bnzz_fz_huoLi"]);return {before:0,one,two};
   });
   await run("extension-milestone-mark-native",async()=>{
    const p=aiEnemy;p.addSkill(["bnzz_fz_miLingZhiLi","bnzz_fz_lingShi"]);await mark(p,"bnzz_fz_lingShi",0);
    _status.currentPhase=p;
    await hook("v2FixtureAttackMiss","gongJiWeiMingZhong",aiMate,{source:p,yingZhan:false});const one=p.countZhiShiWu("bnzz_fz_lingShi");
    await hook("v2FixtureAttackMiss","gongJiWeiMingZhong",aiMate,{source:p,yingZhan:true});const response=p.countZhiShiWu("bnzz_fz_lingShi");
    check(one===1&&response===1,"Missing normal/response distinction "+one+","+response);p.removeSkill(["bnzz_fz_miLingZhiLi","bnzz_fz_lingShi"]);return {normalMiss:one,responseMiss:response};
   });
  }
 }catch(e){report.fatal={message:String(e),stack:e.stack||null};}
 finally{_status.currentPhase=beforePhase;report.finished=true;}
};
// The original startup source is served unchanged except for queueing one
// test-only native event. Its response is never persisted or released.
const injected=runtime.replace(anchor,"game.gameDraw(firstChoose);\n            game.createEvent('v2NativeSettlementFixture',false).setContent("+fixture.toString()+");\n            game.phaseLoop(firstChoose);");
const profile=process.env.V2_FIFTH_PROFILE;
assert.ok(["soul","extension"].includes(profile));
const dir="artifacts/v2-fifth-"+profile;
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
let report=null,failed=null,routeHits=0;const errors=[];
await ctx.addInitScript(p=>{globalThis.__v2FifthProfile=p;},profile);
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
 page.on("console",m=>{if(m.text().startsWith("V2_NATIVE_SETTLEMENT_CASE")||/百年战争·纷争|扩展资源准备失败/.test(m.text()))console.log("V2_BROWSER",m.text().slice(0,2000));});
 page.on("requestfailed",req=>{if(decodeURIComponent(req.url()).includes("百年战争·纷争")&&!/\.(mp3|ogg|wav)$/i.test(req.url()))console.log("V2_EXTENSION_REQUEST_FAILED",req.url(),req.failure()?.errorText);});
 await page.goto(base,{waitUntil:"domcontentloaded",timeout:60000});
 const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true});
 await skip.waitFor({state:"visible",timeout:90000});
 if(profile==="soul")await page.evaluate(async()=>{const {game}=await import("/noname.js");game.saveConfig("versus_mode","three","xingBei");game.saveConfig("choose_number",5,"xingBei");});
 else {
  const saved=await page.evaluate(async()=>{const {game,lib}=await import("/noname.js");game.saveConfig("extension_百年战争·纷争_enable",true);game.saveExtensionConfig("百年战争·纷争","voiceAudio",false);return {enabled:lib.config["extension_百年战争·纷争_enable"],voice:game.getExtensionConfig("百年战争·纷争","voiceAudio")};});
  console.log("V2_EXTENSION_SAVED",JSON.stringify(saved));assert.equal(saved.enabled,true);assert.equal(saved.voice,false);
  await page.reload({waitUntil:"domcontentloaded",timeout:60000});
 }
 const choose=page.getByText("选择角色",{exact:true}).filter({visible:true});
 const returnToGame=page.getByText("返回星杯传说",{exact:true}).filter({visible:true});
 // A native reload may already advance past the tutorial. Accept only an
 // observed original tutorial or character-selection UI, never a fabricated result.
 if(profile==="extension"){
  try{await skip.or(choose).or(returnToGame).first().waitFor({state:"visible",timeout:60000});}catch(e){
   const observed=await page.evaluate(async()=>{const {lib,game,_status}=await import("/noname.js");return {enabled:lib.config["extension_百年战争·纷争_enable"],voice:game.getExtensionConfig("百年战争·纷争","voiceAudio"),mode:lib.config.mode,registered:Object.keys(lib.character).filter(k=>k.startsWith("bnzz_fz_")).length,event:_status.event?.name,body:document.body.innerText.slice(0,1600)};}).catch(e=>({error:String(e)}));console.log("V2_EXTENSION_RELOAD_STATE",JSON.stringify(observed));await page.screenshot({path:dir+"/reload-state.png"}).catch(()=>{});throw e;
  }
 }
 if(await returnToGame.isVisible()){console.log("V2_EXTENSION_NATIVE_TUTORIAL_RETURN");await returnToGame.click();}
 else if(await skip.isVisible())await skip.click();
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

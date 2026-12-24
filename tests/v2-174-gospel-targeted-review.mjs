#!/usr/bin/env node
// Targeted Gospel native settlement probes (fixed roster, no gameplay changes). The disposable browser response alone
// queues a fixture after native initial deal; Gospel waits for native phaseLoop initialization. All skills,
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
 const {game,lib,get,ui,_status}=await import("/noname.js");
 const executions=globalThis.__v2NativeSettlementExecutions=(globalThis.__v2NativeSettlementExecutions||0)+1;
 const report=globalThis.__v2NativeSettlementReview={executions,profile:globalThis.__v2FifthProfile,finished:false,initialHands:game.players.map(p=>p._start_cards?.length??null),cases:[]};
 const check=(value,label)=>{if(!value)throw Error(label);};
 const run=async(name,fn)=>{const entry={name,pass:false};report.cases.push(entry);try{entry.detail=await fn();entry.pass=true;}catch(e){entry.error=String(e);entry.stack=e.stack||null;}console.log("V2_NATIVE_SETTLEMENT_CASE",JSON.stringify(entry));};
 const mark=async(p,k,n)=>{const x=p.setZhiShiWu(k,n);if(x)await x;check(p.countZhiShiWu(k)===n,"Fixture mark "+k+" expected "+n+" got "+p.countZhiShiWu(k));};
 const hook=async(name,trigger,player,extra={})=>{const x=game.createEvent(name,false);x.player=player;Object.assign(x,extra);x.setContent(async function(event){const y=event.trigger(event.reviewHook);if(y)await y;});x.reviewHook=trigger;await x;return x;};
 const clean=async(p,keep=[])=>{let h=p.getCards("h").filter(c=>!keep.includes(c));if(h.length)await p.discard(h);};
 const beforePhase=_status.currentPhase;
 try{
  check(executions===1&&report.initialHands.every(n=>n===4),"Native deal or fixture count incorrect");
  check(game.players.length===4,"Expected 2v2");
  const actor=report.profile==="gospel"?game.players.find(p=>p.side!==game.me.side):game.me, mate=game.players.find(p=>p!==actor&&p.side===actor.side);
  check(actor&&mate,"Missing native players");event.player=actor;_status.currentPhase=actor;
  const roster=globalThis.__v2GospelRoster;
  report.roster={expected:roster,actual:game.players.map(p=>({name:p.name,side:p.side,seat:p.playerid,healing:p.zhiLiao,skills:p.getSkills()}))};
  check(actor.name===roster.actor&&mate.name===roster.mate&&game.me.name===roster.recipient&&game.players.find(p=>p!==game.me&&p.side===game.me.side)?.name===roster.other,"Pinned native roster mismatch "+JSON.stringify(report.roster));
  if(report.profile==="gospel"){
   const recipient=game.me;
   if(roster.actor==="daZuiSiJiao"){check(["sheZui","fuYin","daZuiQianCheng"].every(k=>actor.hasSkill(k)),"Native Gospel owner must already possess its skills");}
   else actor.addSkill(["sheZui","fuYin","daZuiQianCheng"]); // legacy synthetic fixture, explicitly identified in report
   report.roster.synthetic=roster.actor!=="daZuiSiJiao";
   recipient.addSkill("daZuiLuBiaoX");await mark(recipient,"daZuiLuBiaoX",1);actor.storage.daZuiLuBiaoTarget=recipient;
   const test=async(overflow)=>{
    await clean(recipient); const targetCount=overflow?recipient.getHandcardLimit():0;
    if(targetCount>0)await recipient.draw(targetCount);
    check(recipient.countCards("h")===targetCount,"Recipient native hand prep failed");
    const drawn=mate.getCards("h")[0]||get.cards(1)[0];
    if(!mate.getCards("h").includes(drawn))await mate.gain(drawn,"gain2");
    await clean(mate,[drawn]);check(mate.countCards("h")===1,"Unique victim card required");
    await mark(actor,"daZuiQianCheng",0);
    if(actor.zhiLiao!==1)await actor.changeZhiLiao(1-actor.zhiLiao,actor);
    check(actor.zhiLiao===1&&actor.storage.daZuiLuBiaoTarget===recipient,"Gospel precondition");
    actor.storage.fuYinCard=recipient.getCards("h")[0]||null; // stale previous record must be replaced by native content
    globalThis.__v2OverflowCard=overflow?drawn:null;
    check(!!ui.shiQiInfo&&game.hongShiQi>0&&game.lanShiQi>0,"Native phaseLoop scoreboard must exist before this fixture");
    const start=game.getGlobalHistory("everything").length;
    const beforeGains=new Map(game.players.map(p=>[p,p.getAllHistory("gain").length]));
    const beforeMorale={red:game.hongShiQi,blue:game.lanShiQi};
    const beforeHealing=game.players.map(p=>({name:p.name,seat:p.playerid,healing:p.zhiLiao,limit:p.getZhiLiaoLimit()}));
    // Observe the exact real DOM card across native hand and discard containers.
    // Merely observing DOM mutations never changes a card or its legal choices.
    const zones=new Map([[ui.discardPile,"discard"]]);
    for(const p of game.players){for(const node of [p.node.handcards1,p.node.handcards2]){if(node)zones.set(node,p===recipient?"recipient":p===actor?"actor":p===mate?"victim":"other");}}
    const cardMoves=[];
    const observe=records=>{for(const r of records){for(const n of r.addedNodes){if(n===drawn)cardMoves.push({zone:zones.get(r.target),kind:"enter",id:drawn.cardid});}for(const n of r.removedNodes){if(n===drawn)cardMoves.push({zone:zones.get(r.target),kind:"exit",id:drawn.cardid});}}};
    const observer=new MutationObserver(observe);for(const zone of zones.keys())observer.observe(zone,{childList:true});
    globalThis.__v2OverflowSelection=null;
    try{await hook("faShu","faShuEnd",actor,{yingZhan:false});}finally{observe(observer.takeRecords());observer.disconnect();}
    const history=game.getGlobalHistory("everything").slice(start);
    // Native gain records live in each player's gain history, not in the global everything list.
    const nativeGains=game.players.flatMap(p=>p.getAllHistory("gain").slice(beforeGains.get(p)));
    const movements=[...history.filter(e=>e.name==="discard"),...nativeGains].filter(e=>Array.isArray(e.cards)&&e.cards.includes(drawn)).map(e=>({name:e.name,player:e.player?.name,recipient:e.player===recipient,actor:e.player===actor,fromMate:e.player===mate,overflow:e.baoPai===true}));
    const entered=cardMoves.filter(m=>m.kind==="enter").map(m=>m.zone).filter((zone,index,all)=>index===0||zone!==all[index-1]);
    const copies=[...game.players.flatMap(p=>p.getCards("h")),...ui.discardPile.childNodes].filter(c=>c.cardid===drawn.cardid).length;
    const result={overflow,card:drawn.cardid,position:get.position(drawn,true),recorded:actor.storage.fuYinCard===drawn,recipientHas:recipient.getCards("h").includes(drawn),actorHas:actor.getCards("h").includes(drawn),piety:actor.countZhiShiWu("daZuiQianCheng"),actorHealing:actor.zhiLiao,movements,cardMoves,entered,copies,overflowChoice:globalThis.__v2OverflowSelection||null,relatedMoraleEvents:history.filter(e=>e.name==="changeShiQi"&&e.num<0).length,beforeMorale,afterMorale:{red:game.hongShiQi,blue:game.lanShiQi},nativeGains:nativeGains.map(e=>({name:e.name,player:e.player?.name,cards:e.cards?.map(c=>c.cardid)||[]}))};
    result.beforeHealing=beforeHealing;result.afterHealing=game.players.map(p=>({name:p.name,seat:p.playerid,healing:p.zhiLiao,limit:p.getZhiLiaoLimit()}));
    result.actorName=actor.name;result.mateName=mate.name;result.recipientName=recipient.name;result.actorSkills=actor.getSkills();
    result.healingEvents=history.filter(e=>e.name==="changeZhiLiao").map(e=>({name:e.name,num:e.num,player:e.player?.name,source:e.source?.name,actor:e.player===actor,parentChain:Array.from({length:5},(_,i)=>{const x=e.getParent?.(i+1);return x?{name:x.name,skill:x.skill,player:x.player?.name}:null;}).filter(Boolean)}));
    result.nativeTriggerEvents=history.filter(e=>e.name==="trigger"||e.name==="useSkill").map(e=>({name:e.name,skill:e.skill,player:e.player?.name}));
    const isFrom=(e,k)=>e.parentChain.some(p=>p.name===k||p.skill===k);
    const costs=result.healingEvents.filter(e=>e.actor&&e.num===-1&&isFrom(e,"fuYin"));
    const extras=result.healingEvents.filter(e=>e.actor&&e.num>0);
    const gospelRewards=result.healingEvents.filter(e=>e.num>=0&&isFrom(e,"fuYin"));
    const expectedExtra=roster.extraSkill;
    result.attribution={costs:costs.length,actorExtras:extras,expectedExtra,gospelRewards,legacyAbsoluteAssertion:result.actorHealing===0};
    report.cases.at(-1).detail=result;
    console.log("V2_GOSPEL_ATTRIBUTION",JSON.stringify({overflow,actor:result.actorName,mate:result.mateName,recipient:result.recipientName,actorHealing:result.actorHealing,beforeHealing,afterHealing:result.afterHealing,attribution:result.attribution,healingEvents:result.healingEvents}));
    globalThis.__v2OverflowCard=null;
    check(result.recorded&&result.piety===1&&!result.actorHas,"Native Gospel/absolution settlement mismatch "+JSON.stringify(result));
    check(costs.length===1,"Expected exactly one actor -1 Gospel cost "+JSON.stringify(result));
    check(!gospelRewards.some(e=>e.actor),"Gospel must never reward its own actor "+JSON.stringify(result));
    check(gospelRewards.length===(overflow?0:1),"Gospel reward must occur only without morale loss "+JSON.stringify(result));
    if(expectedExtra){
      check(extras.length===1&&extras[0].num===1&&isFrom(extras[0],expectedExtra)&&!isFrom(extras[0],"fuYin")&&result.actorHealing===1,"Expected isolated original innate +1, reproducing legacy false negative "+JSON.stringify(result));
    }else check(extras.length===0&&result.actorHealing===0,"Unexplained actor recovery "+JSON.stringify(result));
    check(result.copies===1&&entered.filter(z=>z==="recipient").length===1&&!entered.includes("actor")&&!entered.includes("other")&&movements.filter(e=>e.name==="discard"&&e.fromMate).length===1&&!movements.some(e=>e.name==="gain"&&e.actor),"Exact native card conservation/transfer violation "+JSON.stringify(result));
    const moraleLoss=(beforeMorale.red+beforeMorale.blue)-(result.afterMorale.red+result.afterMorale.blue);
    if(overflow)check(result.position==="d"&&!result.recipientHas&&entered.at(-1)==="discard"&&movements.filter(e=>e.name==="discard"&&e.recipient&&e.overflow).length===1&&result.overflowChoice?.card===drawn.cardid&&moraleLoss===1&&result.relatedMoraleEvents===1,"Exact card overflow not observed "+JSON.stringify(result));
    else check(result.recipientHas&&result.position==="h"&&entered.at(-1)==="recipient"&&moraleLoss===0&&result.relatedMoraleEvents===0,"Normal gain did not persist "+JSON.stringify(result));
    return result;
   };
   await run("absolution-gospel-normal-transfer",()=>test(false));
   await run("absolution-gospel-same-card-overflow",()=>test(true));
  }else{
   const pay=report.profile==="bard-pay";
   await run(pay?"bard-rhapsody-concerto-native-pay":"bard-rhapsody-concerto-native-decline",async()=>{
    const holder=mate, foes=game.players.filter(p=>p.side!==actor.side);
    check(actor===game.me&&actor.name==="yinYouShiRen","Actual native local Bard required");
    check(foes.length===2,"Two legal opponents required");
    check(actor.hasSkill("chenLunXieZouQu")&&actor.hasSkill("jinJiShiPian"),"Native Bard skills missing");
    if(actor.isHengZhi())await actor.chongZhi();
    await mark(actor,"lingGan",0);await clean(actor);for(const f of foes)await clean(f);
    // Fixture arranges actual native deck cards only. The player, skills and UI
    // are native. No synthetic choices, AI modification or rule monkeypatch.
    const cards=[...ui.cardPile.childNodes].filter(c=>get.type(c)==="gongJi");
    const groups=new Map();for(const c of cards){const x=get.xiBie(c);if(x){if(!groups.has(x))groups.set(x,[]);groups.get(x).push(c);}}
    const pair=[...groups.values()].find(cs=>cs.length>=2)?.slice(0,2);
    check(pair,"No legal same-element attack-card pair in native deck");
    const other=[...ui.cardPile.childNodes].find(c=>!pair.includes(c));
    check(other&&actor.getHandcardLimit()>=3,"Three real cards needed for option one");
    await actor.gain([...pair,other],"gain2");check(actor.countCards("h")===3,"Native three-card setup failed");
    check(pair[0].cardid!==pair[1].cardid&&pair.every(c=>actor.getCards("h").includes(c)),"Distinct real payment cards required");
    holder.addSkill("yongHengYueZhang");await mark(holder,"yongHengYueZhang",1);
    holder.storage.yongHengYueZhang_player=actor;actor.storage.yongHengYueZhang_target=holder;
    globalThis.__v2BardChoice={pay,pair,foes,actions:[],targetConfirmed:false,costConfirmed:false};
    const start=game.getGlobalHistory("everything").length;
    await hook("phase","phaseBegin",holder);
    const history=game.getGlobalHistory("everything").slice(start);
    const triggered=history.filter(e=>["yongHengYueZhang_jiAngKuangXiangQu","chenLunXieZouQu","jinJiShiPian"].includes(e.name)).map(e=>({name:e.name,player:e.player?.name}));
    const damage=history.filter(e=>e.name==="damage"&&e.source===actor&&foes.includes(e.player)).map(e=>({target:e.player.name,playerId:e.player.playerid,num:e.num,spell:e.faShu===true}));
    const payments=history.filter(e=>e.name==="discard"&&e.player===actor&&e.cards?.length===2).map(e=>({ids:e.cards.map(c=>c.cardid),elements:e.cards.map(c=>get.xiBie(c))}));
    const choices=globalThis.__v2BardChoice;
    const result={profile:report.profile,actor:actor.name,triggered,damage,payments,expectedPair:pair.map(c=>c.cardid),paymentPosition:pair.map(c=>get.position(c,true)),inspiration:actor.countZhiShiWu("lingGan"),hand:actor.countCards("h"),holderMark:holder.countZhiShiWu("yongHengYueZhang"),linkRemoved:!actor.storage.yongHengYueZhang_target,distinctVictims:new Set(damage.map(d=>d.playerId)).size,actions:choices.actions,targetConfirmed:choices.targetConfirmed,costConfirmed:choices.costConfirmed};
    const c=triggered.findIndex(e=>e.name==="chenLunXieZouQu"),j=triggered.findIndex(e=>e.name==="jinJiShiPian");
    check(result.targetConfirmed&&result.costConfirmed,"Native target and cost UI must both be exercised "+JSON.stringify(result));
    check(j>=0&&triggered.filter(e=>e.name==="jinJiShiPian").length===1&&result.holderMark===0&&result.linkRemoved,"Exactly one later movement settlement and link removal required "+JSON.stringify(result));
    check(damage.length===2&&result.distinctVictims===2&&damage.every(d=>d.num===1&&d.spell),"Expected two native enemy spell damage events "+JSON.stringify(result));
    if(pay){
     check(c>=0&&j>c&&triggered.filter(e=>e.name==="chenLunXieZouQu").length===1,"Expected concerto before a single later movement settlement "+JSON.stringify(result));
     check(payments.length===1&&payments[0].elements[0]===payments[0].elements[1]&&JSON.stringify(payments[0].ids.slice().sort())===JSON.stringify(result.expectedPair.slice().sort())&&result.paymentPosition.every(x=>x==="d")&&result.inspiration===2&&result.hand===1,"Native exact card payment/mark mismatch "+JSON.stringify(result));
    }else{
     check(c<0&&payments.length===0&&result.paymentPosition.every(x=>x==="h")&&result.inspiration===1&&result.hand===3,"Native decline must not consume cards or resolve concerto; movement still resolves once "+JSON.stringify(result));
    }
    globalThis.__v2BardChoice=null;
    return result;
   });
  }
 }catch(e){report.fatal={message:String(e),stack:e.stack||null};}
 finally{_status.currentPhase=beforePhase;report.finished=true;}
};
// The original startup source is served unchanged except for queueing one
// test-only native event. Gospel needs the original phaseLoop step 0 scoreboard
// and morale initialization: use the existing native lib.onphase callback.
// Its response is never persisted or released.
const profile="gospel";
const rosterPresets={
 "native-failure-pair":{actor:"daZuiSiJiao",mate:"tianShi",recipient:"yongZhe",other:"nvWuShen"},
 "native-pass-pair":{actor:"daZuiSiJiao",mate:"lingHunShuShi",recipient:"xianZhe",other:"nvWuShen"},
 "legacy-pass-control":{actor:"shouLingWuShi",mate:"lingHunShuShi",recipient:"xianZhe",other:"nvWuShen"},
 "legacy-plague":{actor:"wenYiFaShi",mate:"tianShi",recipient:"yongZhe",other:"nvWuShen",extraSkill:"buXiu"},
 "legacy-dragon":{actor:"zhenLongNvWang",mate:"tianShi",recipient:"yongZhe",other:"nvWuShen",extraSkill:"longHunShouHu"}
};
const rosterKey=process.env.V2_GOSPEL_ROSTER;
const roster=rosterPresets[rosterKey];
assert.ok(roster,"Unknown roster preset");
const selectionAnchor="var characterChoice=list.randomGets(choose_number);";
const aiAnchor="var name=event.list.randomRemove();\n\t\t\t\t\t\t\t\t\tif(lib.characterReplace[name]&&lib.characterReplace[name].length) name=lib.characterReplace[name].randomGet();";
assert.ok(runtime.indexOf(selectionAnchor)>runtime.indexOf("chooseCharacterDuoXuanYi:function()")&&runtime.indexOf(selectionAnchor)<runtime.indexOf("chooseCharacterPhaseswap:function()"),"Native local character selection anchor drift");
assert.ok(runtime.indexOf(aiAnchor)>runtime.indexOf("chooseCharacterDuoXuanYi:function()")&&runtime.indexOf(aiAnchor)<runtime.indexOf("chooseCharacterPhaseswap:function()"),"Native AI roster selection anchor drift");
const rosterRuntime=runtime.replace(selectionAnchor,"var characterChoice=[globalThis.__v2GospelRoster.recipient];").replace(aiAnchor,"var roster=globalThis.__v2GospelRoster; var name=game.players[i].side===game.me.side?roster.other:(game.players.slice(0,i).some(p=>p!==game.me&&p.side!==game.me.side)?roster.mate:roster.actor); if(!lib.character[name])throw Error('Missing fixture character '+name); event.list.remove(name);");
const injected=rosterRuntime.replace(anchor,profile==="gospel"?"game.gameDraw(firstChoose);\n            lib.onphase.push(function v2GospelReview(){lib.onphase.remove(v2GospelReview);game.createEvent('v2NativeSettlementFixture',false).setContent("+fixture.toString()+");});\n            game.phaseLoop(firstChoose);":"game.gameDraw(firstChoose);\n            game.createEvent('v2NativeSettlementFixture',false).setContent("+fixture.toString()+");\n            game.phaseLoop(firstChoose);");
assert.ok(["gospel","bard-pay","bard-decline"].includes(profile));
const dir="artifacts/v2-gospel-targeted/"+rosterKey;
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
let report=null,failed=null,routeHits=0;const errors=[];const uiTrace=[];let lastObserved="";
const requiredPacks=["shiZhouNian",...(roster.actor==="daZuiSiJiao"?["teDian"]:roster.actor==="zhenLongNvWang"?["poXiao"]:[])];
await ctx.addInitScript(({r,packs})=>{
 globalThis.__v2FifthProfile="gospel";globalThis.__v2GospelRoster=r;
 // Fresh disposable browser: use the native saved character-pack setting BEFORE engine boot.
 if(location.origin==="http://127.0.0.1:8765"){const key="noname_0.9_config";const config=JSON.parse(localStorage.getItem(key)||"{}");config.characters=packs;localStorage.setItem(key,JSON.stringify(config));}
},{r:roster,packs:requiredPacks});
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
 page.on("console",m=>{if(m.text().startsWith("V2_GOSPEL_ATTRIBUTION")||m.text().startsWith("V2_NATIVE_SETTLEMENT_CASE")||/百年战争·纷争|扩展资源准备失败/.test(m.text()))console.log("V2_BROWSER",m.text().slice(0,12000));});
 page.on("requestfailed",req=>{if(decodeURIComponent(req.url()).includes("百年战争·纷争")&&!/\.(mp3|ogg|wav)$/i.test(req.url()))console.log("V2_EXTENSION_REQUEST_FAILED",req.url(),req.failure()?.errorText);});
 await page.goto(base,{waitUntil:"domcontentloaded",timeout:60000});
 const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true});
 await skip.waitFor({state:"visible",timeout:90000});
 await page.evaluate(async({p,packs})=>{const {game}=await import("/noname.js");game.saveConfig("characters",packs);game.saveConfig("versus_mode","two","xingBei");game.saveConfig("choose_number",3,"xingBei");game.saveConfig("phaseswap",false,"xingBei");if(p!=="gospel"){game.saveConfig("free_choose",true,"xingBei");game.saveConfig("auto_confirm",false);}},{p:profile,packs:requiredPacks});
 const choose=page.getByText("选择角色",{exact:true}).filter({visible:true});
 await skip.click();
 await choose.waitFor({state:"visible",timeout:45000});
 const packEvidence=await page.evaluate(async r=>{const {lib}=await import("/noname.js");return {enabled:lib.config.characters,available:[r.actor,r.mate,r.recipient,r.other].map(id=>({id,loaded:!!lib.character[id]}))};},roster);
 console.log("V2_GOSPEL_PACKS",JSON.stringify({requested:requiredPacks,...packEvidence}));
 assert.ok(requiredPacks.every(x=>packEvidence.enabled.includes(x))&&packEvidence.available.every(x=>x.loaded),"Native saved pack precondition "+JSON.stringify(packEvidence));
 const selectable=page.locator(".dialog .button.selectable").filter({visible:true}).first();
 await selectable.waitFor({state:"visible",timeout:15000});
 if(profile==="gospel")await selectable.click();
 else{
  const bardPresent=()=>page.evaluate(async()=>{const {_status}=await import("/noname.js");return !!_status.event?.dialog?.buttons?.some(b=>b.link==="yinYouShiRen"&&b.classList.contains("selectable"));});
  if(!await bardPresent()){
   const free=page.locator("#control").getByText("自由选角",{exact:true}).filter({visible:true});
   await free.waitFor({state:"visible",timeout:30000});await page.waitForFunction(()=>[...document.querySelectorAll(".control")].some(n=>n.textContent.trim()==="自由选角"&&!n.classList.contains("disabled")),{},{timeout:30000});
   await free.click();
  }
  await page.waitForFunction(async()=>{const {_status}=await import("/noname.js");return !!_status.event?.dialog?.buttons?.some(b=>b.link==="yinYouShiRen"&&b.classList.contains("selectable"));},{},{timeout:30000});
  await page.evaluate(async()=>{const {ui,_status}=await import("/noname.js");const b=_status.event.dialog.buttons.find(b=>b.link==="yinYouShiRen"&&b.classList.contains("selectable"));HTMLElement.prototype.click.call(b);if(ui.selected.buttons.includes(b)&&ui.confirm?.str?.includes("o")){const ok=[...ui.confirm.childNodes].find(n=>n.link==="ok");if(ok)HTMLElement.prototype.click.call(ok);}});
 }
 await page.waitForTimeout(1500);
 const state=await page.evaluate(async()=>{const {game,_status}=await import("/noname.js");return {name:_status.event?.name,initialized:game.players.every(p=>!!p.name)};});
 if(state.name==="chooseButton"&&!state.initialized){const confirm=page.locator(".control").getByText("确定",{exact:true}).filter({visible:true});if(await confirm.count()===1&&await confirm.isVisible())await confirm.click({timeout:3000});}
 try{
 for(let i=0;i<240;i++){
  const observed=await page.evaluate(async()=>{
   const {game,ui,_status}=await import("/noname.js");
   if(globalThis.__v2NativeSettlementReview?.finished)return {finished:true};
   const e=_status.event,card=globalThis.__v2OverflowCard;
   if(card&&e?.name==="chooseToDiscard"&&e.player===game.me&&e.baoPai===true&&game.me.getCards("h").includes(card)&&card.classList.contains("selectable")){
    // Use the actual original selectable card and confirm UI, not a synthetic result.
    if(!ui.selected.cards.includes(card))ui.click.card.call(card);
    if(ui.selected.cards.includes(card)&&ui.confirm?.str?.includes("o"))ui.click.ok();
    globalThis.__v2OverflowSelection={card:card.cardid,event:e.name,selected:true};return {selected:card.cardid};
   }
   const choice=globalThis.__v2BardChoice;
   // Dispatch the actual DOM click so the original document/window handlers
   // also run, including clearing the native _status.clicked latch. Never
   // reset engine flags or manufacture a result.
   const nativeClick=node=>HTMLElement.prototype.click.call(node);
   const nativeControl=link=>[...(ui.confirm?.childNodes||[])].find(n=>n.link===link);
   const diagnostic=()=>{
    const chain=[];let p=e;for(let i=0;p&&i<10;i++,p=p.parent)chain.push({name:p.name,skill:p.skill});
    return {event:e?.name,player:e?.player?.name,local:e?.player===game.me,chain,prompt:typeof e?.prompt==="string"?e.prompt.slice(0,150):null,confirm:ui.confirm?.str,clicked:!!_status.clicked,selectedTargets:ui.selected.targets.map(x=>x.playerid),selectedCards:ui.selected.cards.map(x=>x.cardid),fixture:choice?{pay:choice.pay,actions:choice.actions.map(x=>x.action),targets:choice.foes.map(x=>({id:x.playerid,selectable:x.classList.contains("selectable")})),cards:choice.pair.map(x=>({id:x.cardid,selectable:x.classList.contains("selectable")}))}:null};
   };
   if(choice&&e?.player===game.me){
    const chain=[];let p=e;
    for(let i=0;p&&i<14;i++,p=p.parent)chain.push({name:p.name,skill:p.skill});
    const prompt=typeof e.prompt==="string"?e.prompt:"";
    if(e.name==="chooseTarget"&&(chain.some(x=>x.name==="yongHengYueZhang_jiAngKuangXiangQu")||prompt.includes("对2名目标对手各造成1点法术伤害"))){
     if(!choice.targetConfirmed){
      const next=choice.foes.find(t=>t.classList.contains("selectable")&&!ui.selected.targets.includes(t));
      if(next){nativeClick(next);if(ui.selected.targets.includes(next))choice.actions.push({action:"target",id:next.playerid});}
      if(ui.selected.targets.length===2&&choice.foes.every(t=>ui.selected.targets.includes(t))&&nativeControl("ok")){
       choice.targetConfirmed=true;choice.actions.push({action:"confirm-targets",ids:ui.selected.targets.map(t=>t.playerid),chain,prompt});nativeClick(nativeControl("ok"));
      }
     }
     return {...diagnostic(),kind:"rhapsody-targets"};
    }
    if(e.name==="chooseCard"&&(chain.some(x=>x.name==="chenLunXieZouQu"||x.skill==="chenLunXieZouQu")||prompt.includes("沉沦协奏曲"))){
     if(!choice.costConfirmed){
      if(choice.pay){
       const next=choice.pair.find(c=>c.classList.contains("selectable")&&!ui.selected.cards.includes(c));
       if(next){nativeClick(next);if(ui.selected.cards.includes(next))choice.actions.push({action:"card",id:next.cardid});}
       if(ui.selected.cards.length===2&&choice.pair.every(c=>ui.selected.cards.includes(c))&&nativeControl("ok")){
        choice.costConfirmed=true;choice.actions.push({action:"pay",ids:ui.selected.cards.map(c=>c.cardid),chain,prompt});nativeClick(nativeControl("ok"));
       }
      }else if(nativeControl("cancel")){
       choice.costConfirmed=true;choice.actions.push({action:"decline",chain,prompt});nativeClick(nativeControl("cancel"));
      }
     }
     return {...diagnostic(),kind:"concerto-cost",pay:choice.pay};
    }
   }
   return diagnostic();
  });
  if(observed.finished)break;
  if(profile!=="gospel"){
   const serialized=JSON.stringify(observed);
   if(serialized!==lastObserved&&uiTrace.length<60){uiTrace.push(observed);lastObserved=serialized;console.log("V2_BARD_UI_TRACE",serialized);}
  }
  await page.waitForTimeout(300);
 }
}
 finally{report=await page.evaluate(()=>globalThis.__v2NativeSettlementReview??null);}
 assert.ok(routeHits>=1,"Fixture runtime response not served");
 assert.equal(report?.executions,1,"Exactly one native fixture execution required; duplicate source reads are not duplicate events");
 assert.equal(errors.length,0,"Native page error");
 assert.equal(report?.finished,true,"Native fixture incomplete");
 assert.equal(report.fatal,undefined,"Native fixture fatal: "+JSON.stringify(report.fatal));
 assert.equal(report.cases.length,profile==="gospel"?2:1);assert.ok(report.cases.every(x=>x.pass),"One or more native settlement probes failed");
}catch(e){failed=String(e);console.log("V2_NATIVE_SETTLEMENT_FAIL",failed);}
finally{
 await ctx.close();await browser.close();
 assert.equal(sha(readFileSync("mode/xingBei.js","utf8")),sha(runtime),"Runtime file changed");
 writeFileSync(dir+"/results.json",JSON.stringify({runtimeHash:sha(runtime),routeHits,report,errors,failed,uiTrace,rosterKey,roster,note:"Disposable fixed-roster native fixture only. Synthetic controls reproduce cross-character contamination; no original rules edited. No release."},null,2));
 console.log("V2_NATIVE_SETTLEMENT_RESULT",JSON.stringify({routeHits,report,errors,failed,lastUi:uiTrace.at(-1)||null}));
}
assert.equal(failed,null);

#!/usr/bin/env node
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");
const sites = [
 { name: "official", base: "https://rancherjie.github.io/noname_xingbei/" },
 { name: "existing-review-base", base: "http://127.0.0.1:8765/" },
];
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
mkdirSync("artifacts/v2-lifecycle", { recursive: true });
const results = [];
// Read only primitive lifecycle fields; no game events, config, storage or DOM are changed.
const snapshot = "({eventName:typeof event==='undefined'||!event?null:event.name??null,eventStep:typeof event==='undefined'||!event?null:event.step??null,playerType:typeof player,playerMissing:typeof player==='undefined'||player===null,eventPlayerMissing:typeof event==='undefined'||!event?null:event.player==null,gameMeMissing:typeof game==='undefined'||!game?null:game.me==null,playerCount:typeof game==='undefined'||!game?null:game.players?.length??null,mode:typeof lib==='undefined'?null:lib.config?.mode??null,modeConfig:typeof lib==='undefined'?null:lib.config?.mode_config?.[lib.config?.mode]?.versus_mode??null,chooseMode:typeof lib==='undefined'?null:lib.config?.mode_config?.[lib.config?.mode]?.choose_mode??null,nativeDefault:typeof lib==='undefined'?null:lib.mode?.xingBei?.config?.versus_mode?.init??null,statusMode:typeof _status==='undefined'?null:_status.mode??null,firstActMissing:typeof _status==='undefined'?null:_status.firstAct==null,connectMode:typeof _status==='undefined'?null:!!_status.connectMode,reloading:typeof _status==='undefined'?null:!!_status.reloading})";
try {
 for (const site of sites) for(const mobile of [false,true]){
  const label=site.name+"-"+(mobile?"mobile":"desktop");
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  const root=new URL(site.base);
  await ctx.route("**/*", async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname)||req.resourceType()==="media"||/\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|mp4|webm|m3u8|mid|midi)(?:$)/i.test(url.pathname)){await route.abort();return;}
   await route.continue();
  });
  await ctx.routeWebSocket(/.*/,ws=>ws.close({code:1000,reason:"isolated offline lifecycle diagnostics"}));
  const page=await ctx.newPage(), cdp=await ctx.newCDPSession(page);
  const scripts=new Map(), breakpoints=new Map(), traces=[], errors=[];
  let phase="startup",operationError=null,skipClicked=false,observed=false,traceError=null;
  page.on("dialog",d=>/GPL|开源声明|触屏|触摸/.test(d.message())?d.accept():d.dismiss());
  page.on("pageerror",e=>{const row={phase,message:String(e),stack:e.stack||null};errors.push(row);console.log("V2_LIFECYCLE_PAGEERROR",JSON.stringify({label,...row}));});
  cdp.on("Debugger.scriptParsed",ev=>{if(ev.url)scripts.set(ev.scriptId,ev.url);});
  cdp.on("Debugger.paused",async ev=>{
   try{
    const hit=(ev.hitBreakpoints||[]).map(id=>breakpoints.get(id)).filter(Boolean);
    const message=String(ev.data?.description||ev.data?.value||"");
    if(!hit.length&&!message.includes("getTopCards"))return;
    const row={label,phase,breakpoints:hit,reason:ev.reason,message:message.slice(0,400),frames:[]};
    for(const frame of ev.callFrames.slice(0,5)){
     const f={name:frame.functionName,url:scripts.get(frame.location.scriptId)||frame.url||null,line:frame.location.lineNumber+1,column:frame.location.columnNumber+1};
     try{
      const source=await cdp.send("Debugger.getScriptSource",{scriptId:frame.location.scriptId});
      const line=source.scriptSource?.split("\n")[frame.location.lineNumber];
      if(line)f.sourceLine=line.trim().slice(0,300);
     }catch{}
     try{
      const value=await cdp.send("Debugger.evaluateOnCallFrame",{callFrameId:frame.callFrameId,expression:snapshot,returnByValue:true,silent:true,throwOnSideEffect:true});
      if(value.result?.value)f.state=value.result.value;
      else {
       f.stateUnavailable=value.exceptionDetails?.text||"unavailable";
       f.fields={};
       for(const [key,expression] of Object.entries({playerType:"typeof player",eventName:"typeof event==='undefined'?null:event?.name",playerCount:"typeof game==='undefined'?null:game.players?.length",gameMeMissing:"typeof game==='undefined'?null:game.me==null",mode:"typeof lib==='undefined'?null:lib.config?.mode",statusMode:"typeof _status==='undefined'?null:_status.mode",modeConfig:"typeof lib==='undefined'?null:lib.config?.mode_config?.[lib.config?.mode]?.versus_mode"})){
        try{const one=await cdp.send("Debugger.evaluateOnCallFrame",{callFrameId:frame.callFrameId,expression,returnByValue:true,silent:true,throwOnSideEffect:true});if(Object.hasOwn(one.result||{},"value"))f.fields[key]=one.result.value;}catch{}
       }
      }
     }catch(e){f.stateUnavailable=String(e).slice(0,150);}
     row.frames.push(f);
    }
    traces.push(row);
    console.log("V2_LIFECYCLE_TRACE",JSON.stringify(row));
    if(message.includes("getTopCards"))observed=true;
   }catch(e){traceError=String(e);console.log("V2_LIFECYCLE_TRACE_ERROR",traceError);}
   finally{await cdp.send("Debugger.resume").catch(()=>{});}
  });
  try{
   await cdp.send("Debugger.enable");
   await cdp.send("Debugger.setPauseOnExceptions",{state:"uncaught"});
   // Actual function-entry lines from the existing source; the runtime line is
   // independently recorded, since the public distribution may have shifted.
   const targetUrl=new URL("noname/game/index.js",site.base).href;
   for(const [name,line] of [["gameDraw",7069],["prepareArena",7867]]){
    const b=await cdp.send("Debugger.setBreakpointByUrl",{url:targetUrl,lineNumber:line-1});
    breakpoints.set(b.breakpointId,name);
   }
   phase="navigate";
   const response=await page.goto(site.base,{waitUntil:"domcontentloaded",timeout:60000});
   if(response?.status()!==200)throw Error("unexpected status "+response?.status());
   const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true});
   await skip.waitFor({state:"visible",timeout:90000});
   phase="tutorial-skip";
   if(mobile)await skip.tap({timeout:30000});else await skip.click({timeout:30000});
   skipClicked=true;
   phase="after-tutorial-skip";
   // Let the actual page reload/startup settle without clicking an unrelated game control.
   await page.waitForTimeout(12000);
   const arena=await page.locator("#arena .player").count().catch(()=>null);
   console.log("V2_LIFECYCLE_UI",JSON.stringify({label,arenaPlayers:arena,skipClicked,observed,errors:errors.length}));
  }catch(e){operationError=String(e);console.log("V2_LIFECYCLE_OPERATION_ERROR",JSON.stringify({label,operationError}));}
  finally{
   await cdp.send("Debugger.setPauseOnExceptions",{state:"none"}).catch(()=>{});
   results.push({label,skipClicked,observed,operationError,traceError,errors,traces});
   await ctx.close();
  }
 }
} finally {await browser.close();}
writeFileSync("artifacts/v2-lifecycle/trace.json",JSON.stringify({note:"Diagnostic evidence only, not a release gate; existing review base is not a sealed 1.7.4 build.",results},null,2));
console.log("V2_LIFECYCLE_SUMMARY",JSON.stringify(results.map(r=>({label:r.label,skipClicked:r.skipClicked,observed:r.observed,errors:r.errors.length,traces:r.traces.length,operationError:r.operationError,traceError:r.traceError}))));
if(results.length!==4||results.some(r=>!r.skipClicked||r.operationError||r.traceError)||!results.some(r=>r.label.startsWith("official")&&r.observed))process.exitCode=1;

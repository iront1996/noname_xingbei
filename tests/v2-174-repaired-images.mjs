#!/usr/bin/env node
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const {chromium}=createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");
const lock=JSON.parse(readFileSync("ops/v2-174-resource-repair-lock.json","utf8"));
const base="http://127.0.0.1:8765/";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const results=[];
try{
 const ctx=await browser.newContext({serviceWorkers:"block"});
 const allowed=new Set(lock.images.map(r=>new URL(r.path.split("/").map(encodeURIComponent).join("/"),base).pathname));
 await ctx.route("**/*",async route=>{const url=new URL(route.request().url());if(url.origin!==new URL(base).origin||(!allowed.has(url.pathname)&&url.pathname!=="/game/update.js"))return route.abort();return route.continue();});
 await ctx.routeWebSocket(/.*/,ws=>ws.close({code:1000,reason:"image-only decode"}));
 const page=await ctx.newPage();
 await page.goto(base+"game/update.js",{waitUntil:"domcontentloaded"});
 for(const row of lock.images){const path=row.path;const outcome=await page.evaluate(async url=>{const r=await fetch(url);if(!r.ok)throw new Error("HTTP "+r.status);const image=await createImageBitmap(await r.blob());const dims={width:image.width,height:image.height};image.close();return dims;},base+path.split("/").map(encodeURIComponent).join("/"));assert.ok(outcome.width>0&&outcome.height>0);results.push({path,...outcome});}
 await ctx.close();
}finally{await browser.close();}
assert.equal(results.length,54);
mkdirSync("artifacts/v2-resource-repair-final",{recursive:true});
writeFileSync("artifacts/v2-resource-repair-final/image-decode.json",JSON.stringify(results,null,2)+"\n");
console.log("V2_REPAIRED_WEBP_DECODE_PASS",JSON.stringify({decoded:results.length}));

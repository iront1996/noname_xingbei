#!/usr/bin/env node
// Review-only audit of the complete configured public text inventory, plus the
// known 1.7.4 changed source inventory and both exact V2 exceptions.
// No media is downloaded, no source is written and no ref is modified.
import assert from "node:assert/strict";
import {readFileSync,existsSync,mkdirSync,writeFileSync,mkdtempSync} from "node:fs";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {expectedXingBeiInitOverlay} from "../tools/v2-xingbei-init-overlay.mjs";
const manifest=JSON.parse(readFileSync("ops/v2-official-publication.json","utf8"));
const reviewed=JSON.parse(readFileSync("ops/v2-174-approved-review-inventory.json","utf8"));
const orig="https://rancherjie.github.io/noname_xingbei/";
assert.equal(manifest.originalWebsite,orig);
assert.equal(reviewed.upstream,"f743f46788d01ff45c549f468d28e859316e5725");
const declared=new Map();
const add=(p,required)=>declared.set(p,!!required||!!declared.get(p));
for(const p of manifest.publishedTextOverlays)add(p,true);
for(const e of [...manifest.bundledExtensions,"百年战争·纷争"]){
 for(const f of ["extension.js","package.js","info.json"])add("extension/"+e+"/"+f,f==="extension.js");
}
for(const item of reviewed.source)add(item.path,true);
add("mode/xingBei.js",true);add("mode/connect.js",true);
const changedGit=["character/sanBan.js","character/shiZhouNian.js","character/teDian.js","game/update.js"];
for(const p of changedGit)assert.ok(reviewed.source.some(s=>s.path===p),"Original Git changed source missing from review: "+p);
const sha=b=>createHash("sha256").update(b).digest("hex");
for(const p of declared.keys()){
 assert.ok(!p.includes("..")&&!p.includes("\\")&&!p.startsWith("/"));
 assert.match(p,/^(?:character|game|layout|mode|noname|theme|extension)\/.+\.(?:js|mjs|ts|css|json|html)$/i);
}
const out={source:orig,upstream:reviewed.upstream,configuredEntries:declared.size,gitChangedSources:changedGit,matched:[],approvedExceptions:[],missingOptional:[],blocking:[],note:"Scope is the explicit published text inventory, all reviewed 1.7.4 source sources and two V2 exceptions; not a complete resource/playback or all-file parity claim."};
const pinned=new Map(reviewed.source.map(s=>[s.path,s.sha256]));
const paths=[...declared];
let cursor=0;
async function check([p,required]){
 try{
  const url=orig+p.split("/").map(encodeURIComponent).join("/")+"?v2_final_review="+reviewed.upstream.slice(0,12);
  const r=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)});
  if(r.status===404&&!required&&!existsSync(p)){out.missingOptional.push(p);return;}
  assert.equal(r.status,200,"Unexpected public source status");
  const bytes=Buffer.from(await r.arrayBuffer());
  assert.ok(bytes.length>0&&bytes.length<=12*1024*1024,"Invalid public text size");
  const src=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  assert.ok(!src.includes("\u0000")&&!/^\s*<(?:!doctype|html)/i.test(src),"Unexpected public source format");
  if(p.endsWith(".json"))JSON.parse(src);
  assert.ok(existsSync(p),"Public source not staged");
  const local=readFileSync(p);
  const entry={path:p,published:sha(bytes),staged:sha(local),bytes:bytes.length};
  if(pinned.get(p))assert.equal(entry.published,pinned.get(p),"Prior reviewed source hash drift");
  if(p==="mode/xingBei.js"){
   assert.equal(local.toString("utf8"),expectedXingBeiInitOverlay(bytes),"Exact V2 initialization exception mismatch");
   out.approvedExceptions.push(entry);return;
  }
  if(p==="mode/connect.js"){
   // Apply only the already-approved V2 connect overlay in a unique throwaway directory;
   // the staged game and its git index are never touched.
   const scratch=mkdtempSync(join(tmpdir(),"v2-final-connect-check-"));
   mkdirSync(join(scratch,"mode"),{recursive:true});
   writeFileSync(join(scratch,p),src.trim()+"\n");
   const patch=resolve("tools/v2-connect-overlay.patch");
   execFileSync("git",["apply","--check",patch],{cwd:scratch,stdio:"pipe"});
   execFileSync("git",["apply",patch],{cwd:scratch,stdio:"pipe"});
   assert.equal(local.toString("utf8"),readFileSync(join(scratch,p),"utf8"),"Exact V2 connect exception mismatch");
   out.approvedExceptions.push(entry);return;
  }
  assert.equal(entry.published,entry.staged,"Public source differs from staged candidate");
  out.matched.push(entry);
 }catch(e){out.blocking.push({path:p,error:String(e).slice(0,600)});}
}
await Promise.all(Array.from({length:5},async()=>{while(cursor<paths.length)await check(paths[cursor++]);}));
for(const field of ["matched","approvedExceptions","blocking"])out[field].sort((a,b)=>a.path.localeCompare(b.path));
out.missingOptional.sort();
mkdirSync("artifacts/v2-final-source-review",{recursive:true});
writeFileSync("artifacts/v2-final-source-review/public-text-parity.json",JSON.stringify(out,null,2));
console.log("V2_FINAL_PUBLIC_TEXT_RESULT",JSON.stringify({configuredEntries:out.configuredEntries,matched:out.matched.length,approvedExceptions:out.approvedExceptions,missingOptional:out.missingOptional,blocking:out.blocking,gitChangedSources:changedGit,scope:out.note}));
assert.equal(out.blocking.length,0,"Unresolved public text parity; hold candidate");
assert.equal(out.matched.length+out.approvedExceptions.length+out.missingOptional.length,paths.length);
assert.equal(out.approvedExceptions.length,2);

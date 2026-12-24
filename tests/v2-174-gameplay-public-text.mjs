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
import {isEligiblePublicPath} from "../tools/v2-gameplay-sync-policy.mjs";
const cReview=JSON.parse(readFileSync("ops/v2-174-resource-compat-review-20261225.json","utf8")).approvedCaseRepair;
const buildOnly=JSON.parse(readFileSync("ops/v2-174-gameplay-final-review-20261225.json","utf8")).developmentOnly;
const caseApprovals=new Map([[cReview.path,{oldSha:cReview.oldSha256,oldLine:cReview.oldLine,newLine:cReview.newLine}],[cReview.assetDeclaration.path,{oldSha:cReview.assetDeclaration.previousSha256,oldLine:cReview.assetDeclaration.oldLine,newLine:cReview.assetDeclaration.newLine}]]);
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
 assert.ok(isEligiblePublicPath(p),"Excluded or unsafe published text path");
 assert.ok(!p.includes("..")&&!p.includes("\\")&&!p.startsWith("/"));
 assert.match(p,/^(?:character|game|layout|mode|noname|theme|extension)\/.+\.(?:js|mjs|ts|css|json|html)$/i);
}
const extensionGitCommit="d3e8c4b8bbca6db89d4a8b57c2dfe7e7b20fb7cf";
// This candidate-specific source allowance is restricted to the exact two
// version-only metadata files approved for original-source inheritance. The
// primary published site is always checked; no generic 404 fallback exists.
const originalMetadata=new Map([
 ["extension/无名杯UI优化包/info.json","a966b067e29491076134408c5a99bd3e829e41bc"],
 ["extension/无名杯UI优化包/package.js","40088b6a2882abaa39f11e3d76e34d72adc7eceb"]
]);
const blobSha=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
async function pinnedMetadata(path){
 const relative=path.slice("extension/".length);
 const url="https://raw.githubusercontent.com/RancherJie/noname_xingbei_extension/"+extensionGitCommit+"/"+relative.split("/").map(encodeURIComponent).join("/");
 const r=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)});
 assert.equal(r.status,200,"Pinned original extension Git metadata unavailable");
 assert.ok(!/^(audio|video)\//i.test(r.headers.get("content-type")||""),"Unexpected media response");
 const bytes=Buffer.from(await r.arrayBuffer());
 assert.ok(bytes.length>0&&bytes.length<=100000,"Invalid original metadata size");
 const src=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
 assert.ok(!src.includes("\u0000")&&!/^\s*<(?:!doctype|html)/i.test(src));
 assert.equal(blobSha(bytes),originalMetadata.get(path),"Exact original Git blob mismatch");
 assert.ok(existsSync(path),"Original metadata not present in candidate");
 assert.deepEqual(readFileSync(path),bytes,"Candidate metadata differs from exact original Git blob");
 assert.match(src,/"version"\s*:\s*"2\.28"/,"Unexpected original metadata version");
 return {bytes,entry:{path,repository:"RancherJie/noname_xingbei_extension",commit:extensionGitCommit,gitBlob:blobSha(bytes),sha256:sha(bytes),version:"2.28"}};
}
const out={source:orig,upstream:reviewed.upstream,configuredEntries:declared.size,gitChangedSources:changedGit,matched:[],approvedExceptions:[],originalGitFallback:[],missingOptional:[],buildOnlyHead:[],blocking:[],note:"Scope is explicit published text inventory, all reviewed 1.7.4 source and two V2 overlays, with two exact upstream Git metadata files separately classified if the official public website returns 404. Not complete resource/playback or all-file parity."};
const pinned=new Map(reviewed.source.map(s=>[s.path,s.sha256]));
const paths=[...declared];
let cursor=0;
async function check([p,required]){
 try{
  const url=orig+p.split("/").map(encodeURIComponent).join("/")+"?v2_final_review="+reviewed.upstream.slice(0,12);
  if(p===buildOnly.path){
   const local=readFileSync(p);assert.equal(blobSha(local),buildOnly.candidateBlob);assert.match(local.toString("utf8"),/^#!\/usr\/bin\/env -S deno run/);
   assert.ok(!readFileSync("game/source.js","utf8").includes(p),"Build tool entered runtime source inventory");
   const response=await fetch(url,{method:"HEAD",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)});assert.equal(response.status,200);
   out.buildOnlyHead.push({path:p,status:response.status,mime:response.headers.get("content-type"),contentLength:response.headers.get("content-length"),candidateGitBlob:buildOnly.candidateBlob,originalGitBlob:buildOnly.originalGitBlob,bodyDownloaded:false,reason:buildOnly.reason});return;
  }
  const r=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)});
  assert.ok(!/^(audio|video)\//i.test(r.headers.get("content-type")||""),"Unexpected media response");
  if(originalMetadata.has(p)){
   const official=await pinnedMetadata(p);
   if(r.status===404){out.originalGitFallback.push({...official.entry,publicStatus:404,provenance:"pinned upstream Git; not public-site parity"});return;}
   assert.equal(r.status,200,"Unexpected public status for original metadata");
   const bytes=Buffer.from(await r.arrayBuffer());
   assert.deepEqual(bytes,official.bytes,"Public and pinned original extension metadata differ");
   out.matched.push({...official.entry,published:sha(bytes),staged:sha(bytes),bytes:bytes.length});return;
  }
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
  if(caseApprovals.has(p)){
   const a=caseApprovals.get(p);assert.equal(entry.published,a.oldSha,"Exact approved case source changed");assert.equal(src.split(a.oldLine).length,2);
   assert.deepEqual(local,Buffer.from(src.replace(a.oldLine,a.newLine),"utf8"),"Case-only compatibility drift");
   out.approvedExceptions.push({...entry,caseOnly:true});return;
  }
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
for(const field of ["matched","approvedExceptions","originalGitFallback","blocking"])out[field].sort((a,b)=>a.path.localeCompare(b.path));
out.missingOptional.sort();
mkdirSync("artifacts/v2-gameplay-public-text",{recursive:true});
writeFileSync("artifacts/v2-gameplay-public-text/public-text-parity.json",JSON.stringify(out,null,2));
console.log("V2_GAMEPLAY_PUBLIC_TEXT_RESULT",JSON.stringify({configuredEntries:out.configuredEntries,matched:out.matched.length,approvedExceptions:out.approvedExceptions,originalGitFallback:out.originalGitFallback,missingOptional:out.missingOptional,buildOnlyHead:out.buildOnlyHead,blocking:out.blocking,gitChangedSources:changedGit,scope:out.note}));
assert.equal(out.blocking.length,0,"Unresolved public text parity; hold candidate");
assert.equal(out.matched.length+out.approvedExceptions.length+out.originalGitFallback.length+out.missingOptional.length+out.buildOnlyHead.length,paths.length);
assert.equal(out.approvedExceptions.length,4);assert.equal(out.buildOnlyHead.length,1);

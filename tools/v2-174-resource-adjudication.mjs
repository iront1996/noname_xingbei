#!/usr/bin/env node
// Read-only V2 exception adjudication. No audio HTTP requests, playback or file materialization.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:64*1024*1024}).trim();
const json=p=>JSON.parse(readFileSync(p,"utf8"));
const resourcePath="ops/v2-174-resource-exception-ledger.json",audioPath="ops/v2-174-audio-rights-ledger.json";
const n=json(resourcePath),a=json(audioPath),old=json("ops/v2-174-resource-repair-lock.json"),pre=json("ops/v2-174-release-candidate-lock.json");
const report={head:git("rev-parse","HEAD"),tree:git("rev-parse","HEAD^{tree}"),pins:n.pins,verified:[],failed:[],holds:n.holds.map(x=>x.path),rights:a.counts,docs:[],releaseAuthorized:false};
const sha=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const enc=p=>p.split("/").map(encodeURIComponent).join("/");
const request=async(url,method="GET")=>fetch(url,{method,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000),headers:{"User-Agent":"v2-resource-rights-readonly-verification"}});
const official="https://rancherjie.github.io/noname_xingbei/";
const gh=async(repo,path)=>{const r=await request("https://api.github.com/repos/"+repo+"/"+path);assert.equal(r.status,200);return r.json();};
const upstream="RancherJie/noname_xingbei",exrepo="RancherJie/noname_xingbei_extension";
const seteq=(x,y)=>assert.deepEqual([...new Set(x)].sort(),[...new Set(y)].sort());
const has=(ref,p)=>{try{git("cat-file","-e",ref+":"+p);return true;}catch{return false;}};
const all=[...n.exceptions,...n.holds],missingAudio=a.items.filter(x=>x.presence==="MISSING"),already=a.items.filter(x=>x.presence==="EXISTING_LOCKED_CANDIDATE");
try {
 assert.equal(git("rev-parse","HEAD^"),n.pins.candidate);
 assert.equal(git("rev-parse","HEAD^^{tree}"),n.pins.candidateTree);
 const changed=git("diff","--name-only",n.pins.candidate,"HEAD").split("\n");
 seteq(changed,[resourcePath,audioPath,"tools/v2-174-resource-adjudication.mjs",".github/workflows/v2-174-resource-rights-adjudication.yml"]);
 for(const ref of ["refs/remotes/origin/feature/image-preload-cache","refs/remotes/origin/backup/v2-before-update-20261224-caa9360ad9b5"]){assert.equal(git("rev-parse",ref),n.pins.productionAndBackup);assert.equal(git("rev-parse",ref+"^{tree}"),n.pins.productionAndBackupTree);}
 for(const x of n.sourceFiles)assert.equal(git("rev-parse","HEAD:"+x.path),x.blob);
 assert.equal(git("rev-parse","HEAD:ops/v2-174-resource-repair-lock.json"),n.pins.priorRepairLockBlob);
 assert.equal(n.exceptions.length,43);assert.equal(n.holds.length,9);assert.equal(new Set(all.map(x=>x.path)).size,52);
 assert.equal(missingAudio.length,1124);assert.equal(already.length,151);assert.equal(new Set(a.items.map(x=>x.path)).size,1275);
 seteq(all.map(x=>x.path),[...old.alternatives,...old.desktop,...old.unavailable].map(x=>x.path));
 seteq(missingAudio.map(x=>x.path),old.media.map(x=>x.path));seteq(already.map(x=>x.path),pre.files.filter(x=>/\.(mp3|ogg|wav|m4a|aac|flac)$/i.test(x.path)).map(x=>x.path));
 for(const x of missingAudio)assert.equal(has("HEAD",x.path),false);
 for(const x of already)assert.equal(git("rev-parse","HEAD:"+x.path),x.gitBlob);
 assert.ok(a.items.every(x=>x.status.startsWith("HOLD_")&&!x.releaseAuthorized));
 assert.equal(n.policy.productionReleaseAuthorized,false);assert.equal(a.releaseAuthorized,false);
 const strict=json("artifacts/v2-release-final/committed-inventory.json");
 assert.equal(strict.head,report.head);assert.equal(strict.originalGit.unresolved.length,0);assert.equal(strict.locked,278);
 assert.equal(strict.declared.unresolved.length,0);assert.equal(strict.declared.extensionPackages.length,12);
 assert.equal(strict.declared.missing.length,1176);assert.equal(strict.errors.length,1176);
 seteq(strict.declared.missing.map(x=>x.path),[...all,...missingAudio].map(x=>x.path));
 const orig=await gh(upstream,"commits/master"),ext=await gh(exrepo,"commits/master");
 assert.equal(orig.sha,n.pins.mainUpstream);assert.equal(ext.sha,n.pins.extensionUpstream);
 const tree=await gh(upstream,"git/trees/"+orig.commit.tree.sha+"?recursive=1");assert.equal(tree.truncated,false);
 const origTree=new Map(tree.tree.filter(x=>x.type==="blob").map(x=>[x.path,x.sha]));
 const extTreeReply=await gh(exrepo,"git/trees/"+ext.commit.tree.sha+"?recursive=1");assert.equal(extTreeReply.truncated,false);
 const extTree=new Map(extTreeReply.tree.filter(x=>x.type==="blob").map(x=>[x.path,x.sha]));
 report.originalMetadata={mainTree:orig.commit.tree.sha,extensionTree:ext.commit.tree.sha};
 for(const x of missingAudio){assert.ok(!origTree.has(x.path),"Missing audio has original Git blob "+x.path);assert.ok(!extTree.has(x.path.replace(/^extension\//,"")),"Missing audio has extension Git blob "+x.path);}
 // Original documentation ONLY (text). No media URL is requested.
 const docs=[...Object.values(a.documents).map(x=>({...x,repo:exrepo})),...a.licenses];
 for(const d of docs){
  const pin=d.repo===upstream?n.pins.mainUpstream:n.pins.extensionUpstream;
  const dt=d.repo===upstream?origTree:extTree;
  assert.equal(dt.get(d.path),d.blob);
  assert.match(d.path,/(?:^|\/)(?:README\.md|LICENSE)$/);
  const r=await request("https://raw.githubusercontent.com/"+d.repo+"/"+pin+"/"+enc(d.path));assert.equal(r.status,200);
  const b=Buffer.from(await r.arrayBuffer());assert.equal(blob(b),d.blob);
  report.docs.push({path:d.path,repo:d.repo,blob:d.blob});
  if(d.path.endsWith("/README.md")){
   const scope=d.path.slice(0,-"/README.md".length),lines=b.toString("utf8").split(/\r?\n/);
   for(const x of a.items.filter(x=>x.document===scope&&x.line&&x.status==="HOLD_EXPLICIT_ROLE_LOCAL_ONLY")){
    assert.ok(/未授权|未授權|本地|本机|licensed=false|无授权|不授权|非授权/i.test(lines[x.line-1]||""),x.path+": role restriction evidence drift");
   }
  }
 }
 const baselineText=git("show",n.pins.productionAndBackup+":game/source.js")+"\n"+git("show",n.pins.productionAndBackup+":game/asset.js");
 const init=readFileSync("noname/init/index.js","utf8"),config=readFileSync("game/config.js","utf8"),library=readFileSync("noname/library/index.js","utf8"),skill=readFileSync("character/shenZiChuangLin.js","utf8");
 assert.match(init,/typeof window\.require\s*={2,3}\s*["']function["'][\s\S]{0,180}import\(["']\.\/node\.js["']\)/);
 assert.ok(config.includes("theme:['woodden','music','simple']"));assert.ok(init.includes('config.get("theme")'));assert.ok(init.includes('config.get("card_style")'));assert.ok(library.includes("theme/simple/card.webp"));assert.ok(library.includes("theme/style/card/image/new.webp"));assert.ok(skill.includes("image/card/zhuanShu/juejie.webp"));
 report.webScope="Original Node import is gated by window.require; prior lifecycle/functional evidence is pinned to the identical runtime tree. This check does not assert desktop support or newly replay every browser flow.";
 let pos=0;
 await Promise.all(Array.from({length:4},async()=>{while(pos<all.length){
  const x=all[pos++];try{
   assert.ok(!/\.(?:mp3|wav|ogg|aac|m4a|flac)$/i.test(x.path));
   assert.ok(!has("HEAD",x.path));assert.ok(!has(n.pins.productionAndBackup,x.path));assert.ok(!origTree.has(x.path));
   assert.ok(baselineText.includes('"'+x.path+'"')||baselineText.includes("'"+x.path+"'"),"Not in original V2 baseline declarations");
   const r=await request(official+enc(x.path),"HEAD");assert.equal(r.status,404,"Original path is no longer absent");
   if(x.decision==="HOLD"){report.verified.push({path:x.path,result:"HOLD_CONFIRMED_ABSENT",status:r.status});continue;}
   if(x.replacement){
    assert.match(x.replacement.path,/\.(?:webp|png|jpg)$/i);
    const b=readFileSync(x.replacement.path);
    if(x.replacement.sha256)assert.equal(sha(b),x.replacement.sha256);
    if(x.replacement.gitBlob){assert.equal(blob(b),x.replacement.gitBlob);assert.equal(origTree.get(x.replacement.path),x.replacement.gitBlob);}
    const res=await request(official+enc(x.replacement.path));assert.equal(res.status,200);assert.match(res.headers.get("content-type")||"",/^image\//i);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),b);
    report.verified.push({path:x.path,result:"CONDITIONAL_IMAGE_EXCEPTION_VERIFIED",replacement:x.replacement.path,sha256:sha(b),status:r.status});
   }else{
    assert.match(x.path,/^node_modules\/(?:options|ultron|ws)\//);
    report.verified.push({path:x.path,result:"CONDITIONAL_WEB_ONLY_EXCEPTION_VERIFIED",status:r.status});
   }
  }catch(e){report.failed.push({path:x.path,error:String(e).slice(0,300)});}
 }}));
 assert.equal(report.verified.length,52);assert.equal(report.failed.length,0);
} catch(e){report.failed.push({error:String(e).slice(0,500)});}
mkdirSync("artifacts/v2-resource-adjudication",{recursive:true});
writeFileSync("artifacts/v2-resource-adjudication/result.json",JSON.stringify(report,null,2)+"\n");
console.log("V2_ADJUDICATION_RESULT",JSON.stringify({head:report.head,tree:report.tree,verified:report.verified.reduce((m,r)=>(m[r.result]=(m[r.result]||0)+1,m),{}),failed:report.failed,reviewedDocs:report.docs.length,rights:report.rights,releaseAuthorized:false}));
assert.equal(report.failed.length,0,"Evidence incomplete; exceptions not activated");
assert.equal(report.verified.length,52);

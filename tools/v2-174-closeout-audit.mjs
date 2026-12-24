#!/usr/bin/env node
// Scoped, read-only acceptance. Requests only original source metadata and exact non-audio image bytes.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:64*1024*1024,stdio:["ignore","pipe","pipe"]}).trim();
const json=p=>JSON.parse(readFileSync(p,"utf8"));
const l=json("ops/v2-174-resource-rights-closeout.json"),n=json("ops/v2-174-resource-exception-ledger.json"),a=json("ops/v2-174-audio-rights-ledger.json");
const mode=process.argv[2],batch=Number(process.argv[3]||0);
const id=mode+((mode==="batch"||mode==="history")?"-"+batch:"");
const report={id,head:git("rev-parse","HEAD"),tree:git("rev-parse","HEAD^{tree}"),rows:[],errors:[],releaseAuthorized:false};
const hash=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const tree=ref=>new Map(execFileSync("git",["ls-tree","-r","-z",ref],{encoding:"utf8",maxBuffer:64*1024*1024}).split("\0").filter(Boolean).map(s=>{const m=/^([0-7]{6}) (blob|commit) ([0-9a-f]{40})\t(.+)$/.exec(s);assert.ok(m);return [m[4],m[3]];}));
const local=tree("HEAD"),base=tree(l.pins.productionAndBackup);
const eq=(x,y)=>assert.deepEqual([...new Set(x)].sort(),[...new Set(y)].sort());
const enc=p=>p.split("/").map(encodeURIComponent).join("/");
const site="https://rancherjie.github.io/noname_xingbei/";
const main="RancherJie/noname_xingbei",ext="RancherJie/noname_xingbei_extension";
async function req(url,method="GET",ms=8000){return fetch(url,{method,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(ms),headers:{"User-Agent":"v2-scope-resource-audit","Accept":url.includes("api.github.com")?"application/vnd.github+json":"*/*"}});}
async function api(repo,path){const r=await req("https://api.github.com/repos/"+repo+"/"+path);assert.equal(r.status,200,"Original Git metadata unavailable: "+path);return r.json();}
async function guarded(){
 assert.equal(git("rev-parse","HEAD^"),l.revision.immediateParent);
 assert.equal(git("rev-parse",l.previousCandidate+"^{tree}"),l.previousTree);
 git("merge-base","--is-ancestor",l.previousCandidate,"HEAD");
 for(const ref of ["refs/remotes/origin/feature/image-preload-cache","refs/remotes/origin/backup/v2-before-update-20261224-caa9360ad9b5"]){assert.equal(git("rev-parse",ref),l.pins.productionAndBackup);assert.equal(git("rev-parse",ref+"^{tree}"),l.pins.productionAndBackupTree);}
 assert.equal(local.get("ops/v2-174-resource-exception-ledger.json"),l.predecessorResourceLedgerBlob);
 assert.equal(local.get("ops/v2-174-audio-rights-ledger.json"),l.predecessorAudioLedgerBlob);
 const previous=tree(l.previousCandidate),removed=l.audio.removedExplicitLocalOnly;
 assert.equal(removed.length,17);
 const additions=["ops/v2-174-resource-rights-closeout.json","tools/v2-174-closeout-audit.mjs",".github/workflows/v2-174-resource-rights-closeout.yml"];
 const diff=git("-c","core.quotepath=false","diff","--name-status",l.previousCandidate,"HEAD").split("\n");
 eq(diff,[...additions.map(p=>"A\t"+p),...removed.map(x=>"D\t"+x.path)].map(s=>s));
 for(const x of removed){assert.equal(previous.get(x.path),x.priorGitBlob);assert.equal(local.has(x.path),false);assert.match(x.path,/\.mp3$/i);}
 for(const [p,v] of previous){if(!removed.some(x=>x.path===p))assert.equal(local.get(p),v,"Unexpected changed tracked byte "+p);}
 for(const p of local.keys())if(!previous.has(p))assert.ok(additions.includes(p),"Unexpected added file "+p);
 assert.equal(n.exceptions.length,43);assert.equal(n.holds.length,9);eq(l.exceptions.batches.flat(),n.exceptions.map(x=>x.path));eq(l.nonAudioHolds.batches.flat(),n.holds.map(x=>x.path));
 const missing=a.items.filter(x=>x.presence==="MISSING"),present=a.items.filter(x=>x.presence==="EXISTING_LOCKED_CANDIDATE");assert.equal(missing.length,1124);assert.equal(present.length,151);
 const excluded=new Set(removed.map(x=>x.path));for(const x of missing)assert.ok(!local.has(x.path));for(const x of present)assert.equal(local.get(x.path),excluded.has(x.path)?undefined:x.gitBlob);
 assert.equal(l.audio.confirmedRedistribution,0);
 assert.equal(git("status","--porcelain","--untracked-files=no"),"");
}
async function oneException(x){
 const row={path:x.path,decision:"HOLD"};try{
  assert.ok(!local.has(x.path));assert.ok(!base.has(x.path));assert.ok(x.priorDeclared);assert.ok(!/\.(mp3|wav|ogg|aac|m4a|flac)$/i.test(x.path));
  const r=await req(site+enc(x.path),"HEAD",5500);row.status=r.status;assert.equal(r.status,404);
  if(x.replacement){
   assert.match(x.replacement.path,/\.(jpg|png|webp)$/i);const b=readFileSync(x.replacement.path);
   if(x.replacement.sha256)assert.equal(hash(b),x.replacement.sha256);
   if(x.replacement.gitBlob)assert.equal(blob(b),x.replacement.gitBlob);
   const res=await req(site+enc(x.replacement.path),"GET",8000);assert.equal(res.status,200);assert.match(res.headers.get("content-type")||"",/^image\//i);
   assert.deepEqual(Buffer.from(await res.arrayBuffer()),b);row.replacement=x.replacement.path;row.sha256=hash(b);row.decision="CONDITIONAL_IMAGE_VERIFIED";
  }else{assert.match(x.path,/^node_modules\/(?:options|ultron|ws)\//);const init=readFileSync("noname/init/index.js","utf8");assert.match(init,/typeof window\.require\s*={2,3}\s*["']function["'][\s\S]{0,180}import\(["']\.\/node\.js["']\)/);row.decision="CONDITIONAL_WEB_ONLY_VERIFIED";}
 }catch(e){row.error=String(e).slice(0,300);report.errors.push({path:x.path,error:row.error});}report.rows.push(row);console.log("V2_CLOSEOUT_PATH",JSON.stringify(row));
}
async function oneHistory(x){
 const row={path:x.path,decision:"HOLD",history:[]};
 try{const r=await req(site+enc(x.path),"HEAD",5500);row.currentPublicStatus=r.status;}catch(e){row.publicError=String(e);}
 try{const h=await api(main,"commits?sha="+l.pins.mainUpstream+"&path="+encodeURIComponent(x.path)+"&per_page=5");assert.ok(Array.isArray(h));row.history=h.map(v=>({sha:v.sha,date:v.commit?.author?.date||null}));}catch(e){row.historyError=String(e);}
 if(x.path==="image/card/zhuanShu/juejie.webp"){
  try{const p="image/card/zhuanShu/jueJie.webp";assert.ok(local.has(p));const b=readFileSync(p),r=await req(site+enc(p),"GET",8000);assert.equal(r.status,200);assert.match(r.headers.get("content-type")||"",/^image\//i);assert.deepEqual(Buffer.from(await r.arrayBuffer()),b);row.possibleAlias={path:p,candidateBlob:local.get(p),sha256:hash(b),matchesOfficialPublishedBytes:true,implementationAuthorized:false};}catch(e){row.aliasError=String(e);}
 }
 report.rows.push(row);console.log("V2_CLOSEOUT_HISTORY",JSON.stringify(row));
}
async function source(){
 const [m,e]=await Promise.all([api(main,"commits/master"),api(ext,"commits/master")]);assert.equal(m.sha,l.pins.mainUpstream);assert.equal(e.sha,l.pins.extensionUpstream);
 const [mt,et]=await Promise.all([api(main,"git/trees/"+m.commit.tree.sha+"?recursive=1"),api(ext,"git/trees/"+e.commit.tree.sha+"?recursive=1")]);assert.equal(mt.truncated,false);assert.equal(et.truncated,false);
 const om=new Map(mt.tree.filter(x=>x.type==="blob").map(x=>[x.path,x.sha])),oe=new Map(et.tree.filter(x=>x.type==="blob").map(x=>[x.path,x.sha]));
 for(const x of [...n.exceptions,...n.holds])assert.ok(!om.has(x.path),"Upstream path present "+x.path);
 const dup=n.exceptions.find(x=>x.path.endsWith(".jpg.jpg"));assert.equal(om.get(dup.replacement.path),dup.replacement.gitBlob);
 for(const x of a.items.filter(x=>x.presence==="MISSING")){assert.ok(!om.has(x.path));assert.ok(!oe.has(x.path.replace(/^extension\//,"")));}
 for(const d of l.audio.reviewedDocs){assert.equal(d.match,true);assert.equal((d.repo===main?om:oe).get(d.path),d.expected);report.rows.push({document:d.path,repo:d.repo,blob:d.expected,confirmedSourceText:true});}
 report.rightsNameMetadata=[...om.keys(),...oe.keys()].filter(p=>/(?:^|\/)(?:licen[cs]e|copying|notice|copyright|credits|授权|授權|版权|版權)(?:[./_-]|$)/i.test(p));
 report.originalMainTree=m.commit.tree.sha;report.originalExtensionTree=e.commit.tree.sha;
 report.caseCorrectUpstreamGitPng=om.get("image/card/zhuanShu/jueJie.png")||null;
 report.caseCorrectUpstreamGitWebp=om.get("image/card/zhuanShu/jueJie.webp")||null;
}
try{
 if(mode==="guard"){await guarded();report.rows.push({removed:17,stillExistingUncleared:134,missingAudio:1141,noRuleCodeChange:true,protectedRefsVerified:true});}
 else if(mode==="batch"){const list=l.exceptions.batches[batch];assert.ok(list);await Promise.all(list.map(p=>oneException(n.exceptions.find(x=>x.path===p))));assert.equal(report.rows.length,list.length);}
 else if(mode==="history"){const list=l.nonAudioHolds.batches[batch];assert.ok(list);await Promise.all(list.map(p=>oneHistory(n.holds.find(x=>x.path===p))));assert.equal(report.rows.length,list.length);}
 else if(mode==="source")await source();
 else throw Error("Unknown mode");
}catch(e){report.errors.push({error:String(e).slice(0,500)});}
mkdirSync("artifacts/v2-closeout",{recursive:true});
writeFileSync("artifacts/v2-closeout/"+id+".json",JSON.stringify(report,null,2)+"\n");
console.log("V2_CLOSEOUT_RESULT",JSON.stringify({id,head:report.head,rows:report.rows,errors:report.errors,rightsNameMetadata:report.rightsNameMetadata,caseCorrectUpstreamGitPng:report.caseCorrectUpstreamGitPng,caseCorrectUpstreamGitWebp:report.caseCorrectUpstreamGitWebp,releaseAuthorized:false}));
assert.equal(report.errors.length,0,"Incomplete evidence; HOLD");

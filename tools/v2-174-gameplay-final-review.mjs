#!/usr/bin/env node
// Exact candidate QA, no source writes, no audio body requests.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {gitTree,upstreamTree,isExcludedMedia,isEligiblePublicPath,assertNoMediaDelta} from "./v2-gameplay-sync-policy.mjs";
import {parseExtensionPackage} from "./v2-174-resource-declarations.mjs";
const j=p=>JSON.parse(readFileSync(p,"utf8"));
const r=j("ops/v2-174-gameplay-final-review-20261225.json"),policy=j("ops/v2-gameplay-sync-policy.json"),scope=j("ops/v2-174-gameplay-only-scope-20261225.json"),prior=j("ops/v2-174-resource-exception-ledger.json"),compat=j("ops/v2-174-resource-compat-review-20261225.json"),lock=j("ops/v2-174-release-candidate-lock.json"),repair=j("ops/v2-174-resource-repair-lock.json"),pub=j("ops/v2-official-publication.json");
const head=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),tree=execFileSync("git",["rev-parse","HEAD^{tree}"],{encoding:"utf8"}).trim();
const git=(...a)=>execFileSync("git",a,{encoding:"utf8",maxBuffer:64*1024*1024}).trim(),hash=b=>createHash("sha256").update(b).digest("hex"),blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const mode=process.argv[2],batch=Number(process.argv[3]||0),id=mode+(mode==="images"?"-"+batch:"");
const report={mode,id,head,tree,rows:[],errors:[],releaseAuthorized:false};
const local=gitTree("HEAD"),base=gitTree(r.baseline),previous=gitTree(r.parent),sha=(t,p)=>t.get(p)?.sha;
function localCase(){
 const p=compat.approvedCaseRepair;for(const a of [{...p,previousSha:p.oldSha256,previousBlob:p.oldBlob},{...p.assetDeclaration,previousSha:p.assetDeclaration.previousSha256}]){
  const original=execFileSync("git",["show",compat.parent+":"+a.path],{maxBuffer:2*1024*1024});assert.equal(hash(original),a.previousSha);assert.equal(blob(original),a.previousBlob);
  const text=original.toString("utf8");assert.equal(text.split(a.oldLine).length,2);assert.deepEqual(readFileSync(a.path),Buffer.from(text.replace(a.oldLine,a.newLine)));
 }
}
function parseList(file,name){
 const content=readFileSync(file,"utf8"),m=new RegExp("window\\."+name+"\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*;").exec(content);
 assert.ok(m,"Cannot parse "+file);return m[1].split("\n").filter(l=>!/^\s*\/\//.test(l)).join("\n").match(/["'][^"'\n]+["']/g).map(v=>v.slice(1,-1));
}
function treeChecks(){
 assert.equal(head,process.env.GITHUB_SHA);assert.equal(process.env.GITHUB_REF_NAME,r.branch);assert.equal(git("rev-parse","HEAD^"),r.immediateParent);assert.equal(git("rev-parse",r.immediateParent+"^{tree}"),r.immediateParentTree);assert.equal(git("rev-parse",r.immediateParent+"^"),r.secondAttempt.commit);assert.equal(git("rev-parse",r.secondAttempt.commit+"^"),r.firstAttempt.commit);assert.equal(git("rev-parse",r.firstAttempt.commit+"^"),r.parent);assert.equal(git("rev-parse",r.parent+"^{tree}"),r.parentTree);
 const immediate=gitTree(r.immediateParent);assert.deepEqual([...new Set([...immediate.keys(),...local.keys()])].filter(k=>JSON.stringify(immediate.get(k))!==JSON.stringify(local.get(k))).sort(),r.immediateChanges);assert.equal(git("rev-parse",r.baseline+"^{tree}"),r.baselineTree);
 for(const ref of ["refs/remotes/origin/feature/image-preload-cache","refs/remotes/origin/backup/v2-before-update-20261224-caa9360ad9b5"]){assert.equal(git("rev-parse",ref),r.baseline);assert.equal(git("rev-parse",ref+"^{tree}"),r.baselineTree);}
 assert.equal(sha(local,"ops/v2-174-gameplay-only-scope-20261225.json"),r.priorGameplayScopeBlob);assert.equal(sha(local,"ops/v2-174-resource-exception-ledger.json"),r.priorLedgerBlob);
 const changes=[...new Set([...local.keys(),...previous.keys()])].filter(p=>JSON.stringify(local.get(p))!==JSON.stringify(previous.get(p))).sort();
 assert.deepEqual(changes,r.changedFiles);
 assertNoMediaDelta(base,local);assertNoMediaDelta(previous,local);
 const audioLedger=j(scope.previousAudioLedger.path);assert.equal(audioLedger.items.length,1275);assert.ok(audioLedger.items.every(x=>!local.has(x.path)));
 report.mediaBaseline=[...base.keys()].filter(isExcludedMedia).length;report.mediaCandidate=[...local.keys()].filter(isExcludedMedia).length;
 report.changedFiles=changes;localCase();
 const p=compat.approvedCaseRepair;for(const x of lock.files){if(isExcludedMedia(x.path)){continue;}if(x.path===p.path||x.path===p.assetDeclaration.path)continue;const approved=r.ownedLockedChanges.find(a=>a.path===x.path);if(approved){assert.equal(x.gitBlob,approved.previousBlob);assert.equal(sha(previous,x.path),approved.previousBlob);assert.equal(sha(local,x.path),approved.approvedNewBlob);continue;}assert.equal(sha(local,x.path),x.gitBlob,"Original reviewed blob drift "+x.path);assert.equal(hash(readFileSync(x.path)),x.sha256,"Reviewed bytes drift "+x.path);}
 for(const x of repair.images){assert.equal(sha(local,x.path),x.gitBlob);assert.equal(hash(readFileSync(x.path)),x.sha256);}
 const allowed=new Set([...prior.exceptions.map(x=>x.path),...r.nine.map(x=>x.path)]);const missing=new Map(),declarations=[];
 const check=(path,origin)=>{assert.ok(path&&!path.startsWith("/")&&!path.includes("..")&&!path.includes("\\"),"Unsafe declared path");if(!local.has(path)){if(!missing.has(path))missing.set(path,[]);missing.get(path).push(origin);}};
 for(const path of parseList("game/source.js","noname_source_list"))check(path,"game/source.js");
 for(const path of parseList("game/asset.js","noname_asset_list").filter(p=>!/^v[0-9.]+$/.test(p)))check(path,"game/asset.js");
 assert.equal(pub.bundledExtensions.length,12);
 for(const n of pub.bundledExtensions){const p="extension/"+n+"/package.js";assert.ok(local.has(p)&&local.has("extension/"+n+"/extension.js"));const pkg=parseExtensionPackage(readFileSync(p,"utf8"),p);declarations.push({name:n,count:pkg.files.length});for(const x of pkg.files)check("extension/"+n+"/"+x,n);}
 const prefix="extension/百年战争·纷争/",expected=pub.requiredPublishedExtensionFiles.filter(x=>!isExcludedMedia(x)).sort();assert.deepEqual([...local.keys()].filter(x=>x.startsWith(prefix)&&!isExcludedMedia(x)).sort(),expected);
 for(const [path,origins] of missing){if(!isExcludedMedia(path))assert.ok(allowed.has(path),"Unexpected non-audio omission: "+path);report.rows.push({path,origins,classification:isExcludedMedia(path)?"EXCLUDED_MEDIA":r.nine.some(x=>x.path===path)?"PENDING_FUNCTIONAL_ADJUDICATION":"PREVIOUS_EXACT_EXCEPTION"});}
 for(const x of r.nine){assert.ok(!base.has(x.path)&&!local.has(x.path),"Unexpected presence: "+x.path);}
 report.declarations=declarations;report.missingAudio=report.rows.filter(x=>x.classification==="EXCLUDED_MEDIA").length;report.missingNonAudio=report.rows.filter(x=>x.classification!=="EXCLUDED_MEDIA").length;
 assert.equal(report.missingNonAudio,51);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
}
async function metadata(){
 const m=await upstreamTree(r.sourcePin.main,r.sourcePin.mainPin),e=await upstreamTree(r.sourcePin.extension,r.sourcePin.extensionPin);
 const owned=new Set(["mode/connect.js","mode/xingBei.js","game/preload-images.mjs","game/preload-manifest.json","game/v2-preload-gate.mjs","xingbei-image-sw.js","tools/sync-image-manifest.mjs"]);
 const isOwned=p=>owned.has(p)||[".github/","tests/","tools/v2-","ops/v2-"].some(x=>p.startsWith(x));
 const isPublished=p=>pub.publishedTextOverlays.includes(p);
 const isExtra=p=>isPublished(p)||pub.bundledExtensions.some(n=>p.startsWith("extension/"+n+"/"))||/^(?:image|theme)\/.+\.(?:webp|avif)$/i.test(p);
 let exact=0,scopeExceptions=0;
 for(const [path,x] of m){if(isExcludedMedia(path))continue;assert.equal(x.type,"blob");assert.equal(x.mode,"100644");if(sha(local,path)===x.sha){exact++;continue;}assert.ok((isOwned(path)||isPublished(path))&&local.has(path),"Original non-audio Git blob drift "+path);scopeExceptions++;}
 for(const path of local.keys()){if(isExcludedMedia(path))continue;assert.ok(m.has(path)||isOwned(path)||isExtra(path),"Unapproved non-audio candidate-only path "+path);}
 for(const path of pub.publishedTextOverlays)assert.ok(local.has(path)&&(!m.has(path)===pub.publishedOnlyFiles.includes(path)));
 for(const x of r.nine){assert.ok(!m.has(x.path));if(x.canonical){assert.equal(sha(m,x.canonical),x.canonicalBlob);assert.equal(sha(local,x.canonical),x.canonicalBlob);}report.rows.push({path:x.path,pinnedGitAbsent:true,baselineAbsent:!base.has(x.path),candidateAbsent:!local.has(x.path)});}
 assert.equal(sha(m,r.developmentOnly.path),r.developmentOnly.originalGitBlob);assert.equal(sha(local,r.developmentOnly.path),r.developmentOnly.candidateBlob);report.developmentOnly={...r.developmentOnly,pinnedOriginalGitBlobVerified:true};
 report.originalGitExact=exact;report.originalGitScopedExceptions=scopeExceptions;report.extensionTreeEntries=e.size;
}
function safeUrl(p){assert.ok(isEligiblePublicPath(p),"Scope denied: "+p);return policy.publicOrigin+p.split("/").map(encodeURIComponent).join("/")+"?v2_review="+head.slice(0,12);}
async function probe(p,method="HEAD"){
 const resp=await fetch(safeUrl(p),{method,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(18000)});
 assert.ok(!/^(audio|video)\//i.test(resp.headers.get("content-type")||""),"Excluded media response");return resp;
}
async function nineSite(){
 for(const x of r.nine){
  assert.ok(!base.has(x.path)&&!local.has(x.path));const a=await probe(x.path);assert.equal(a.status,404,"Unexpected original site path status "+x.path);
  const row={path:x.path,baselineAbsent:true,candidateAbsent:true,originalPublicStatus:a.status,category:x.category};
  if(x.canonical){
   const b=await probe(x.canonical);assert.equal(b.status,200);assert.match(b.headers.get("content-type")||"",/^image\//i);assert.equal(sha(local,x.canonical),x.canonicalBlob);
   const grep=spawnSync("git",["grep","-I","-l","-F","-e",x.path,"HEAD","--",":(glob)**/*.js",":(glob)**/*.mjs",":(glob)**/*.css",":(glob)**/*.html"],{encoding:"utf8",maxBuffer:8*1024*1024});assert.ok([0,1].includes(grep.status));
   const runtime=grep.stdout.split("\n").filter(Boolean).map(p=>p.replace(/^HEAD:/,"")).filter(p=>/^(?:character|game|mode|noname|layout|extension|theme)\//.test(p)&&p!=="game/asset.js");
   assert.deepEqual(runtime,[],"Malformed historical alias is runtime-referenced");row.canonicalStatus=b.status;row.canonicalGitBlob=x.canonicalBlob;row.runtimeReferenceCount=runtime.length;row.canonicalBodyNotClaimed=true;
  }report.rows.push(row);console.log("V2_NINE_ORIGINAL_STATUS",JSON.stringify(row));
 }
}
async function images(){
 const p=compat.approvedCaseRepair;const rows=[...lock.files.filter(x=>/\.(?:webp|png|jpe?g|avif|gif)$/i.test(x.path)),...repair.images,{path:p.correctExistingPath,gitBlob:p.correctExistingGitBlob,sha256:p.correctExistingSha256}];
 const unique=[...new Map(rows.map(x=>[x.path,x])).values()].sort((a,b)=>a.path.localeCompare(b.path));assert.ok(unique.length>=129);
 const part=unique.filter((_,i)=>i%10===batch);assert.ok(part.length);report.totalImageInventory=unique.length;report.batch=batch;
 for(const x of part){try{assert.ok(isEligiblePublicPath(x.path));const localBytes=readFileSync(x.path);assert.equal(hash(localBytes),x.sha256);assert.equal(sha(local,x.path),x.gitBlob);
 const a=await probe(x.path,"GET");assert.equal(a.status,200);assert.match(a.headers.get("content-type")||"",/^image\//i);
 const len=Number(a.headers.get("content-length")||0);assert.ok(len===0||len<=20*1024*1024);
 const remote=Buffer.from(await a.arrayBuffer());assert.ok(remote.length<=20*1024*1024);assert.equal(hash(remote),x.sha256,"Original public image bytes differ");
 report.rows.push({path:x.path,status:a.status,sha256:x.sha256,bytes:remote.length,exact:true});
 }catch(e){report.errors.push({path:x.path,error:String(e).slice(0,500)});}}
}
try{
 if(mode==="tree")treeChecks();else if(mode==="metadata")await metadata();else if(mode==="nine-site")await nineSite();else if(mode==="images"&&Number.isInteger(batch)&&batch>=0&&batch<10)await images();else throw Error("Invalid final review mode");
}catch(e){report.errors.push(String(e).slice(0,1600));}
mkdirSync("artifacts/v2-gameplay-final",{recursive:true});writeFileSync("artifacts/v2-gameplay-final/"+id+".json",JSON.stringify(report,null,2)+"\n");
console.log("V2_GAMEPLAY_FINAL_RESULT",JSON.stringify({mode,id,head,tree,rows:report.rows.length,errors:report.errors,mediaBaseline:report.mediaBaseline,mediaCandidate:report.mediaCandidate,missingAudio:report.missingAudio,missingNonAudio:report.missingNonAudio,originalGitExact:report.originalGitExact,originalGitScopedExceptions:report.originalGitScopedExceptions,extensionTreeEntries:report.extensionTreeEntries,imagesTotal:report.totalImageInventory,releaseAuthorized:false}));assert.equal(report.errors.length,0,"Final review incomplete; HOLD");

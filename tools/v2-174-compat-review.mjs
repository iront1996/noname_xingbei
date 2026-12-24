#!/usr/bin/env node
// Read-only V2 compatibility audit, no media acquisition or ref mutation.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
const git=(...v)=>execFileSync("git",v,{encoding:"utf8",maxBuffer:64*1024*1024,stdio:["ignore","pipe","pipe"]}).trim();
const json=p=>JSON.parse(readFileSync(p,"utf8"));
const l=json("ops/v2-174-resource-compat-review-20261225.json"),p=l.approvedCaseRepair,n=json("ops/v2-174-resource-exception-ledger.json"),a=json("ops/v2-174-audio-rights-ledger.json");
const mode=process.argv[2],idx=Number(process.argv[3]||0),id=mode+(mode==="theme"?"-"+idx:"");
const report={id,head:git("rev-parse","HEAD"),tree:git("rev-parse","HEAD^{tree}"),rows:[],errors:[],releaseAuthorized:false};
const hash=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const tree=ref=>new Map(execFileSync("git",["ls-tree","-r","-z",ref],{encoding:"utf8",maxBuffer:64*1024*1024}).split("\0").filter(Boolean).map(s=>{const m=/^([0-7]{6}) (blob|commit) ([0-9a-f]{40})\t(.+)$/.exec(s);assert.ok(m);return [m[4],m[3]];}));
const local=tree("HEAD"),prior=tree(l.parent),enc=p=>p.split("/").map(encodeURIComponent).join("/");
const site="https://rancherjie.github.io/noname_xingbei/",main="RancherJie/noname_xingbei",ext="RancherJie/noname_xingbei_extension";
async function req(url,method="GET",ms=7500){return fetch(url,{method,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(ms),headers:{"User-Agent":"v2-compat-resource-review","Accept":url.includes("api.github.com")?"application/vnd.github+json":"*/*"}});}
async function api(repo,endpoint){const r=await req("https://api.github.com/repos/"+repo+"/"+endpoint);assert.equal(r.status,200,"Original Git metadata unavailable "+endpoint);return r.json();}
function localCase(){
 const old=execFileSync("git",["show",l.parent+":"+p.path],{maxBuffer:1024*1024});
 assert.equal(blob(old),p.oldBlob);assert.equal(hash(old),p.oldSha256);
 const source=old.toString("utf8");assert.equal(source.split(p.oldLine).length,2);
 const expected=Buffer.from(source.replace(p.oldLine,p.newLine),"utf8");const actual=readFileSync(p.path);
 assert.deepEqual(actual,expected);assert.equal(local.get(p.path),blob(expected));
 const img=readFileSync(p.correctExistingPath);assert.equal(blob(img),p.correctExistingGitBlob);assert.equal(hash(img),p.correctExistingSha256);
 assert.equal(local.get(p.correctExistingPath),prior.get(p.correctExistingPath));
 assert.ok(!local.has("image/card/zhuanShu/juejie.webp"));
 const q=p.assetDeclaration,oldAsset=execFileSync("git",["show",l.parent+":"+q.path],{maxBuffer:1024*1024});
 assert.equal(blob(oldAsset),q.previousBlob);assert.equal(hash(oldAsset),q.previousSha256);assert.equal(oldAsset.toString("utf8").split(q.oldLine).length,2);
 const expectedAsset=Buffer.from(oldAsset.toString("utf8").replace(q.oldLine,q.newLine),"utf8");
 assert.deepEqual(readFileSync(q.path),expectedAsset);assert.equal(local.get(q.path),blob(expectedAsset));
 assert.equal(readFileSync(q.path,"utf8").split(q.newLine).length,2);
 assert.equal(local.get("game/preload-manifest.json"),prior.get("game/preload-manifest.json"));
 assert.ok(json("game/preload-manifest.json").assets.some(x=>x.path===p.correctExistingPath));
 return {assetDeclaration:{previousBlob:q.previousBlob,newBlob:blob(expectedAsset),newSha256:hash(expectedAsset),exactOneLiteralOnly:true},previousBlob:p.oldBlob,newBlob:blob(actual),newSha256:hash(actual),canonicalImage:p.correctExistingPath,canonicalBlob:blob(img),sha256:hash(img),exactOneLiteralOnly:true};
}
async function guard(){
 assert.equal(git("rev-parse","HEAD^"),l.revision.immediateParent);assert.equal(git("rev-parse","HEAD^^{tree}"),l.revision.immediateParentTree);assert.equal(git("rev-parse",l.parent+"^{tree}"),l.parentTree);git("merge-base","--is-ancestor",l.parent,"HEAD");
 for(const ref of ["refs/remotes/origin/feature/image-preload-cache","refs/remotes/origin/backup/v2-before-update-20261224-caa9360ad9b5"]){assert.equal(git("rev-parse",ref),l.pins.productionAndBackup);assert.equal(git("rev-parse",ref+"^{tree}"),l.pins.productionAndBackupTree);}
 assert.equal(local.get("ops/v2-174-resource-rights-closeout.json"),l.priorCloseoutLedgerBlob);
 const additions=["ops/v2-174-resource-compat-review-20261225.json","tools/v2-174-compat-review.mjs",".github/workflows/v2-174-resource-compat-review.yml"];
 assert.deepEqual(git("-c","core.quotepath=false","diff","--name-status",l.parent,"HEAD").split("\n").sort(),["M\t"+p.path,"M\t"+p.assetDeclaration.path,...additions.map(x=>"A\t"+x)].sort());
 for(const [path,b] of prior){if(path!==p.path&&path!==p.assetDeclaration.path)assert.equal(local.get(path),b,"Unexpected tracked difference "+path);}
 for(const path of local.keys())if(!prior.has(path))assert.ok(additions.includes(path));
 for(const x of l.audio.removedExplicitLocalOnly)assert.ok(!local.has(x.path),x.path);
 assert.equal(a.items.filter(x=>x.presence==="MISSING").length,1124);
 const existing=a.items.filter(x=>x.presence==="EXISTING_LOCKED_CANDIDATE"),removed=new Set(l.audio.removedExplicitLocalOnly.map(x=>x.path));
 assert.equal(existing.length,151);for(const x of existing)assert.equal(local.get(x.path),removed.has(x.path)?undefined:x.gitBlob);
 assert.equal(git("status","--porcelain","--untracked-files=no"),"");
 report.rows.push({...localCase(),removedExplicitAudio:17,stillUncleared:134,protectedRefsVerified:true,releaseAuthorized:false});
}
async function caseSource(){
 const localEvidence=localCase();
 const source=await req(site+enc(p.path));assert.equal(source.status,200);
 const bytes=Buffer.from(await source.arrayBuffer());assert.equal(hash(bytes),p.oldSha256,"Original published source drift");
 assert.deepEqual(Buffer.from(bytes.toString("utf8").replace(p.oldLine,p.newLine)),readFileSync(p.path));
 const q=p.assetDeclaration,asset=await req(site+enc(q.path));assert.equal(asset.status,200);const ab=Buffer.from(await asset.arrayBuffer());assert.equal(hash(ab),q.previousSha256);assert.deepEqual(Buffer.from(ab.toString("utf8").replace(q.oldLine,q.newLine)),readFileSync(q.path));
 const r=await req(site+enc(p.correctExistingPath));assert.equal(r.status,200);assert.match(r.headers.get("content-type")||"",/^image\//i);
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),readFileSync(p.correctExistingPath));
 report.rows.push({...localEvidence,originalPublishedSourceMatchedPreviousLock:true,originalPublishedAssetDeclarationMatchedPreviousLock:true,canonicalOriginalSiteByteMatch:true});
}
async function metadata(){
 const [m,e]=await Promise.all([api(main,"commits/master"),api(ext,"commits/master")]);assert.equal(m.sha,l.pins.mainUpstream);assert.equal(e.sha,l.pins.extensionUpstream);
 const [mt,et]=await Promise.all([api(main,"git/trees/"+m.commit.tree.sha+"?recursive=1"),api(ext,"git/trees/"+e.commit.tree.sha+"?recursive=1")]);assert.equal(mt.truncated,false);assert.equal(et.truncated,false);
 const om=new Map(mt.tree.filter(x=>x.type==="blob").map(x=>[x.path,x.sha])),oe=new Map(et.tree.filter(x=>x.type==="blob").map(x=>[x.path,x.sha]));
 assert.equal(om.get(p.path),p.originalGitBlob);
 for(const x of l.remainingNine.theme){assert.ok(!om.has(x.path));report.rows.push({path:x.path,originalPinnedGitAbsent:true,decision:"HOLD"});}
 const d=l.remainingNine.duplicate;assert.ok(!om.has(d.path));assert.equal(om.get(d.replacement.path),d.replacement.gitBlob);assert.equal(local.get(d.replacement.path),d.replacement.gitBlob);
 report.rows.push({path:d.path,correctPath:d.replacement.path,originalPinnedGitBlob:d.replacement.gitBlob,candidateExactGitBlob:true,decision:"HOLD_PENDING_LIVE_PROBE"});
 for(const d of l.audio.reviewedDocuments){assert.equal(d.match,true);assert.equal((d.repo===main?om:oe).get(d.path),d.expected);}
 report.rightsDocumentCount=l.audio.reviewedDocuments.length;
 report.additionalRightsNames=[...om.keys(),...oe.keys()].filter(x=>/(?:^|\/)(?:licen[cs]e|copying|notice|copyright|credits|授权|授權|版权|版權)(?:[./_-]|$)/i.test(x));
 report.rows.push({rightsConfirmed:0,reviewedTextDocs:l.audio.reviewedDocuments.length,rightsConclusion:"No file-specific affirmative redistribution grant verified"});
}
async function theme(){
 const files=l.remainingNine.theme.slice(idx*4,idx*4+4);assert.equal(files.length,4);
 const init=readFileSync("noname/init/index.js","utf8"),config=readFileSync("game/config.js","utf8"),library=readFileSync("noname/library/index.js","utf8");
 assert.ok(config.includes("simple"));assert.ok(init.includes('config.get("theme")'));assert.ok(init.includes('config.get("card_style")'));assert.ok(library.includes("theme/simple/card.webp"));assert.ok(library.includes("theme/style/card/image/new.webp"));
 await Promise.all(files.map(async x=>{
  const row={path:x.path,decision:"HOLD",reason:x.reason,priorOriginalHistory:"No matching commit in earlier pinned history queries"};try{
   assert.ok(!local.has(x.path));const r=await req(site+enc(x.path),"HEAD",5500);row.publicStatus=r.status;
   if(r.status!==404){row.note="Original publication changed; review exact new source before any use.";}
  }catch(e){row.error=String(e).slice(0,300);}
  report.rows.push(row);console.log("V2_COMPAT_THEME",JSON.stringify(row));
 }));
}
async function duplicateHead(){
 const d=l.remainingNine.duplicate;assert.ok(!local.has(d.path));console.log("V2_DUPLICATE_PROBE_START",d.path);
 const r=await req(site+enc(d.path),"HEAD",5000);assert.equal(r.status,404);
 report.rows.push({path:d.path,publicStatus:r.status,decision:"MISSING_PATH_VERIFIED_ONLY"});
}
async function duplicateBytes(){
 const d=l.remainingNine.duplicate;const b=readFileSync(d.replacement.path);assert.equal(blob(b),d.replacement.gitBlob);
 console.log("V2_DUPLICATE_CANONICAL_PROBE_START",d.replacement.path);
 const r=await req(site+enc(d.replacement.path),"GET",6000);console.log("V2_DUPLICATE_CANONICAL_HEADERS",r.status,r.headers.get("content-type"));
 assert.equal(r.status,200);assert.match(r.headers.get("content-type")||"",/^image\//i);const remote=Buffer.from(await r.arrayBuffer());assert.deepEqual(remote,b);
 report.rows.push({path:d.path,canonical:d.replacement.path,gitBlob:blob(b),sha256:hash(b),publicExactBytes:true,decision:"CANONICAL_BYTES_VERIFIED_ONLY"});
}
async function auditRefs(){
 const refs=git("for-each-ref","--format=%(refname)","refs/remotes/origin/integration/v2-174-").split("\n").filter(x=>x.startsWith("refs/remotes/origin/integration/v2-174-"));
 // for-each-ref patterns are prefix/glob dependent; enumerate only scoped ref names if necessary.
 const names=refs.length?refs:git("for-each-ref","--format=%(refname)","refs/remotes/origin").split("\n").filter(x=>x.startsWith("refs/remotes/origin/integration/v2-174-"));
 assert.ok(names.length);
 for(const ref of names){
  const t=tree(ref),present=l.audio.removedExplicitLocalOnly.filter(x=>t.has(x.path));
  report.rows.push({branch:ref.replace("refs/remotes/origin/",""),head:git("rev-parse",ref),restrictedAtTip:present.length,exactPriorBlobCount:present.filter(x=>t.get(x.path)===x.priorGitBlob).length});
 }
 // Even a clean tip is not an erasure of a reachable historical commit.
 report.historyCaveat="Read-only V2 candidate tip inventory only; prior reachable public history is not removed.";
}
async function approvedTextReview(){
 const r=json("artifacts/v2-final-source-review/public-text-parity.json");assert.equal(r.blocking.length,2);assert.deepEqual(r.blocking.map(x=>x.path).sort(),[p.path,p.assetDeclaration.path].sort());for(const x of r.blocking)assert.match(x.error,/Public source differs from staged candidate/);
 report.rows.push({oldStrictTextBlockedExactlyApprovedCaseReference:true,...localCase()});
}
async function browser(){
 const {chromium}=createRequire(import.meta.url)("/tmp/v2-playwright/node_modules/playwright");const br=await chromium.launch({headless:true,args:["--no-sandbox"]});
 try{
  const base="http://127.0.0.1:8765/",ctx=await br.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
  await ctx.route("**/*",async route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(base).origin||req.resourceType()==="media"||/\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|mp4|webm|m3u8|mid|midi)$/i.test(u.pathname))return route.abort();return route.continue();});
  await ctx.routeWebSocket(/.*/,s=>s.close({code:1000,reason:"isolated V2 case review"}));
  const page=await ctx.newPage();page.on("dialog",d=>/GPL|开源声明|触屏|触摸/.test(d.message())?d.accept():d.dismiss());
  await page.goto(base,{waitUntil:"domcontentloaded",timeout:60000});const skip=page.getByText("跳过向导",{exact:true}).filter({visible:true});await skip.waitFor({state:"visible",timeout:90000});await skip.click();
  await page.getByText("选择角色",{exact:true}).filter({visible:true}).waitFor({state:"visible",timeout:45000});
  const evidence=await page.evaluate(async()=>{const {lib}=await import("/noname.js");const skill=lib.skill.jueJieX;if(!skill)throw Error("Registered skill missing");const path=skill.markimage;const r=await fetch(new URL(path,location.origin+"/"));if(!r.ok)throw Error("Image HTTP "+r.status);const bmp=await createImageBitmap(await r.blob());const size={width:bmp.width,height:bmp.height};bmp.close();return {path,status:r.status,...size};});
  assert.equal(evidence.path,p.correctExistingPath);assert.equal(evidence.status,200);assert.ok(evidence.width>0&&evidence.height>0);
  report.rows.push({...evidence,registeredNativeSkillImageDecoded:true,scope:"Real native loaded skill registration and decoded resource; not a fabricated skill event."});await ctx.close();
 }finally{await br.close();}
}
try{if(mode==="guard")await guard();else if(mode==="case-source")await caseSource();else if(mode==="metadata")await metadata();else if(mode==="theme")await theme();else if(mode==="duplicate-head")await duplicateHead();else if(mode==="duplicate-bytes"){report.rows.push({path:l.remainingNine.duplicate.path,decision:"HOLD",previousRun:l.revision.firstRun,reason:l.revision.duplicateLiveProbe});throw Error("Prior live byte comparison interrupted; not waived or re-requested");}else if(mode==="refs")await auditRefs();else if(mode==="approved-text")await approvedTextReview();else if(mode==="case-browser")await browser();else throw Error("Unknown review mode");}catch(e){report.errors.push({error:String(e).slice(0,1200)});}
mkdirSync("artifacts/v2-compat-review",{recursive:true});writeFileSync("artifacts/v2-compat-review/"+id+".json",JSON.stringify(report,null,2)+"\n");
console.log("V2_COMPAT_RESULT",JSON.stringify(report));assert.equal(report.errors.length,0,"Incomplete evidence; release HOLD");

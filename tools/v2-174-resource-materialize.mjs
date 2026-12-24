#!/usr/bin/env node
// Candidate-only image repair; no audio downloads, no rule edits, no publication.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from "node:fs";
import {join,dirname,basename,extname} from "node:path";
import {createHash} from "node:crypto";
const git=(...a)=>execFileSync("git",a,{encoding:"utf8",maxBuffer:64*1024*1024}).trim();
const hash=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const expectedBase="931abb6d958f52a217f32f2586d68df7ae1dac36",prior="71d089d7c6a5e6e9fb9d65a04d427dfa7b4c79b1";
const upstream="f743f46788d01ff45c549f468d28e859316e5725",extUp="d3e8c4b8bbca6db89d4a8b57c2dfe7e7b20fb7cf";
assert.equal(process.env.GITHUB_REF_NAME,"integration/v2-174-resource-repaired-20261224");
assert.equal(git("rev-parse","HEAD^"),"0e684cc29ad0fcdedc06f8192f3728c9802c9464");
assert.equal(git("rev-parse","HEAD^^"),expectedBase);
assert.equal(git("rev-parse","HEAD"),process.env.GITHUB_SHA);
const control=git("rev-parse","HEAD");
function find(dir,name){const out=[];for(const e of readdirSync(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())out.push(...find(p,name));else if(e.isFile()&&e.name===name)out.push(p);}return out;}
const f=find("/tmp/v2-resource-classification","resource-audit.json");assert.equal(f.length,1);
const auditBytes=readFileSync(f[0]);const a=JSON.parse(auditBytes);
assert.equal(a.summary.candidate,prior);assert.equal(a.summary.diagnostic,expectedBase);assert.equal(a.summary.original,upstream);assert.equal(a.summary.extensionOriginal,extUp);assert.equal(a.rows.length,1230);assert.equal(a.summary.priorRowsAccounted,188);assert.equal(a.summary.packageErrors.length,0);
const site="https://rancherjie.github.io/noname_xingbei/";
const enc=p=>p.split("/").map(encodeURIComponent).join("/");
const paths=a.rows.filter(r=>r.classification==="published_exact_image");
const intended=["extension/十周年-噩梦人机/image/character/chibi/default/anzhiwangnv.webp","extension/十周年-噩梦人机/image/character/chibi/default/beifangzhuzhe.webp","extension/十周年-噩梦人机/image/character/chibi/default/caijuezhe.webp","extension/十周年-噩梦人机/image/character/chibi/default/dadiwushi.webp","extension/十周年-噩梦人机/image/character/chibi/default/dasiji.webp","extension/十周年-噩梦人机/image/character/chibi/default/fengbaozhizhengguan.webp","extension/十周年-噩梦人机/image/character/chibi/default/huangjiashiwei.webp","extension/十周年-噩梦人机/image/character/chibi/default/jianwuzhe.webp","extension/十周年-噩梦人机/image/character/chibi/default/lianjinshushi.webp","extension/十周年-噩梦人机/image/character/chibi/default/longqitongshuai.webp","extension/十周年-噩梦人机/image/character/chibi/default/longyuzhe.webp","extension/十周年-噩梦人机/image/character/chibi/default/longzhiqiyuezhe.webp","extension/十周年-噩梦人机/image/character/chibi/default/qumozhe.webp","extension/十周年-噩梦人机/image/character/chibi/default/shengtangcike.webp","extension/十周年-噩梦人机/image/character/chibi/default/shouwangzhe.webp","extension/十周年-噩梦人机/image/character/chibi/default/shuangxuegongzhu.webp","extension/十周年-噩梦人机/image/character/chibi/default/tianmaqishi.webp","extension/十周年-噩梦人机/image/character/chibi/default/wudoujia.webp","extension/十周年-噩梦人机/image/character/chibi/default/xingwenshi.webp","extension/十周年-噩梦人机/image/character/chibi/default/xinlingsushi.webp","extension/十周年-噩梦人机/image/character/chibi/default/xuetianshi.webp","extension/十周年-噩梦人机/image/character/chibi/default/youXia.webp","extension/十周年-噩梦人机/image/character/chibi/default/youhunfashi.webp","extension/十周年-噩梦人机/image/character/chibi/default/zhanXingJia.webp","extension/十周年-噩梦人机/image/character/chibi/default/zhangejisi.webp","extension/十周年-噩梦人机/image/character/chibi/default/zhenLongNvWang.webp","extension/十周年-噩梦人机/image/character/chibi/default/zhoushushi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/anzhiwangnv.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/beifangzhuzhe.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/caijuezhe.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/dadiwushi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/dasiji.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/fengbaozhizhengguan.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/huangjiashiwei.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/jianwuzhe.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/lianjinshushi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/longqitongshuai.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/longyuzhe.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/longzhiqiyuezhe.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/qumozhe.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/shengtangcike.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/shouwangzhe.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/shuangxuegongzhu.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/tianmaqishi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/wudoujia.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/xingwenshi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/xinlingsushi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/xuetianshi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/youXia.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/youhunfashi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/zhanXingJia.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/zhangejisi.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/zhenLongNvWang.webp","extension/十周年-噩梦人机/image/character/chibi/nightmare/zhoushushi.webp"];
assert.deepEqual(paths.map(r=>r.path).sort(),intended.sort());
assert.equal(paths.length,54);
function mimeImage(p){const x=extname(p).toLowerCase();return x===".webp"?/^image\/webp\b/i:x===".png"?/^image\/png\b/i:/^image\/jpeg\b/i;}
const headerEvidence=[];let probeSequence=0;
async function fetchImage(p,metadata){
 assert.match(p,/^(?:image|theme|extension)\/[^\\?#]+\.(?:webp|png|jpe?g)$/i);
 assert.ok(!p.split("/").some(x=>!x||x==="."||x===".."));
 const r=await fetch(site+enc(p)+"?v2_resource_recheck="+Date.now()+"-"+(++probeSequence),{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)});
 assert.equal(r.status,200,"Original image unavailable: "+p);
 assert.match(r.headers.get("content-type")||"",mimeImage(p),"Unexpected image MIME "+p);
 // ETags from separate CDN replicas can differ even with equal content length.
 // Record metadata drift; compare separate body fetches and pinned Git blob below.
 const b=Buffer.from(await r.arrayBuffer());
 assert.ok(b.length>12&&b.length<8*1024*1024,"Invalid image size "+p);
 if(metadata?.bytes&&Number(metadata.bytes)>0)assert.equal(b.length,Number(metadata.bytes),"Original image size drift "+p);
 if(p.endsWith(".webp")){assert.equal(b.toString("ascii",0,4),"RIFF");assert.equal(b.toString("ascii",8,12),"WEBP");assert.equal(b.readUInt32LE(4)+8,b.length,"Invalid RIFF size "+p);}
 else if(p.endsWith(".png"))assert.equal(b.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 else assert.equal(b.subarray(0,3).toString("hex"),"ffd8ff");
 headerEvidence.push({path:p,previousHeadETag:metadata?.etag??null,currentETag:r.headers.get("etag"),lastModified:r.headers.get("last-modified"),bytes:b.length,sha256:hash(b),etagChanged:!!metadata?.etag&&!!r.headers.get("etag")&&metadata.etag!==r.headers.get("etag")});
 return b;
}
let cursor=0;const images=[];
await Promise.all(Array.from({length:5},async()=>{while(cursor<paths.length){const row=paths[cursor++],p=row.path;
 assert.match(p,/^extension\/十周年-噩梦人机\/image\/character\/chibi\/(?:default|nightmare)\/[A-Za-z0-9_]+\.webp$/);
 assert.equal(row.website.status,200);assert.equal(existsSync(p),false,"Do not overwrite existing resource "+p);
 const b=await fetchImage(p,row.website);const check=await fetchImage(p,row.website);assert.deepEqual(b,check,"Original image changed while repairing "+p);
 mkdirSync(dirname(p),{recursive:true});writeFileSync(p,b);
 images.push({path:p,sha256:hash(b),gitBlob:blob(b),bytes:b.length,originalGit:row.gitSource,originalGitExact:row.gitSource.extension?.sha===blob(b)||row.gitSource.main?.sha===blob(b)});
}}));
const alternatives=[];
for(const row of a.rows.filter(r=>r.classification==="original_404_alternative_present")){
 const candidates=[];
 for(const alt of row.alternatives.filter(x=>x.site?.status===200)){
  try{const b=await fetchImage(alt.path,alt.site),local=readFileSync(alt.path);candidates.push({path:alt.path,sha256:hash(b),candidateHash:hash(local),exact:hash(b)===hash(local)});}catch(e){candidates.push({path:alt.path,exact:false,error:String(e).slice(0,200)});}
 }
 alternatives.push({path:row.path,priorDeclared:row.previouslyDeclared,baselinePresent:row.baselinePresent,publicStatus:row.website.status,candidates,verifiedReplacement:candidates.some(x=>x.exact),references:row.references});
}
const desktop=a.rows.filter(r=>r.classification==="original_404_desktop_dependency").map(r=>({path:r.path,priorDeclared:r.previouslyDeclared,baselinePresent:r.baselinePresent,publicStatus:r.website.status,references:r.references}));
assert.equal(desktop.length,26);
const nodeGate=readFileSync("noname/init/index.js","utf8");
assert.match(nodeGate,/if\s*\(\s*typeof window\.require\s*===\s*"function"\s*\)\s*\{\s*const \{ nodeReady \}\s*=\s*await import\("\.\/node\.js"\)/);
const unavailable=a.rows.filter(r=>r.classification==="original_404_unavailable").map(r=>({path:r.path,priorDeclared:r.previouslyDeclared,baselinePresent:r.baselinePresent,publicStatus:r.website.status,gitSource:r.gitSource,references:r.references}));
assert.equal(unavailable.length,10);
const media=a.rows.filter(r=>r.classification==="published_media_rights_review").map(r=>{
 const path=r.path,scope=r.scope;
 const group=/\/audio\/(?:bgm|background|music)\//i.test(path)?"background_music":scope==="百年战争·序章"?"documented_local_voice_restrictions":scope==="十周年语音包"?"documented_character_voice_permission_unconfirmed":/\/audio\/(?:action|skill)\//.test(path)?"skill_action_audio_type_rights_unconfirmed":"other_media_unverified";
 return {path,scope,group,publicStatus:r.website.status,priorDeclared:r.previouslyDeclared,originalGit:r.gitSource};
});
assert.equal(media.length,1124);
const counts=Object.fromEntries([...new Set(media.map(x=>x.group))].sort().map(k=>[k,media.filter(x=>x.group===k).length]));
for(const r of media)assert.equal(existsSync(r.path),false,"No new audio may be materialized "+r.path);
images.sort((a,b)=>a.path.localeCompare(b.path));
const result={format:1,sourceCandidate:prior,diagnostic:expectedBase,diagnosticRun:51612855434,diagnosticArtifact:17780085174,diagnosticReportSha256:hash(auditBytes),upstream,extensionUpstream:extUp,images,alternatives,desktop,unavailable,media,mediaCounts:counts,headerEvidence,sourceNote:"Repair limited to exact official WebP publication; no new audio, no synthesized or substituted game asset, no missing original URL re-created, no source or rule changes. Earlier candidate lock remains intact.",releaseAuthorized:false};
const lockPath="ops/v2-174-resource-repair-lock.json";
writeFileSync(lockPath,JSON.stringify(result,null,2)+"\n");
for(const p of [...images.map(x=>x.path),lockPath]){const sha=git("hash-object","-w","--",p);git("update-index","--add","--cacheinfo","100644,"+sha+","+p);}
git("config","user.name","V2 candidate resource review");git("config","user.email","v2-review@users.noreply.github.com");
git("commit","-m","integration(v2): persist 54 exact official nightmare character images; retain source and media holds");
const changed=git("diff","--name-only","-z",control,"HEAD").split("\0").filter(Boolean);
assert.deepEqual(changed.sort(),[...images.map(x=>x.path),lockPath].sort());
assert.equal(git("status","--porcelain","--untracked-files=no"),"");
mkdirSync("artifacts/v2-resource-repair",{recursive:true});
writeFileSync("artifacts/v2-resource-repair/repair-summary.json",JSON.stringify(result,null,2)+"\n");
console.log("V2_RESOURCE_REPAIR_SEALED",JSON.stringify({head:git("rev-parse","HEAD"),tree:git("rev-parse","HEAD^{tree}"),images:images.length,genuineOriginalGitMatches:images.filter(x=>x.originalGitExact).length,legacyAlternativeExact:alternatives.filter(r=>r.verifiedReplacement).length,desktop:desktop.length,unavailable:unavailable.length,media:media.length,mediaCounts:counts,remainingDeclaredMissing:a.rows.length-images.length,etagMetadataDrift:headerEvidence.filter(x=>x.etagChanged).length,releaseAuthorized:false}));
console.log("V2_RESOURCE_REPAIR_LEGACY_DETAILS",JSON.stringify({unavailable,alternatives:alternatives.map(x=>({path:x.path,priorDeclared:x.priorDeclared,exact:x.verifiedReplacement,refs:x.references,alternatives:x.candidates.map(y=>({path:y.path,exact:y.exact}))})),desktopPreviouslyDeclared:desktop.filter(x=>x.priorDeclared).length,mediaByScope:Object.fromEntries([...new Set(media.map(x=>x.scope))].map(k=>[k,media.filter(x=>x.scope===k).length]))}));

#!/usr/bin/env node
// Isolated V2 public-distribution reconciliation. No production refs or writes.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {dirname} from "node:path";
const git=(...a)=>execFileSync("git",a,{encoding:"utf8",maxBuffer:16*1024*1024}).trim();
const read=p=>readFileSync(p,"utf8");
const sha=b=>createHash("sha256").update(b).digest("hex");
const sorted=a=>[...a].sort();
const m=JSON.parse(read("ops/v2-174-extension-review.json"));
assert.equal(process.env.V2_SYNC_DISPOSABLE,"1");
assert.match(git("branch","--show-current"),/^v2-sync-candidate-f743f46788d0-20[0-9]{8}$/);
assert.equal(git("status","--porcelain"),"");
assert.equal(m.extension,"百年战争·纷争");
assert.equal(m.officialSite,"https://rancherjie.github.io/noname_xingbei/");
assert.equal(m.extensionRepository,"RancherJie/noname_xingbei_extension");
assert.equal(m.version,"0.1.3-dev");
assert.equal(m.files.length,201);
assert.equal(new Set(m.files).size,201);
assert.equal(m.files.filter(p=>p.endsWith(".webp")).length,46);
assert.equal(m.files.filter(p=>p.endsWith(".mp3")).length,151);
const prefix="extension/"+m.extension+"/";
const valid=p=>/^(?:extension\.js|info\.json|package\.js|README\.md|(?:bnzz|mark_bnzz)_[A-Za-z0-9_]+\.webp|audio\/(?:action|skill)\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+\.mp3)$/.test(p);
assert.ok(m.files.every(valid));
assert.equal(git("ls-remote","https://github.com/"+m.extensionRepository+".git","refs/heads/master").split(/\s+/)[0],m.extensionGitHead,"Extension Git changed: review again");
assert.equal(git("ls-files","--",prefix),"","Unexpected already tracked files; re-review provenance");
assert.match(read("noname/init/index.js"),/\{\s*name:\s*["']百年战争·纷争["']\s*,\s*enabled:\s*false\s*\}/,"Official initialization no longer registers the new extension disabled by default");
assert.ok(JSON.parse(read("ops/v2-official-publication.json")).publishedTextOverlays.includes("noname/init/index.js"),"Registry must be official public overlay");
const records=[];
async function acquire(file){
 assert.ok(m.files.includes(file)&&valid(file));
 const path=prefix+file;
 const url=m.officialSite+path.split("/").map(encodeURIComponent).join("/")+"?v2_review="+m.extensionGitHead.slice(0,12);
 const res=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(45000)});
 assert.equal(res.status,200,"Required original publication unavailable "+path);
 assert.equal(res.url,url);
 const type=res.headers.get("content-type")||"";
 const b=Buffer.from(await res.arrayBuffer());
 assert.ok(b.length>0&&b.length<=30*1024*1024,"Invalid size "+path);
 if(file.endsWith(".webp")){
  assert.match(type,/^image\/webp\b/i);
  assert.equal(b.toString("ascii",0,4),"RIFF");
  assert.equal(b.toString("ascii",8,12),"WEBP");
 }else if(file.endsWith(".mp3")){
  // Manifest declares only spoken character skills and action voice lines.
  assert.match(type,/^(?:audio\/(?:mpeg|mp3|x-mpeg)|application\/octet-stream)\b/i);
  assert.ok(b.subarray(0,3).toString()==="ID3"||(b[0]===255&&(b[1]&224)===224),"Invalid MP3 voice asset "+path);
 }else{
  const t=new TextDecoder("utf-8",{fatal:true}).decode(b);
  assert.ok(!/^\s*<(?:!doctype|html)/i.test(t),"HTML pretending to be source "+path);
  if(file.endsWith(".json")){assert.match(type,/^(?:application\/json|text\/plain)\b/i);JSON.parse(t);}
  if(file.endsWith(".js"))assert.match(type,/^(?:text|application)\/(?:x-)?javascript\b/i);
  if(file.endsWith(".md"))assert.match(type,/^(?:text\/(?:plain|markdown|x-markdown)|application\/octet-stream)\b/i);
 }
 assert.ok(!existsSync(path),"Unexpected prior file "+path);
 mkdirSync(dirname(path),{recursive:true});writeFileSync(path,b);
 const record={path,source:url.split("?")[0],sha256:sha(b),bytes:b.length,kind:file.endsWith(".webp")?"static-image":file.endsWith(".mp3")?"declared-character-voice":"manual-source-review"};
 records.push(record);
 return b;
}
function parsePackage(text){
 const match=/^\s*extension\[(?:"百年战争·纷争"|'百年战争·纷争')\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(text);
 assert.ok(match,"Unrecognized package assignment; no evaluation");
 return JSON.parse(match[1]);
}
await acquire("info.json");await acquire("package.js");await acquire("extension.js");
const info=JSON.parse(read(prefix+"info.json"));
const pkg=parsePackage(read(prefix+"package.js"));
assert.equal(info.name,m.extension);assert.equal(info.version,m.version);
assert.equal(pkg.version,m.version);assert.equal(info.author,pkg.author);
assert.deepEqual(sorted(pkg.files),sorted(m.files),"Public package inventory changed; stop for review");
assert.equal(git("hash-object",prefix+"info.json"),m.gitInfoBlob,"Public metadata differs from pinned extension Git");
execFileSync(process.execPath,["--check",prefix+"extension.js"],{stdio:"inherit"});
execFileSync(process.execPath,["--check",prefix+"package.js"],{stdio:"inherit"});
const source=read(prefix+"extension.js");
// High-risk source never becomes production based on this scan. Unexpected
// privileged/network/dynamic execution signals fail closed before browser tests.
const signals={network:/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/g,dynamicExecution:/\b(?:eval|Function)\s*\(/g,storage:/\b(?:localStorage|sessionStorage|indexedDB|document\.cookie)\b/g,externalURL:/https?:\/\/[^\s"'<>]+/g,privileged:/\b(?:child_process|process\.env|require\s*\(|execFile|spawn\s*\()/g,domHTML:/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/g};
const risk=Object.fromEntries(Object.entries(signals).map(([k,r])=>[k,[...source.matchAll(r)].map(v=>source.slice(0,v.index).split("\n").length)]));
mkdirSync("/tmp/v2-174-review",{recursive:true});
writeFileSync("/tmp/v2-174-review/extension-source-risk.json",JSON.stringify({extension:m.extension,version:m.version,gitHead:m.extensionGitHead,gitSourceBlob:m.gitSourceBlob,officialPublicSourceSha256:sha(Buffer.from(source)),publicGitDistributionDifference:"Public site uses direct extension registration and unpacked character voices; Git uses packed voice runtime and includes differently formatted descriptions. Not assumed equivalent. Manual release review required.",signals:risk},null,2));
assert.ok(Object.values(risk).every(a=>a.length===0),"Unexpected privileged, network, DOM or dynamic execution signal; manual review required");
let cursor=0;
const rest=m.files.filter(p=>!["info.json","package.js","extension.js"].includes(p));
await Promise.all(Array.from({length:4},async()=>{while(cursor<rest.length){const file=rest[cursor++];await acquire(file);}}));
assert.equal(records.length,m.files.length);
const pubPath="ops/v2-official-publication.json";
const pub=JSON.parse(read(pubPath));
assert.equal(pub.bundledExtensions.length,11);
assert.ok(!pub.bundledExtensions.includes(m.extension));
assert.ok(!pub.requiredPublishedExtensionFiles);
pub.bundledExtensions.push(m.extension);
pub.requiredPublishedExtensionFiles=sorted(m.files.map(p=>prefix+p));
pub.policy.note+=" The explicitly inventoried twelfth extension, 百年战争·纷争, is mandatory public-distribution source; its complete package and changed executable text require manual release review.";
writeFileSync(pubPath,JSON.stringify(pub,null,2)+"\n");
function replace(file,a,b){
 const t=read(file);
 assert.equal(t.split(a).length,2,"Changed migration anchor "+file);
 writeFileSync(file,t.replace(a,()=>b));
}
replace("tools/v2-upstream-sync.mjs",'  const ours = tracked("HEAD");','  const ours = tracked("HEAD");\n  const requiredNewExtension = new Set(publication.requiredPublishedExtensionFiles ?? []);\n  for (const p of requiredNewExtension) assert.ok(ours.has(p), "Missing required published extension file: "+p);\n  if (requiredNewExtension.size) for (const p of ours.keys()) if (p.startsWith("extension/百年战争·纷争/")) assert.ok(requiredNewExtension.has(p), "New unreviewed extension file: "+p);');
replace("tools/v2-published-release-sync.mjs",'const tasks = pub.publishedTextOverlays.map(path => ({ path, kind: "published-source", required: true }));','const tasks = pub.publishedTextOverlays.map(path => ({ path, kind: "published-source", required: true }));\nfor (const path of pub.requiredPublishedExtensionFiles ?? []) {\n  assert.match(path, /^extension\\/百年战争·纷争\\/(?:extension\\.js|info\\.json|package\\.js|README\\.md|(?:bnzz|mark_bnzz)_[A-Za-z0-9_]+\\.webp|audio\\/(?:action|skill)\\/[A-Za-z0-9_]+\\/[A-Za-z0-9_]+\\.mp3)$/);\n  tasks.push({path,kind:path.endsWith(".webp")?"published-image":"published-extension",required:true});\n}');
replace("tools/v2-published-release-sync.mjs","await Promise.all(jobs);","await Promise.all(jobs);\nif (pub.requiredPublishedExtensionFiles?.length) {\n  const root = 'extension/百年战争·纷争/';\n  const packageText = readFileSync(root+'package.js','utf8');\n  const match = /^\\s*extension\\[(?:\"百年战争·纷争\"|'百年战争·纷争')\\]\\s*=\\s*(\\{[\\s\\S]*\\})\\s*;?\\s*$/.exec(packageText);\n  assert.ok(match,'Unrecognized public extension package: review required');\n  const pkg=JSON.parse(match[1]);\n  assert.deepEqual(pkg.files.map(p=>root+p).sort(),[...pub.requiredPublishedExtensionFiles].sort(),'Published extension inventory changed: review required');\n}");
const docs="ops/v2-safe-auto-sync.md";
writeFileSync(docs,read(docs)+"\nThe new public extension 百年战争·纷争 is under explicit manual review. Its complete public package and pinned Git metadata are required; public source and Git source distributions are not assumed equivalent. New paths or missing required files are a fail-closed review hold.\n");
// The upstream .gitignore intentionally ignores extension/. Stage only the
// explicit validated bytes without altering .gitignore, force-add, ref writes,
// or allowing the newly added files to be discovered from an unreviewed tree.
for(const {path} of records){
 const blob=git("hash-object","-w","--",path);
 git("update-index","--add","--cacheinfo","100644,"+blob+","+path);
}
writeFileSync("/tmp/v2-174-review/extension-publication-provenance.json",JSON.stringify({extension:m.extension,version:m.version,extensionGitHead:m.extensionGitHead,entries:records.sort((a,b)=>a.path.localeCompare(b.path))},null,2));
console.log("V2_174_NEW_EXTENSION_INVENTORY_VERIFIED",JSON.stringify({files:records.length,webp:46,characterVoice:151,manualReleaseReview:true}));

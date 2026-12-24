#!/usr/bin/env node
// Read-only committed-tree acceptance. No media downloads or playback.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
const git=(...a)=>execFileSync("git",a,{encoding:"utf8",maxBuffer:64*1024*1024}).trim();
const json=p=>JSON.parse(readFileSync(p,"utf8"));
const lock=json("ops/v2-174-release-candidate-lock.json");
const pub=json("ops/v2-official-publication.json");
const ext=json("ops/v2-174-extension-review.json");
const voices=json("tests/v2-fifth-official-voice-manifest.json");
const m=json("ops/v2-174-approved-review-inventory.json");
const sha=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const prefix="extension/百年战争·纷争/";
const results={head:git("rev-parse","HEAD"),tree:git("rev-parse","HEAD^{tree}"),upstream:lock.upstream,extensionGitHead:lock.extensionGitHead,locked:0,originalGit:{matched:0,approvedPublishedOrOwned:[],unresolved:[]},declared:{source:0,assets:0,extensionPackages:[],missing:[],unresolved:[]},errors:[]};
const check=(condition,detail)=>{if(!condition)results.errors.push(detail);};
const local=new Map();
for(const row of execFileSync("git",["ls-tree","-r","-z","HEAD"],{encoding:"utf8",maxBuffer:64*1024*1024}).split("\0").filter(Boolean)){const v=/^([0-7]{6}) (blob|commit) ([0-9a-f]{40})\t(.+)$/.exec(row);assert.ok(v);check(v[1]==="100644"&&v[2]==="blob","Unexpected tree entry "+v[4]);local.set(v[4],v[3]);}
const map=new Map(lock.files.map(v=>[v.path,v]));
assert.equal(map.size,lock.files.length);
for(const v of lock.files){try{const b=readFileSync(v.path);assert.equal(sha(b),v.sha256);assert.equal(b.length,v.bytes);assert.equal(blob(b),v.gitBlob);assert.equal(local.get(v.path),v.gitBlob);results.locked++;}catch(e){results.errors.push("Lock mismatch "+v.path+" "+String(e).slice(0,200));}}
for(const v of [...m.source,...m.comics])check(map.get(v.path)?.sha256===v.sha256,"Previously reviewed source hash drift "+v.path);
for(const v of [...voices.files,...voices.assets]){const r=map.get(prefix+v.path);check(r?.sha256===v.sha256&&r?.bytes===v.size,"Declared voice/image mismatch "+v.path);}
check(ext.files.length===201&&ext.files.every(p=>local.has(prefix+p)),"Incomplete 201-file new extension");
check([...local.keys()].filter(p=>p.startsWith(prefix)).length===201,"Unexpected new extension files");
check(local.get(prefix+"README.md")==="c8eb2158094e19824e092e37ec0a718a3f7cd62c","README Git source mismatch");
check(pub.bundledExtensions.length===12,"Bundled extension inventory mismatch");
check(json("ops/v2-sync-state.json").upstream.sha===lock.upstream,"Pinned sync state mismatch");
// Only metadata endpoints are used to compare every original Git blob ID.
async function api(path){const r=await fetch("https://api.github.com/repos/RancherJie/noname_xingbei/"+path,{redirect:"error",headers:{Accept:"application/vnd.github+json","User-Agent":"v2-release-candidate-verification"},signal:AbortSignal.timeout(45000)});assert.equal(r.status,200,"Original Git metadata unavailable: "+path);return r.json();}
try{
 const c=await api("git/commits/"+lock.upstream);assert.equal(c.sha,lock.upstream);
 const t=await api("git/trees/"+c.tree.sha+"?recursive=1");assert.equal(t.truncated,false,"Upstream tree truncated");
 const original=new Map(t.tree.filter(x=>x.type!=="tree").map(x=>[x.path,x]));
 results.originalGit.tree=c.tree.sha;results.originalGit.files=original.size;
 const owned=new Set(["mode/connect.js","mode/xingBei.js","game/preload-images.mjs","game/preload-manifest.json","game/v2-preload-gate.mjs","xingbei-image-sw.js","tools/sync-image-manifest.mjs"]);
 const isOwned=p=>owned.has(p)||[".github/","tests/","tools/v2-","ops/v2-"].some(x=>p.startsWith(x));
 const isPublished=p=>pub.publishedTextOverlays.includes(p);
 const isExtra=p=>isPublished(p)||pub.bundledExtensions.some(e=>p.startsWith("extension/"+e+"/"))||/^(?:image|theme)\/.+\.(?:webp|avif)$/i.test(p);
 for(const [p,x] of original){if(x.type!=="blob"||x.mode!=="100644"){results.originalGit.unresolved.push({path:p,reason:"unexpected original tree entry"});continue;}if(local.get(p)===x.sha){results.originalGit.matched++;continue;}if((isOwned(p)||isPublished(p))&&local.has(p)){results.originalGit.approvedPublishedOrOwned.push(p);continue;}results.originalGit.unresolved.push({path:p,original:x.sha,candidate:local.get(p)||null,reason:"Original Git blob absent or changed outside configured exceptions"});}
 for(const p of local.keys())if(!original.has(p)&&!isOwned(p)&&!isExtra(p))results.originalGit.unresolved.push({path:p,reason:"Unapproved candidate-only path"});
 for(const p of pub.publishedTextOverlays)if(!local.has(p)||(!original.has(p)!==pub.publishedOnlyFiles.includes(p)))results.originalGit.unresolved.push({path:p,reason:"Published-only provenance classification mismatch"});
}catch(e){results.errors.push("Original Git whole tree unavailable: "+String(e));}
function parseList(file,name){
 const source=readFileSync(file,"utf8");
 const re=new RegExp("window\\."+name+"\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*;");
 const match=re.exec(source);assert.ok(match,"Cannot locate declared list "+file);
 const lines=match[1].split("\n").filter(l=>!/^\s*\/\//.test(l));
 return lines.join("\n").match(/["'][^"'\n]+["']/g).map(s=>s.slice(1,-1));
}
function checkPath(path,scope){if(!path||path.startsWith("/")||path.includes("..")||path.includes("\\")){results.declared.unresolved.push({path,scope,reason:"Unsafe declared path"});return;}if(!local.has(path))results.declared.missing.push({path,scope});}
try{const a=parseList("game/source.js","noname_source_list");results.declared.source=a.length;for(const path of a)checkPath(path,"game/source.js");}catch(e){results.errors.push(String(e));}
try{const a=parseList("game/asset.js","noname_asset_list").filter(p=>!/^v[0-9.]+$/.test(p));results.declared.assets=a.length;for(const path of a)checkPath(path,"game/asset.js");}catch(e){results.errors.push(String(e));}
for(const name of pub.bundledExtensions){
 const p="extension/"+name+"/package.js";
 if(!local.has("extension/"+name+"/extension.js")){results.declared.missing.push({path:"extension/"+name+"/extension.js",scope:name});continue;}
 if(!local.has(p)){results.declared.unresolved.push({path:p,scope:name,reason:"No tracked package manifest"});continue;}
 try{const match=/^\s*extension\[(?:"[^"]+"|'[^']+')\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(readFileSync(p,"utf8"));assert.ok(match,"Unexpected package format");const pkg=JSON.parse(match[1]);assert.ok(Array.isArray(pkg.files));results.declared.extensionPackages.push({name,files:pkg.files.length});for(const path of pkg.files)checkPath("extension/"+name+"/"+path,name);}catch(e){results.declared.unresolved.push({path:p,scope:name,reason:String(e).slice(0,250)});}
}
results.errors.push(...results.originalGit.unresolved.map(x=>x.path+": "+x.reason));
results.errors.push(...results.declared.missing.map(x=>x.path+": missing from committed tree ("+x.scope+")"));
results.errors.push(...results.declared.unresolved.map(x=>x.path+": "+x.reason));
check(git("status","--porcelain","--untracked-files=no")==="","Tracked tree changed during acceptance");
mkdirSync("artifacts/v2-release-final",{recursive:true});
writeFileSync("artifacts/v2-release-final/committed-inventory.json",JSON.stringify(results,null,2)+"\n");
console.log("V2_COMMITTED_TREE_RESULT",JSON.stringify({head:results.head,tree:results.tree,locked:results.locked,originalGitFiles:results.originalGit.files,gitExact:results.originalGit.matched,gitApprovedExceptions:results.originalGit.approvedPublishedOrOwned.length,gitUnresolved:results.originalGit.unresolved.length,sourceDeclared:results.declared.source,assetDeclared:results.declared.assets,extensionPackages:results.declared.extensionPackages,missing:results.declared.missing.length,unresolved:results.declared.unresolved.length,errorCount:results.errors.length,firstErrors:results.errors.slice(0,50),releaseAuthorized:false}));
assert.equal(results.errors.length,0,"Unresolved committed source/assets: manual hold");

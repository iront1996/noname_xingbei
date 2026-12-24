#!/usr/bin/env node
// Read-only candidate resource classification. Network requests for assets are HEAD only.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from "node:fs";
import {join,extname,basename,dirname} from "node:path";
import {parseExtensionPackage,parseGameList} from "./v2-174-resource-declarations.mjs";
const RC="71d089d7c6a5e6e9fb9d65a04d427dfa7b4c79b1";
const BASE="caa9360ad9b575eb2bb5f23245c7a7e39525f13f";
const UP="f743f46788d01ff45c549f468d28e859316e5725",EXT="d3e8c4b8bbca6db89d4a8b57c2dfe7e7b20fb7cf";
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:64*1024*1024});
const json=p=>JSON.parse(readFileSync(p,"utf8"));
const head=git("rev-parse","HEAD").trim();
assert.equal(git("rev-parse","HEAD^").trim(),RC);
assert.equal(git("rev-parse","HEAD^{tree}").trim(),process.env.GITHUB_SHA?git("rev-parse",process.env.GITHUB_SHA+"^{tree}").trim():null);
const pub=json("ops/v2-official-publication.json");
const extNames=pub.bundledExtensions;
const readRef=(ref,p)=>git("show",ref+":"+p);
function tree(ref){
 const m=new Map();
 for(const line of git("ls-tree","-r","-z",ref).split("\0").filter(Boolean)){const a=/^([0-7]{6}) (blob|commit) ([0-9a-f]{40})\t(.+)$/.exec(line);assert.ok(a);m.set(a[4],{sha:a[3],mode:a[1],type:a[2]});}
 return m;
}
const originalCandidate=tree(RC),baseline=tree(BASE),local=tree("HEAD");
for(const [p,b] of originalCandidate)assert.deepEqual(local.get(p),b,"Diagnostic tree differs from sealed candidate: "+p);
function find(dir,name){const out=[];for(const e of readdirSync(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())out.push(...find(p,name));else if(e.isFile()&&e.name===name)out.push(p);}return out;}
const previous=find("/tmp/v2-prior-acceptance","committed-inventory.json");
assert.equal(previous.length,1);
const old=json(previous[0]);
assert.equal(old.head,RC);assert.equal(old.declared.missing.length,188);assert.equal(old.declared.unresolved.length,9);
function declared(ref,tree){const out=[],packages=[],errors=[];const add=(p,scope)=>out.push({path:p,scope});
 for(const [p,n] of [["game/source.js","noname_source_list"],["game/asset.js","noname_asset_list"]])for(const v of parseGameList(readRef(ref,p),n))add(v,p);
 for(const name of extNames){const p="extension/"+name+"/package.js";if(!tree.has(p)){errors.push({path:p,scope:name,reason:"no tracked manifest"});continue;}
  try{const pkg=parseExtensionPackage(readRef(ref,p),p);packages.push({directory:name,registeredName:pkg.name,files:pkg.files.length,sha:tree.get(p).sha});for(const f of pkg.files)add("extension/"+name+"/"+f,name);}catch(e){errors.push({path:p,scope:name,reason:String(e)});}
 }
 return {out,packages,errors};
}
const now=declared(RC,originalCandidate),before=declared(BASE,baseline);
const key=r=>r.scope+"\0"+r.path;
const priorKeys=new Set(old.declared.missing.map(key));
const beforeKeys=new Set(before.out.map(key));
const missing=now.out.filter(x=>!originalCandidate.has(x.path));
const missingKeys=new Set(missing.map(key));
for(const r of old.declared.missing)assert.ok(missingKeys.has(key(r)),"Prior missing row was not retained: "+r.path);
const distinct=[...new Set(missing.map(r=>r.path))];
function validPath(p){assert.ok(p&&!p.startsWith("/")&&!p.includes("\\")&&!p.split("/").some(x=>x===".."||x==="."||!x)&&!/[?\u0000-\u001f#]/.test(p),"Unsafe resource path: "+p);}
for(const p of distinct)validPath(p);
async function api(repo,path){const r=await fetch("https://api.github.com/repos/"+repo+"/"+path,{redirect:"error",headers:{Accept:"application/vnd.github+json","User-Agent":"v2-read-only-asset-audit"},signal:AbortSignal.timeout(45000)});assert.equal(r.status,200,"Git metadata unavailable "+repo+"/"+path);return r.json();}
async function upstreamTree(repo,sha){const c=await api(repo,"git/commits/"+sha);assert.equal(c.sha,sha);const t=await api(repo,"git/trees/"+c.tree.sha+"?recursive=1");assert.equal(t.truncated,false);return new Map(t.tree.filter(x=>x.type==="blob").map(x=>[x.path,{sha:x.sha,size:x.size}]));}
const mainGit=await upstreamTree("RancherJie/noname_xingbei",UP);
const extGit=await upstreamTree("RancherJie/noname_xingbei_extension",EXT);
const site=pub.originalWebsite;
assert.equal(site,"https://rancherjie.github.io/noname_xingbei/");
const enc=p=>p.split("/").map(encodeURIComponent).join("/");
async function headOnly(path){let last;for(let tries=0;tries<3;tries++){try{const r=await fetch(site+enc(path),{method:"HEAD",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(18000)});last={status:r.status,mime:r.headers.get("content-type"),bytes:r.headers.get("content-length"),etag:r.headers.get("etag")};if(r.status===429||r.status>=500){await new Promise(resolve=>setTimeout(resolve,750*(tries+1)));continue;}return last;}catch(e){last={status:0,error:String(e).slice(0,200)};await new Promise(resolve=>setTimeout(resolve,750*(tries+1)));}}return last;}
function alternatives(p){
 const suffix=extname(p).toLowerCase();if(![".jpg",".jpeg",".png",".webp",".avif"].includes(suffix))return [];
 const stem=p.slice(0,-suffix.length);
 return [".webp",".png",".jpg",".jpeg",".avif"].map(x=>stem+x).filter(x=>x!==p&&originalCandidate.has(x));
}
const probes=[...new Set([...distinct,...distinct.flatMap(alternatives)])];
let cursor=0;const heads=new Map();
await Promise.all(Array.from({length:5},async()=>{while(cursor<probes.length){const path=probes[cursor++];heads.set(path,await headOnly(path));}}));
// Search existing source for literal exact references (manifest strings excluded).
// This is evidence, not proof of dynamic reachability.
const texts=[];
for(const [p] of originalCandidate){if(!/^(?:game|character|card|extension|layout|mode|noname|theme)\//.test(p)||!/\.(?:js|mjs|ts|css|html)$/.test(p)||/(?:^|\/)(?:asset|source|package|info|updateAsset)\.(?:js|ts)$/.test(p))continue;
 try{const s=readRef(RC,p);if(s.length<8*1024*1024)texts.push([p,s]);}catch{}}
function references(p){
 const stem=basename(p),relative=p.startsWith("extension/")?p.split("/").slice(2).join("/"):p;
 const exact=[],relativeHits=[],baseHits=[];
 for(const [file,s] of texts){if(s.includes(p)){exact.push(file);continue;}if(relative!==p&&relative.includes("/")&&s.includes(relative)){relativeHits.push(file);continue;}if(stem.length>5&&(s.includes('"'+stem+'"')||s.includes("'"+stem+"'")))baseHits.push(file);}
 return {exact:exact.slice(0,10),relative:relativeHits.slice(0,10),basename:baseHits.slice(0,10)};
}
function gitSource(p){const m=mainGit.get(p),e=p.startsWith("extension/")?extGit.get(p.slice("extension/".length)):undefined;return {main:m??null,extension:e??null};}
const rows=missing.map(r=>{
 const {path:p,scope}=r,website=heads.get(p),git=gitSource(p),alts=alternatives(p).map(path=>({path,site:heads.get(path),blob:originalCandidate.get(path).sha})),refs=references(p),wasDeclared=beforeKeys.has(key(r)),wasPresent=baseline.has(p),isAudio=/\.(?:mp3|ogg|wav|flac|m4a|aac|opus|mp4|webm|mid|midi)$/i.test(p),isImage=/\.(?:jpg|jpeg|png|webp|avif|gif|svg)$/i.test(p),doc=/(?:^|\/)(?:README(?:\.md)?|LICENSE(?:\.md)?)$/i.test(p),dep=p.startsWith("node_modules/");
 let classification;
 if(website?.status===200)classification=isAudio?"published_media_rights_review":isImage?"published_exact_image":doc?"published_document":dep?"published_dependency_review":"published_exact_other_review";
 else if(website?.status===404){
  if(git.main||git.extension)classification=doc?"git_document_available":isAudio?"git_media_rights_review":"git_not_published_review";
  else if(alts.some(x=>x.site?.status===200))classification="original_404_alternative_present";
  else if(dep)classification="original_404_desktop_dependency";
  else if(doc)classification="original_404_document";
  else classification="original_404_unavailable";
 }else classification="source_unverified";
 return {...r,prior188:priorKeys.has(key(r)),previouslyDeclared:wasDeclared,baselinePresent:wasPresent,website,gitSource:git,alternatives:alts,references:refs,classification};
});
const counter=(arr,key)=>Object.fromEntries([...new Set(arr.map(x=>x[key]))].sort().map(k=>[k,arr.filter(x=>x[key]===k).length]));
const summary={candidate:RC,diagnostic:head,original:UP,extensionOriginal:EXT,priorMissing:188,priorUnresolved:9,priorRowsAccounted:old.declared.missing.filter(r=>missingKeys.has(key(r))).length,declaredReferences:now.out.length,missingRows:rows.length,uniqueMissingPaths:distinct.length,additionalMissingRows:rows.filter(x=>!x.prior188).length,packages:now.packages,packageErrors:now.errors,previousPackageErrors:before.errors,priorByClassification:counter(rows.filter(x=>x.prior188),"classification"),allByClassification:counter(rows,"classification"),baselineRelationship:{declaredBefore:rows.filter(x=>x.previouslyDeclared).length,notDeclaredBefore:rows.filter(x=>!x.previouslyDeclared).length,presentBefore:rows.filter(x=>x.baselinePresent).length},authority:"Official site HEAD metadata and exact pinned Git tree metadata only. No resource payload downloaded. 404 or alternate does not establish optionality or permission."};
mkdirSync("artifacts/v2-resource-audit",{recursive:true});
writeFileSync("artifacts/v2-resource-audit/resource-audit.json",JSON.stringify({summary,rows},null,2)+"\n");
writeFileSync("artifacts/v2-resource-audit/prior-188-classification.tsv",["path\tscope\tclassification\tpublic-status\tpreviously-declared\tbaseline-present\tgit-main\tgit-extension\talternatives",...rows.filter(x=>x.prior188).map(x=>[x.path,x.scope,x.classification,x.website?.status,x.previouslyDeclared,x.baselinePresent,x.gitSource.main?.sha||"",x.gitSource.extension?.sha||"",x.alternatives.map(a=>a.path).join(";")].join("\t"))].join("\n")+"\n");
console.log("V2_RESOURCE_AUDIT_SUMMARY",JSON.stringify(summary));
const groups={};for(const r of rows)(groups[r.classification]??=[]).push(r.path);
console.log("V2_RESOURCE_AUDIT_GROUPS",JSON.stringify(Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,[...new Set(v)].slice(0,100)]))));
assert.equal(now.errors.length,0,"Unparsed extension inventory remains");
assert.equal(now.packages.length,12);
assert.equal(git("status","--porcelain","--untracked-files=no").trim(),"");
console.log("V2_READ_ONLY_DIAGNOSTIC_COMPLETE_NO_RELEASE");

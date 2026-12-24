#!/usr/bin/env node
// Audio-free, metadata-only synchronization monitor. A review hold is not publication.
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {execFileSync} from "node:child_process";
const mediaSuffix=p=>/\.(?:mp3|ogg|oga|wav|wave|m4a|aac|flac|opus|mid|midi|weba|wma|aif|aiff|caf|amr|mpga|m4b|mp2|au|mp4|webm|m3u8|mov|mkv|avi|m4v|3gp|vob|flv|mpe?g)$/i.test(p);
export const isExcludedMedia=p=>mediaSuffix(p)||(/(^|\/)(?:audio|music|sounds?|voices?|bgm|sfx|voiceover|video)(?:\/|$)/i.test(p)&&!/^theme\/music\/.+\.(?:css|webp|avif|png|jpe?g|gif)$/i.test(p));
export function validatePath(p){assert.equal(typeof p,"string");assert.ok(p.length>0&&!p.startsWith("/")&&!p.includes("\\")&&!/[?#%\x00-\x1f]/.test(p)&&p.split("/").every(s=>s!==""&&s!=="."&&s!==".."),"Unsafe source path");return p;}
export function isEligiblePublicPath(p){try{validatePath(p);return !isExcludedMedia(p)&&/\.(?:js|mjs|cjs|ts|css|json|html|webp|avif|png|jpe?g|gif)$/i.test(p);}catch{return false;}}
export function mediaDelta(a,b){return changed(a,b).filter(x=>isExcludedMedia(x.path));}
function changed(a,b){return [...new Set([...a.keys(),...b.keys()])].sort().flatMap(path=>{const old=a.get(path)||null,next=b.get(path)||null;return JSON.stringify(old)===JSON.stringify(next)?[]:[{path,old,next}];});}
export function classifyDelta(a,b){const all=changed(a,b);return {excluded:all.filter(x=>isExcludedMedia(x.path)),review:all.filter(x=>!isExcludedMedia(x.path))};}
export function assertNoMediaDelta(a,b){assert.deepEqual(mediaDelta(a,b),[],"V2 excluded media changed");}
export const gitTree=ref=>new Map(execFileSync("git",["ls-tree","-r","-z",ref],{encoding:"utf8",maxBuffer:64*1024*1024}).split("\0").filter(Boolean).map(s=>{const m=/^([0-7]{6}) (blob|commit) ([0-9a-f]{40})\t([\s\S]+)$/.exec(s);assert.ok(m);return [m[4],{mode:m[1],type:m[2],sha:m[3]}];}));
const cfg=()=>JSON.parse(readFileSync("ops/v2-gameplay-sync-policy.json","utf8"));
const sha=s=>typeof s==="string"&&/^[0-9a-f]{40}$/.test(s);
async function api(repo,endpoint){
 assert.ok(["RancherJie/noname_xingbei","RancherJie/noname_xingbei_extension"].includes(repo));
 assert.match(endpoint,/^(?:git\/commits\/[0-9a-f]{40}|git\/trees\/[0-9a-f]{40}\?recursive=1)$/);
 const url="https://api.github.com/repos/"+repo+"/"+endpoint;
 const headers={"Accept":"application/vnd.github+json","User-Agent":"v2-gameplay-metadata-review"};
 if(process.env.V2_API_TOKEN)headers.Authorization="Bearer "+process.env.V2_API_TOKEN;
 const r=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000),headers});
 assert.equal(r.status,200,"Original Git metadata unavailable (rate remaining "+(r.headers.get("x-ratelimit-remaining")??"unknown")+")");return r.json();
}
export async function upstreamTree(repo,commit){
 assert.ok(sha(commit));const c=await api(repo,"git/commits/"+commit);assert.equal(c.sha,commit);assert.ok(sha(c.tree.sha));
 const t=await api(repo,"git/trees/"+c.tree.sha+"?recursive=1");assert.equal(t.sha,c.tree.sha);assert.equal(t.truncated,false);
 const map=new Map();for(const x of t.tree){if(x.type==="tree")continue;validatePath(x.path);assert.ok(sha(x.sha)&&!map.has(x.path));map.set(x.path,{mode:x.mode,type:x.type,sha:x.sha});}return map;
}
async function plan(main,ext){
 const c=cfg();assert.ok(sha(main)&&sha(ext));
 const report={mode:"READ_ONLY_AUDIO_FREE_SYNC_PLAN",pins:{main:c.upstream.mainPin,extension:c.upstream.extensionPin},latest:{main,extension:ext},excluded:[],review:[],errors:[],releaseAuthorized:false};
 try{
  for(const [repo,old,latest] of [[c.upstream.main,c.upstream.mainPin,main],[c.upstream.extension,c.upstream.extensionPin,ext]]){
   // A matched immutable commit SHA needs no repeated API inventory request.
   if(old===latest)continue;
   const a=await upstreamTree(repo,old),b=await upstreamTree(repo,latest);const d=classifyDelta(a,b);
   for(const key of ["excluded","review"])report[key].push(...d[key].map(x=>({...x,repo})));
  }
  report.result=report.review.length?"NON_AUDIO_CHANGE_REVIEW_REQUIRED":"NO_GIT_GAMEPLAY_DELTA";
 }catch(e){report.errors.push(String(e).slice(0,500));report.result="SOURCE_UNVERIFIED_HOLD";}
 mkdirSync("artifacts/v2-gameplay-auto",{recursive:true});writeFileSync("artifacts/v2-gameplay-auto/plan.json",JSON.stringify(report,null,2)+"\n");
 console.log("V2_GAMEPLAY_AUTO_PLAN",JSON.stringify({result:report.result,excluded:report.excluded.length,review:report.review.length,errors:report.errors,releaseAuthorized:false}));
 if(report.errors.length||report.review.length)process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [cmd,a,b]=process.argv.slice(2);if(cmd==="plan")await plan(a,b);else if(cmd==="guard"){assert.ok(sha(a)&&sha(b));assertNoMediaDelta(gitTree(a),gitTree(b));console.log("V2_AUDIO_ZERO_DIFF_PASS");}else throw Error("Unknown policy command");
}

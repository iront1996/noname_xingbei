#!/usr/bin/env node
// Review-only source and non-audio staging, no ref writes and no release approval.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {dirname} from "node:path";
import {createHash} from "node:crypto";
import {expectedXingBeiInitOverlay} from "./v2-xingbei-init-overlay.mjs";
const m=JSON.parse(readFileSync("ops/v2-174-approved-review-inventory.json","utf8"));
const ext=JSON.parse(readFileSync("ops/v2-174-extension-review.json","utf8"));
const comics=JSON.parse(readFileSync("ops/v2-174-comics-review.json","utf8"));
const git=(...a)=>execFileSync("git",a,{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
const hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(m.upstream,"f743f46788d01ff45c549f468d28e859316e5725");
assert.equal(m.referenceRun,51541692012);
assert.equal(m.source.length,41);assert.equal(m.comics.length,28);
assert.deepEqual(m.comics.map(x=>x.path).sort(),[...comics.images].sort());
const base=readFileSync("mode/xingBei.js","utf8");
const original=execFileSync("git",["show","645667f0e661cc312702410f3fdf85919c25147a:mode/xingBei.js"]);
assert.equal(base,expectedXingBeiInitOverlay(original));
const sourceURL="https://rancherjie.github.io/noname_xingbei/";
assert.equal(ext.officialSite,sourceURL);
assert.equal(ext.files.length,201);
const prefix="extension/百年战争·纷争/";
assert.equal(ext.extension,"百年战争·纷争");
const voice=ext.files.filter(p=>p.endsWith(".mp3"));
assert.equal(voice.length,151);
const images=ext.files.filter(p=>/^(?:bnzz|mark_bnzz)_[A-Za-z0-9_]+\.webp$/.test(p));
assert.equal(images.length,46);
const tasks=[...m.source,...m.comics,...images.map(p=>({path:prefix+p,sha256:null})),{path:"extension/十周年-噩梦人机/image/splash/xieLing.webp",sha256:null}];
assert.equal(new Set(tasks.map(x=>x.path)).size,tasks.length);
const records=[];
async function acquire(task){
 const p=task.path;
 assert.ok(!p.includes("..")&&!p.includes("\\")&&!p.startsWith("/"));
 assert.match(p, /^(?:character\/[A-Za-z0-9_]+\.js|game\/[A-Za-z0-9_-]+\.js|layout\/mode\/[A-Za-z0-9_-]+\.css|mode\/[A-Za-z0-9_-]+\.js|noname\/[A-Za-z0-9_/.:-]+\.js|image\/comics\/[a-z0-9-]+\.webp|extension\/[^/]+\/(?:extension\.js|package\.js|info\.json|starry\.css|(?:bnzz|mark_bnzz)_[A-Za-z0-9_]+\.webp|image\/splash\/xieLing\.webp))$/);
 assert.ok(p!=="mode/xingBei.js"&&!/\.(mp3|ogg|wav|flac|m4a|mp4|webm)$/i.test(p),"No audio or video acquisition");
 const url=sourceURL+p.split("/").map(encodeURIComponent).join("/")+"?v2_review="+m.upstream.slice(0,12);
 const r=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(45000)});
 assert.equal(r.status,200,"Source not available "+p);
 const type=r.headers.get("content-type")||"";
 assert.match(type,p.endsWith(".webp")?/^image\/webp\b/i:p.endsWith(".css")?/^text\/css\b/i:p.endsWith(".json")?/^(?:application\/json|text\/plain)\b/i:/^(?:text|application)\/(?:x-)?javascript\b/i,"Unexpected source MIME "+p);
 const body=Buffer.from(await r.arrayBuffer());
 assert.ok(body.length>0&&body.length<=30*1024*1024,"Invalid source size "+p);
 const actual=hash(body);
 if(task.sha256)assert.equal(actual,task.sha256,"Previous reviewed publication changed "+p);
 if(p.endsWith(".webp")){assert.equal(body.toString("ascii",0,4),"RIFF");assert.equal(body.toString("ascii",8,12),"WEBP");}
 else {const content=new TextDecoder("utf-8",{fatal:true}).decode(body);assert.ok(!/^\s*<(?:!doctype|html)/i.test(content));if(p.endsWith(".json"))JSON.parse(content);}
 mkdirSync(dirname(p),{recursive:true});writeFileSync(p,body);
 if(p.endsWith(".js"))execFileSync(process.execPath,["--check",p],{stdio:"inherit"});
 records.push({path:p,sha256:actual,previouslyPinned:!!task.sha256,bytes:body.length});
}
let cursor=0;
await Promise.all(Array.from({length:5},async()=>{while(cursor<tasks.length){const item=tasks[cursor++];await acquire(item);}}));
assert.equal(records.length,tasks.length);
assert.equal(readFileSync("mode/xingBei.js","utf8"),base);
const pkgText=readFileSync(prefix+"package.js","utf8");
const pkgMatch=/^\s*extension\[(?:"百年战争·纷争"|'百年战争·纷争')\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(pkgText);
assert.ok(pkgMatch,"Unexpected package format");
assert.deepEqual(JSON.parse(pkgMatch[1]).files.sort(),[...ext.files].sort(),"New extension public inventory drift");
assert.match(readFileSync("noname/init/index.js","utf8"),/\{\s*name:\s*["']百年战争·纷争["']\s*,\s*enabled:\s*false\s*\}/);
for(const {path} of records){
 const blob=git("hash-object","-w","--",path);
 git("update-index","--add","--cacheinfo","100644,"+blob+","+path);
}
git("config","user.name","V2 isolated compatibility review");
git("config","user.email","v2-review@users.noreply.github.com");
git("commit","-m","review(v2): staged 1.7.4 source and non-audio resources, NOT a release candidate");
execFileSync(process.execPath,["tools/sync-image-manifest.mjs","--write"],{stdio:"inherit"});
git("add","--","game/preload-manifest.json");
if(git("diff","--cached","--name-only"))git("commit","-m","review(v2): image manifest for isolated non-audio review");
mkdirSync("artifacts/v2-approved-staging",{recursive:true});
writeFileSync("artifacts/v2-approved-staging/source-review.json",JSON.stringify({referenceRun:m.referenceRun,upstream:m.upstream,records:records.sort((a,b)=>a.path.localeCompare(b.path)),omittedAudio:voice.map(p=>prefix+p),note:"Only previously reviewed changed source, required comics and declared image files. No external music or audio fetched. No full publication or all-file parity verdict; release is blocked."},null,2));
console.log("V2_APPROVED_STAGE_RESULT",JSON.stringify({source:m.source.length,comics:m.comics.length,newExtensionImages:images.length,otherImage:1,omittedAudio:voice.length,releaseBlocked:true,localHead:git("rev-parse","HEAD")}));

#!/usr/bin/env node
// Verify exactly the official extension's separately declared spoken character action/skill voice assets.
// No music, background audio, generic audio inventory, audio bundles, redirects or playback.
// Never publish binary payloads, only return measured hashes in an evidence artifact.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const dir="artifacts/v2-fifth-resource";mkdirSync(dir,{recursive:true});
const manifestFile="tests/v2-fifth-official-voice-manifest.json";
const bytes=readFileSync(manifestFile), manifest=JSON.parse(bytes);
const declared=JSON.parse(readFileSync("ops/v2-174-extension-review.json","utf8"));
const prefix="extension/百年战争·纷争/";
const hash=b=>createHash("sha256").update(b).digest("hex");
const result={sourceCommit:"d3e8c4b8bbca6db89d4a8b57c2dfe7e7b20fb7cf",manifestBlob:"e9e4c369679165c81d5db6f20b148a1bd051b98b",voices:[],images:[],failures:[]};
try{
 assert.equal(execFileSync("git",["hash-object",manifestFile],{encoding:"utf8"}).trim(),result.manifestBlob,"Pinned Git manifest byte mismatch");
 assert.equal(manifest.format,2);assert.equal(manifest.files.length,151);assert.equal(manifest.assets.length,46);
 assert.deepEqual(manifest.files.map(x=>x.path).sort(),declared.files.filter(p=>p.endsWith(".mp3")).sort());
 assert.deepEqual(manifest.assets.map(x=>x.path).sort(),declared.files.filter(p=>/\.webp$/.test(p)).sort());
 for(const x of [...manifest.files,...manifest.assets]){assert.ok(Number.isInteger(x.size)&&x.size>0&&x.size<2*1024*1024);assert.match(x.sha256,/^[0-9a-f]{64}$/);}
 for(const x of manifest.assets){assert.match(x.path,/^(?:bnzz|mark_bnzz)_[A-Za-z0-9_]+\.webp$/);const b=readFileSync(prefix+x.path);const row={path:x.path,expectedHash:x.sha256,actualHash:hash(b),expectedSize:x.size,actualSize:b.length};row.pass=row.actualHash===row.expectedHash&&row.actualSize===row.expectedSize;result.images.push(row);if(!row.pass)result.failures.push({path:x.path,reason:"Image bytes differ from pinned manifest"});}
 for(const x of manifest.files)assert.match(x.path,/^audio\/(?:action\/[A-Za-z0-9_]+\/(?:gouMai|heCheng|tiLian)|skill\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+)\.mp3$/);
 let cursor=0;
 await Promise.all(Array.from({length:6},async()=>{while(cursor<manifest.files.length){
  const x=manifest.files[cursor++];const row={path:x.path,expectedHash:x.sha256,expectedSize:x.size,pass:false};
  try{const url="https://rancherjie.github.io/noname_xingbei/"+(prefix+x.path).split("/").map(encodeURIComponent).join("/")+"?v2voice="+result.sourceCommit.slice(0,12);
   const r=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)});assert.equal(r.status,200);assert.match(r.headers.get("content-type")||"",/^audio\/(?:mpeg|mp3)\b|^application\/octet-stream\b/i);
   const b=Buffer.from(await r.arrayBuffer());row.actualSize=b.length;row.actualHash=hash(b);assert.equal(row.actualSize,x.size);assert.equal(row.actualHash,x.sha256);row.pass=true;
   // These bytes are verified spoken character voice resource files from the original
   // extension manifest. Keep them only in the isolated staged filesystem.
   const dest=prefix+x.path;mkdirSync(dest.slice(0,dest.lastIndexOf("/")),{recursive:true});writeFileSync(dest,b);
  }catch(e){row.error=String(e).slice(0,250);result.failures.push({path:x.path,reason:row.error});}
  result.voices.push(row);
 }}));
}catch(e){result.failures.push({reason:String(e)});}
result.voices.sort((a,b)=>a.path.localeCompare(b.path));result.images.sort((a,b)=>a.path.localeCompare(b.path));
writeFileSync(dir+"/results.json",JSON.stringify(result,null,2));
console.log("V2_FIFTH_RESOURCE_RESULT",JSON.stringify({voicesVerified:result.voices.filter(r=>r.pass).length,imagesVerified:result.images.filter(r=>r.pass).length,failures:result.failures}));
assert.equal(result.voices.filter(x=>x.pass).length,151);assert.equal(result.images.filter(x=>x.pass).length,46);assert.equal(result.failures.length,0);

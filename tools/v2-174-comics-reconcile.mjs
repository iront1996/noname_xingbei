#!/usr/bin/env node
// Review-only migration after unchanged, pinned V2 inheritance.
// Never infer missing upstream source or write remote refs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
const read=p=>readFileSync(p,"utf8");
const git=(...a)=>execFileSync("git",a,{encoding:"utf8"}).trim();
const m=JSON.parse(read("ops/v2-174-comics-review.json"));
assert.equal(process.env.V2_SYNC_DISPOSABLE,"1");
assert.equal(m.officialWebsite,"https://rancherjie.github.io/noname_xingbei/");
assert.match(git("branch","--show-current"),/^v2-sync-candidate-f743f46788d0-20[0-9]{8}$/);
assert.equal(git("status","--porcelain"),"");
assert.equal(JSON.parse(read("ops/v2-sync-state.json")).upstream.sha,m.upstream);
assert.equal(m.images.length,28);
assert.equal(new Set(m.images).size,28);
for(const p of m.existingGitOverlays) assert.equal(git("cat-file","-t",m.upstream+":"+p),"blob");
for(const p of m.publishedOnly){
  assert.ok(!existsSync(p),"Unexpected existing public-only path: "+p);
  assert.ok(!git("ls-tree","--name-only",m.upstream,"--",p),"Public-only source entered Git; review required: "+p);
}
const paths=[...m.existingGitOverlays,...m.publishedOnly,...m.images];
const sha=b=>createHash("sha256").update(b).digest("hex");
const report=[];
for(const path of paths){
  assert.ok(/^(?:game\/(?:config|package)\.js|noname\/init\/onload\/default-splash\.js|mode\/comics\.js|layout\/mode\/comics\.css|image\/comics\/[a-z0-9-]+\.webp)$/.test(path),"Unapproved path: "+path);
  const url=m.officialWebsite+path+"?v2_review="+m.upstream.slice(0,12);
  let bytes,last;
  for(let i=0;i<3;i++){
    try{
      const res=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(45000)});
      assert.equal(res.status,200,"Required original resource unavailable: "+path);
      assert.equal(res.url,url);
      const type=res.headers.get("content-type")||"";
      assert.ok(path.endsWith(".webp")?/^image\/webp\b/i.test(type):path.endsWith(".css")?/^text\/css\b/i.test(type):/^(?:text|application)\/(?:x-)?javascript\b/i.test(type),"Unexpected MIME "+path+" "+type);
      const b=Buffer.from(await res.arrayBuffer());
      assert.ok(b.length>0&&b.length<=30*1024*1024,"Invalid asset size "+path);
      if(path.endsWith(".webp")){
        assert.equal(b.toString("ascii",0,4),"RIFF");
        assert.equal(b.toString("ascii",8,12),"WEBP");
      }else{
        const s=new TextDecoder("utf-8",{fatal:true}).decode(b);
        assert.ok(!/^\s*<(?:!doctype|html)/i.test(s),"HTML masquerading as source "+path);
      }
      bytes=b;break;
    }catch(e){last=e;}
  }
  if(!bytes)throw last;
  const before=existsSync(path)?sha(readFileSync(path)):null;
  mkdirSync(dirname(path),{recursive:true});writeFileSync(path,bytes);
  const entry={path,source:m.officialWebsite+path,sha256:sha(bytes),previousSha256:before,bytes:bytes.length,risk:path.endsWith(".webp")?"static-image":"manual-source-review"};
  report.push(entry);console.log("V2_174_OFFICIAL_BYTES",JSON.stringify(entry));
}
const sorted=a=>[...a].sort();
const moduleImages=[...read("mode/comics.js").matchAll(/\bimage\s*:\s*["']([a-z0-9-]+\.webp)["']/g)].map(x=>"image/comics/"+x[1]);
assert.deepEqual(sorted(moduleImages),sorted(m.images.filter(p=>!p.endsWith("/cover.webp"))),"Module chapter inventory changed; stop for review");
const assetImages=[...read("game/asset.js").matchAll(/["'](image\/comics\/[^"']+)["']/g)].map(x=>x[1]);
assert.deepEqual(sorted(assetImages),sorted(m.images),"Public asset inventory changed; stop for review");
for(const p of m.publishedOnly)assert.ok(read("game/source.js").includes(p),"Official source manifest missing "+p);
assert.ok(read("game/config.js").includes("'comics'"));
assert.ok(read("game/package.js").includes("星杯小漫画"));
assert.ok(read("noname/init/onload/default-splash.js").includes("image/comics/cover.webp"));
const manifestPath="ops/v2-official-publication.json";
const pub=JSON.parse(read(manifestPath));
assert.equal(pub.schemaVersion,1);assert.equal(pub.originalWebsite,m.officialWebsite);
assert.deepEqual(sorted(pub.publishedOnlyFiles),["layout/mode/tutorial.css","mode/tutorial-scene.js"]);
assert.ok(!pub.requiredPublishedImages);
pub.publishedTextOverlays=sorted([...new Set([...pub.publishedTextOverlays,...m.existingGitOverlays,...m.publishedOnly])]);
pub.publishedOnlyFiles=sorted([...pub.publishedOnlyFiles,...m.publishedOnly]);
pub.requiredPublishedImages=sorted(m.images);
pub.policy.note+=" Explicitly reviewed public-only comics source and its exact required WebP inventory are also review-gated; missing or new comic dependencies fail closed.";
writeFileSync(manifestPath,JSON.stringify(pub,null,2)+"\n");
for(const migration of m.migrations){
 assert.ok(["tools/v2-upstream-sync.mjs","tools/v2-published-release-sync.mjs"].includes(migration.file));
 let s=read(migration.file);
 for(const [old,next] of migration.replacements){
  assert.equal(s.split(old).length,2,"Migration anchor changed "+migration.file);
  s=s.replace(old,()=>next);
 }
 writeFileSync(migration.file,s);
}
const docs="ops/v2-safe-auto-sync.md";
writeFileSync(docs,read(docs)+"\n## Review-gated 1.7.4 comics inventory and permanent recovery baseline\n\nThe official public comics module and stylesheet are public-only source. The three Git-backed configuration/splash overlays and the exact approved cover and chapter inventory are mandatory official bytes. Unknown comics paths, unavailable required bytes or manifest drift fail closed. Source changes always remain manual-review gated.\n\nPermanent V2 pre-update baseline: backup/v2-before-update-20261224-caa9360ad9b5; commit caa9360ad9b575eb2bb5f23245c7a7e39525f13f; tree 28507d965aeb7b3ad1e17ef8016d28137f1ae0e0. Never update, rename, delete or force this ref. This review workflow does not release production.\n");
mkdirSync("/tmp/v2-174-review",{recursive:true});
writeFileSync("/tmp/v2-174-review/comics-provenance.json",JSON.stringify({upstream:m.upstream,entries:report},null,2));
console.log("V2_174_COMICS_PROVENANCE_READY",JSON.stringify({sources:5,images:m.images.length}));

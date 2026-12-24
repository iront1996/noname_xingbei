#!/usr/bin/env node
import assert from "node:assert/strict";
import {classifyDelta,assertNoMediaDelta,isExcludedMedia,isEligiblePublicPath,validatePath} from "../tools/v2-gameplay-sync-policy.mjs";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
const x=n=>({mode:"100644",type:"blob",sha:String(n).padStart(40,"0")});
const base=new Map([["audio/bg.mp3",x(1)],["extension/e/audio/clip.ogg",x(2)],["mode/xingBei.js",x(3)]]);
const added=new Map(base);added.set("extension/e/VoIcE/new.WAV",x(4));added.set("audio/bg.mp3",x(5));added.delete("extension/e/audio/clip.ogg");
const d=classifyDelta(base,added);assert.equal(d.excluded.length,3);assert.equal(d.review.length,0);assert.throws(()=>assertNoMediaDelta(base,added));
const clean=new Map(base);clean.set("mode/xingBei.js",x(4));assert.equal(classifyDelta(base,clean).review.length,1);assertNoMediaDelta(base,clean);
for(const p of ["audio/a.mp3","extension/e/audio/a.js","extension/e/voice/a","foo.M4A","foo.OPUS","foo.webm","music/foo.ogg","extension/e/sounds/a.WAV","a.midi","a.flac"]) {assert.ok(isExcludedMedia(p),p);assert.equal(isEligiblePublicPath(p),false,p);}
assert.ok(isExcludedMedia("theme/music/a.mp3"));assert.ok(!isExcludedMedia("theme/music/style.css"));assert.ok(isEligiblePublicPath("theme/music/style.css"));assert.ok(isEligiblePublicPath("theme/music/wood3.webp"));
for(const p of ["game/update.js","extension/e/package.js","character/a.js","image/card/a.webp","noname/a.ts"]) assert.ok(isEligiblePublicPath(p),p);
for(const p of ["../audio/a.mp3","https://x.test/a.js","foo/%2e%2e/a.js","/game/a.js","x\\audio/a.js","foo/a.js?x","foo/a.js#x"]) {assert.equal(isEligiblePublicPath(p),false,p);assert.throws(()=>validatePath(p));}
for(const f of ["tools/v2-upstream-sync.mjs","tools/v2-published-release-sync.mjs"]){const args=f.includes("upstream")?["--prepare","a".repeat(40)]:["--sync","a".repeat(40),"a".repeat(40)];const r=spawnSync(process.execPath,[f,...args],{encoding:"utf8"});assert.notEqual(r.status,0);assert.match(r.stderr,/disabled by V2 gameplay-only policy/);}
const workflow=readFileSync(".github/workflows/v2-upstream-controlled-auto-sync.yml","utf8");
assert.ok(/contents: read/.test(workflow));assert.ok(!/\bgit (?:push|fetch|reset)\b/.test(workflow));
console.log("V2_GAMEPLAY_SYNC_POLICY_PASS",{audioAddModifyDelete:true,nonAudioReview:true,unsafePathsRejected:true,legacyWriteDenied:true,readOnlyWorkflow:true});

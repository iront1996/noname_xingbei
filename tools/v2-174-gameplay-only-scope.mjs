#!/usr/bin/env node
// Read-only Git tree scope guard. Never accesses the contents of audio blobs.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const p=JSON.parse(readFileSync("ops/v2-174-gameplay-only-scope-20261225.json","utf8"));
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:64*1024*1024}).trim();
function tree(ref){
 const raw=execFileSync("git",["ls-tree","-r","-z",ref],{encoding:"utf8",maxBuffer:64*1024*1024});
 const m=new Map();
 for(const line of raw.split("\0").filter(Boolean)){
   const row=/^([0-7]{6}) (blob|commit) ([0-9a-f]{40})\t([\s\S]+)$/.exec(line);
   assert.ok(row);assert.ok(!m.has(row[4]));m.set(row[4],{mode:row[1],type:row[2],sha:row[3]});
 }return m;
}
const isAudio=path=>/(^|\/)(?:audio|music|sounds?|voices?|bgm)(?:\/|$)|\.(?:mp3|ogg|oga|wav|m4a|aac|flac|opus|mid|midi|weba|wma|aif|aiff|caf|amr|mpga|m4b|mp2|au)$/i.test(path);
const id=v=>v?JSON.stringify(v):null;
const delta=(a,b)=>[...new Set([...a.keys(),...b.keys()])].filter(k=>id(a.get(k))!==id(b.get(k))).sort();
const head=git("rev-parse","HEAD"),headTree=git("rev-parse","HEAD^{tree}");
const r={head,tree:headTree,baseline:p.baseline,parent:p.parent,releaseAuthorized:false,errors:[],audioDelta:[],parentDelta:[],nonAudioHolds:[]};
try{
 assert.equal(head,process.env.GITHUB_SHA);assert.equal(process.env.GITHUB_REF_NAME,p.branch);
 assert.equal(git("rev-parse","HEAD^"),p.parent);
 assert.equal(git("rev-parse",p.parent+"^{tree}"),p.parentTree);
 assert.equal(git("rev-parse",p.baseline+"^{tree}"),p.baselineTree);
 for(const ref of ["refs/remotes/origin/feature/image-preload-cache","refs/remotes/origin/backup/v2-before-update-20261224-caa9360ad9b5"]){
  assert.equal(git("rev-parse",ref),p.baseline);assert.equal(git("rev-parse",ref+"^{tree}"),p.baselineTree);
 }
 const b=tree(p.baseline),prev=tree(p.parent),c=tree("HEAD");
 r.audioBaselineCount=[...b.keys()].filter(isAudio).length;r.audioCandidateCount=[...c.keys()].filter(isAudio).length;
 r.audioDelta=delta(b,c).filter(isAudio);
 r.parentDelta=delta(prev,c);
 const omit=p.removedCandidateOnlyAudio;
 assert.equal(omit.length,134);assert.equal(new Set(omit.map(x=>x.path)).size,134);
 for(const x of omit){assert.ok(isAudio(x.path));assert.equal(prev.get(x.path)?.sha,x.blob);assert.equal(b.has(x.path),false);assert.equal(c.has(x.path),false);}
 assert.deepEqual(r.parentDelta,[...omit.map(x=>x.path),...p.reviewFiles].sort(),"Only enumerated audio deletions and scope-review files may differ from already reviewed parent");
 for(const path of p.reviewFiles){assert.ok(!prev.has(path)&&c.has(path));}
 const l=JSON.parse(readFileSync(p.previousAudioLedger.path,"utf8"));
 assert.equal(c.get(p.previousAudioLedger.path)?.sha,p.previousAudioLedger.blob);
 assert.equal(l.items.length,p.previousAudioLedger.total);
 r.audioLedgerPresent=l.items.filter(x=>c.has(x.path)).map(x=>x.path);
 assert.deepEqual(r.audioLedgerPresent,[],"Previously rights-pending new audio still present");
 const holds=[...p.nonAudioHolds.theme,p.nonAudioHolds.duplicate];
 r.nonAudioHolds=holds.map(x=>({path:x.path,previous:prev.has(x.path),baseline:b.has(x.path),candidate:c.has(x.path),decision:x.decision}));
 assert.deepEqual(r.audioDelta,[],"Excluded media differs from the formal V2 baseline; STOP");
 r.result="AUDIO_SCOPE_PASS";r.releaseGate="HOLD_NON_AUDIO_AND_EXPLICIT_USER_APPROVAL";
}catch(e){r.errors.push(String(e).slice(0,4000));r.result="FAIL_CLOSED";}
mkdirSync("artifacts/v2-gameplay-scope",{recursive:true});writeFileSync("artifacts/v2-gameplay-scope/result.json",JSON.stringify(r,null,2)+"\n");
console.log("V2_GAMEPLAY_SCOPE_RESULT",JSON.stringify({head:r.head,tree:r.tree,result:r.result,baselineAudio:r.audioBaselineCount,candidateAudio:r.audioCandidateCount,audioDelta:r.audioDelta,changedFromParent:r.parentDelta.length,ledgerPresent:r.audioLedgerPresent?.length,nonAudioHolds:r.nonAudioHolds,releaseGate:r.releaseGate,errors:r.errors}));
assert.equal(r.errors.length,0);

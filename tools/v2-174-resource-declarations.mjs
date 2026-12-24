#!/usr/bin/env node
// Static declaration reader. Accept only literal string entries in files arrays.
// No executing or evaluating package scripts.
import assert from "node:assert/strict";
export function parseExtensionPackage(source,path){
 const outer=/^\s*extension\s*\[\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)')\s*\]\s*=\s*\{/.exec(source);
 assert.ok(outer,"Unexpected extension package wrapper: "+path);
 const fields=[...source.matchAll(/(?:^|\n)\s*(?:"files"|'files'|files)\s*:\s*\[/g)];
 assert.equal(fields.length,1,"Expected exactly one literal files array: "+path);
 let pos=fields[0].index+fields[0][0].length;
 const skip=()=>{while(/\s/.test(source[pos]||"")&&pos<source.length)pos++;};
 const files=[];let expectString=true;
 while(pos<source.length){
  skip();
  if(source[pos]==="]"){pos++;break;}
  assert.ok(expectString,"Missing comma in literal package array: "+path);
  const m=/^(?:"([^"\\\r\n]*)"|'([^'\\\r\n]*)')/.exec(source.slice(pos));
  assert.ok(m,"Nonliteral or escaped entry in package array: "+path);
  files.push(m[1]??m[2]);pos+=m[0].length;skip();
  if(source[pos]===","){pos++;expectString=true;continue;}
  assert.equal(source[pos],"]","Unexpected package array expression: "+path);
  pos++;expectString=false;break;
 }
 assert.ok(files.length>0,"Empty package list: "+path);
 assert.equal(new Set(files).size,files.length,"Duplicate package paths: "+path);
 for(const p of files)assert.ok(p&&!p.startsWith("/")&&!p.includes("\\")&&!p.split("/").some(x=>x===".."||x==="."||!x)&&!/[?\u0000-\u001f#]/.test(p),"Unsafe package path: "+path);
 return {name:outer[1]??outer[2],files};
}
export function parseGameList(source,name){
 const re=new RegExp("window\\."+name+"\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*;");
 const match=re.exec(source);assert.ok(match,"Cannot locate declared list "+name);
 const lines=match[1].split("\n").filter(l=>!/^\s*\/\//.test(l));
 const values=lines.join("\n").match(/["'][^"'\n]+["']/g).map(s=>s.slice(1,-1));
 return values.filter(p=>!/^v[0-9.]+$/.test(p));
}

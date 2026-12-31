import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fingerprint, isVideo, makeCopy, allowedSession, ackOffset, safeCsv, validateMetadata, uploadVideo, listChannel, validWebsite } from "../lib/core.mjs";
import { nextRecord, validRecord, recordKey } from "../lib/store.mjs";
const file = (content,name="sample.mp4")=>Object.assign(new Blob([content],{type:"video/mp4"}),{name});
test("fingerprint is content-based, stable, and changes with file bytes",async()=>{
  assert.equal(await fingerprint(file("one")),await fingerprint(file("one","other.mp4")));
  assert.notEqual(await fingerprint(file("one")),await fingerprint(file("two")));
  assert.equal(isVideo(file("one")),true);assert.equal(isVideo(file("one","notes.txt")),false);
});
test("100 generated metadata pairs are unique and within YouTube limits",()=>{
  const titles=new Set(),descs=new Set();
  for(let i=0;i<100;i++){let q=makeCopy("choice_"+i+".mp4",i.toString(16).padStart(64,"0"),titles,descs);assert.equal(validateMetadata(q),"");assert.ok(!titles.has(q.title));assert.ok(!descs.has(q.description));titles.add(q.title);descs.add(q.description);}
  const p=makeCopy("character.mp4","abc",new Set(),new Set(),0,"Sample Studio","https://example.com/");assert.match(p.title,/Sample Studio/);assert.match(p.description,/https:\/\/example\.com\//);
  const r=makeCopy("character.mp4","abc",new Set([p.title]),new Set([p.description]),1,"Sample Studio","https://example.com/");assert.notEqual(r.title,p.title);
  assert.equal(validWebsite("javascript:alert(1)"),"");assert.equal(validWebsite("https://example.com"),"https://example.com/");
});
test("only trusted Google upload session URLs accepted; resume ranges verified",()=>{
  assert.ok(allowedSession("https://www.googleapis.com/upload/youtube/v3/videos?upload_id=synthetic"));
  assert.equal(allowedSession("https://www.googleapis.com.evil.invalid/upload/youtube/v3/videos?upload_id=synthetic"),null);
  assert.equal(allowedSession("https://www.googleapis.com:8443/upload/youtube/v3/videos?upload_id=synthetic"),null);
  assert.equal(ackOffset("bytes=0-49",100),50);assert.equal(ackOffset("bytes=0-99",100),null);assert.equal(ackOffset("bytes=10-50",100),null);
  assert.match(safeCsv("=1+1"),/^"'=/);
});
test("channel verification rejects ambiguous or invalid channel identities",async()=>{
  const id="UC"+"x".repeat(22);
  const accept=async()=>new Response(JSON.stringify({items:[{id,snippet:{title:"Example Channel"}}]}),{status:200});
  assert.deepEqual(await listChannel("mock-token",accept),{id,name:"Example Channel"});
  const bad=async()=>new Response(JSON.stringify({items:[{id},{id:"UC"+"y".repeat(22)}]}),{status:200});
  await assert.rejects(()=>listChannel("mock-token",bad),/exactly one/);
});
test("upload initializes only a safe session; sends per-file metadata and explicit disclosures",async()=>{
  const seen=[], session={token:"mock-token",expires:Date.now()+3600000}, q={file:file("bytes"),title:"Example",description:"Per-file description"};
  const result=await uploadVideo(q,{visibility:"unlisted",kids:false,synthetic:true},session,{fetcher:async(url,opts)=>{
    seen.push({url,opts});return new Response(null,{status:200,headers:{Location:"https://www.googleapis.com/upload/youtube/v3/videos?upload_id=mock"}});
  },onSending:()=>seen.push("sending"),put:async(url,f,token,offset)=>{seen.push({url,offset,token});return {status:201,text:'{"id":"abcdef12345"}'};}});
  assert.equal(result.id,"abcdef12345");assert.equal(seen[1],"sending");assert.equal(seen[2].offset,0);
  const payload=JSON.parse(seen[0].opts.body);assert.equal(payload.snippet.description,q.description);
  assert.deepEqual(payload.status,{privacyStatus:"unlisted",selfDeclaredMadeForKids:false,containsSyntheticMedia:true});
  await assert.rejects(()=>uploadVideo(q,{visibility:"public",kids:false,synthetic:false},session),/visibility/);
  await assert.rejects(()=>uploadVideo(q,{visibility:"private",kids:false,synthetic:false},{token:"mock",expires:0}),/expired/);
});
test("network failure resumes the same session after verified Range; no second initialization",async()=>{
 let init=0;const offsets=[];const q={file:file("1234567890"),title:"Synthetic Clip",description:"Sample"};
 await uploadVideo(q,{visibility:"private",kids:false,synthetic:false},{token:"mock",expires:Date.now()+3600000},{
  fetcher:async()=>{init++;return new Response(null,{status:200,headers:{Location:"https://www.googleapis.com/upload/youtube/v3/videos?upload_id=one"} });},
  sleep:async()=>{},put:async(url,file,token,offset,progress,probe)=>{offsets.push([url,offset,probe]);if(offsets.length===1)throw Error("network");if(probe)return {status:308,range:"bytes=0-4"};return {status:201,text:'{"id":"abcdef12345"}'};}
 });assert.equal(init,1);assert.equal(offsets.length,3);assert.equal(offsets[1][2],true);assert.equal(offsets[2][1],5);assert.equal(new Set(offsets.map(x=>x[0])).size,1);
});
test("untrusted upload session never receives bytes",async()=>{
 let sent=false;
 await assert.rejects(()=>uploadVideo({file:file("x"),title:"Test",description:""},{visibility:"unlisted",kids:false,synthetic:false},{token:"mock",expires:Date.now()+3600000},{fetcher:async()=>new Response(null,{status:200,headers:{Location:"https://example.invalid/session"}}),onSending:()=>{sent=true;}}),/valid upload session/);
 assert.equal(sent,false);
});
test("receipt lifecycle locks unknown results, guards attempts, expires old metadata",()=>{
 const now=new Date().toISOString(),channelId="UC"+"z".repeat(22),fp="c".repeat(64);
 const r={key:recordKey(channelId,fp),channelId,fingerprint:fp,attempt:"synthetic-attempt",title:"Synthetic title",filename:"sample.mp4",size:12,visibility:"unlisted",state:"reserved",createdAt:now,updatedAt:now};
 assert.equal(validRecord(r),true);assert.equal(nextRecord(r,"release","wrong"),r);assert.equal(nextRecord(r,"release",r.attempt),null);
 const review=nextRecord(r,"review",r.attempt);assert.equal(review.state,"review");assert.equal(nextRecord(review,"release",r.attempt),review);
 const uploaded=nextRecord(r,"uploaded",r.attempt,"abcde12345x");assert.equal(validRecord(uploaded),true);assert.equal(uploaded.state,"uploaded");
 assert.equal(validRecord({...r,updatedAt:"2000-01-01T00:00:00Z"}),false);
});
test("public entry starts in demo mode, contains no preconfigured credentials, and serves relative assets",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8"),app=await readFile(new URL("../app.mjs",import.meta.url),"utf8");
 assert.match(html,/DEMO MODE/);assert.match(html,/src="\.\/app\.mjs"/);assert.match(html,/href="\.\/style\.css"/);assert.match(html,/No|no credentials/);
 assert.match(app,/mode="demo"/);assert.match(app,/if\(mode==="demo"\)\{await simulate\(\);return;\}/);assert.doesNotMatch(app,/[0-9]{8,}-[a-z0-9_-]{15,}\.apps\.googleusercontent\.com/i);
});

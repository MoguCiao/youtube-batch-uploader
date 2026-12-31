import {SCOPES, MAX_FILES, CLIENT_ID, CHANNEL_ID, VIDEO_ID, isVideo, videoUrl, sizeText, safeCsv, validWebsite, fingerprint, makeCopy, validateMetadata, listChannel, uploadVideo} from "./lib/core.mjs";
import {getConfig,saveConfig,readRecords,reserve,transition,recordKey,removeAfterReview,clearData,importRecords} from "./lib/store.mjs";
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const n=document.createElement(tag); if(text!=null)n.textContent=text; if(cls)n.className=cls;return n; };
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let mode="demo", config={}, channel=null, session={token:"",expires:0}, records=[], queue=[], running=false, loading=false, stopping=false, storageReady=false;
let gsiPromise;
const demoRecords=[{filename:"sample_intro.mp4",title:"A New Beginning | Demo",channelId:"DEMO CHANNEL",visibility:"unlisted",state:"sample",videoId:"",createdAt:"",size:14*1024**2},{filename:"sample_story.mp4",title:"Choose Your Next Chapter | Demo",channelId:"DEMO CHANNEL",visibility:"unlisted",state:"sample",videoId:"",createdAt:"",size:23*1024**2}];
const validToken=()=>!!session.token&&Date.now()<session.expires-60000;
const statuses={ready:"Ready",duplicate:"Skipped · duplicate",locked:"Review before retry",uploading:"Uploading",uploaded:"Received",error:"Not uploaded",review:"Check Studio",sample:"Demo receipt",simulated:"Simulated"};
function notify(text,bad=false){$("message").textContent=text;$("message").classList.toggle("bad",bad);}
function updateControls(){
 const live=mode==="live", inactive=running||loading, available=!inactive&&storageReady, ready=queue.some(q=>q.state==="ready");
 $("demo-mode").disabled=inactive;$("live-mode").disabled=inactive;
 $("connect").disabled=!live||!available||!config.clientId;$("disconnect").disabled=!live||running||!session.token;
 $("save").disabled=!live||inactive||!storageReady;
 for(const id of ["client","brand","website"])$(id).disabled=!live||inactive;
 for(const id of ["folder","files"])$(id).disabled=!live||inactive||!storageReady;
 $("sample").hidden=live;$("sample").disabled=inactive;
 for(const id of ["visibility","kids","synthetic","confirm"])$(id).disabled=inactive;
 $("start").textContent=live?"Start batch upload":"Simulate upload";
 $("start").disabled=inactive||!ready||(live&&(!available||!validToken()||!channel||!$("confirm").checked||!$("kids").value||!$("synthetic").value));
 $("stop").disabled=!running||stopping;$("clear-queue").disabled=inactive||!queue.length;
 $("queue-count").textContent=queue.length+" VIDEO"+(queue.length===1?"":"S");
 $("copy-links").disabled=!live||!records.some(r=>r.state==="uploaded"&&videoUrl(r.videoId));
 $("export-csv").disabled=!records.length;
 $("export-history").disabled=!live||!records.length||inactive;
 $("import-history").disabled=!live||inactive||!storageReady;
 $("clear-data").disabled=!live||inactive||!storageReady;
}
function resetConfirmation(){$("confirm").checked=false;updateControls();}
function renderChannel(){
 const root=$("channel");root.replaceChildren();
 root.append(el("span","▶","channel-icon"));
 const labels=el("div");
 labels.append(el("strong",mode==="demo"?"Demo channel":channel?.name||"No channel connected"),el("small",mode==="demo"?"Illustrative channel · no credentials":channel?.id||"Connect your own Google account to verify its channel."));
 root.append(labels,el("span",mode==="demo"?"Demo":channel&&validToken()?"Verified":"Not connected","pill "+(mode==="demo"||channel&&validToken()?"good":"warn")));
}
function markDuplicates(){
 const found=new Map(records.map(r=>[recordKey(r.channelId,r.fingerprint),r]));
 for(const q of queue){
  if(!["ready","duplicate","locked"].includes(q.state))continue;
  const row=channel&&found.get(recordKey(channel.id,q.fp));
  q.state=row?(row.state==="uploaded"?"duplicate":"locked"):"ready";q.link=row&&row.state==="uploaded"?videoUrl(row.videoId):"";
 }
}
function regenerate(q){
 q.variation=(q.variation||0)+1;
 return makeCopy(q.name,q.fp,new Set(queue.map(x=>x.title)),new Set(queue.map(x=>x.description)),q.variation,config.brand,config.website);
}
function renderQueue(){
 const root=$("queue");root.replaceChildren();
 if(!queue.length){root.append(el("div","Import a folder to see video titles and descriptions here.","empty"));updateControls();return;}
 const t=el("table"),head=el("thead"),h=el("tr");["Video file","Editable title / description","Size","Status"].forEach(x=>h.append(el("th",x)));head.append(h);t.append(head);const body=el("tbody");
 for(const q of queue){
  const row=el("tr"),name=el("td",q.name,"asset");if(q.path!==q.name)name.append(el("small",q.path));const meta=el("td",null,"copycell"),line=el("div",null,"title-line"),title=el("input"),desc=el("textarea"),regen=el("button","⟳","icon");
  title.value=q.title;title.maxLength=100;title.setAttribute("aria-label","Title for "+q.name);desc.value=q.description;desc.rows=3;desc.maxLength=5000;desc.setAttribute("aria-label","Description for "+q.name);
  const locked=running||loading||q.state!=="ready";title.disabled=desc.disabled=regen.disabled=locked;regen.title="Regenerate title and description";regen.setAttribute("aria-label","Regenerate "+q.name);
  title.addEventListener("input",()=>{q.title=title.value;resetConfirmation();});desc.addEventListener("input",()=>{q.description=desc.value;resetConfirmation();});
  regen.addEventListener("click",()=>{const next=regenerate(q);q.title=title.value=next.title;q.description=desc.value=next.description;resetConfirmation();});
  line.append(title,regen);meta.append(line,desc);
  const state=el("td"),pill=el("span",statuses[q.state]||q.state,"pill "+(["uploaded","duplicate","simulated"].includes(q.state)?"good":["error","review","locked"].includes(q.state)?"warn":""));state.append(pill);
  if(q.state==="uploading"){const p=el("progress");p.max=100;p.value=q.progress||0;p.setAttribute("aria-label","Upload progress");q.progressNode=p;state.append(p);}
  if(q.link){const a=el("a","Open video");a.href=q.link;a.target="_blank";a.rel="noopener noreferrer";const small=el("small");small.append(a);state.append(small);}
  if(q.detail)state.append(el("small",q.detail));
  row.append(name,meta,el("td",sizeText(q.file.size)),state);body.append(row);
 }
 t.append(body);root.append(t);updateControls();
}
function renderHistory(){
 const root=$("history");root.replaceChildren();
 if(!records.length){root.append(el("div","No upload receipts yet.","empty"));updateControls();return;}
 const t=el("table"),head=el("thead"),h=el("tr");["File / title","Channel","Visibility","Status","Video link","Created"].forEach(x=>h.append(el("th",x)));head.append(h);t.append(head);
 const body=el("tbody");
 for(const r of records){
  const row=el("tr"),f=el("td",r.filename,"asset");f.append(el("small",r.title));const s=el("td"),status=el("span",statuses[r.state]||r.state,"pill "+(["uploaded","sample","simulated"].includes(r.state)?"good":"warn"));s.append(status);
  const c=el("td"),url=r.state==="uploaded"?videoUrl(r.videoId):"";
  if(url){const a=el("a",r.videoId);a.href=url;a.target="_blank";a.rel="noopener noreferrer";const b=el("button","⧉","icon");b.title="Copy video link";b.setAttribute("aria-label","Copy video link "+r.videoId);b.addEventListener("click",()=>copy(url));c.append(a," ",b);}else c.textContent=mode==="demo"?"Example only":"—";
  if(mode==="live"&&(r.state==="review"||r.state==="reserved"&&Date.now()-Date.parse(r.updatedAt)>2*3600000)){
   const b=el("button","Unlock after review");b.disabled=running;b.addEventListener("click",async()=>{if(!confirm("Only unlock after confirming in YouTube Studio that the video was not uploaded. Continue?"))return;try{await removeAfterReview(r.key);records=await readRecords();markDuplicates();renderHistory();renderQueue();notify("Local receipt reviewed.");}catch(e){notify(e.message,true);}});s.append(el("small"));s.lastChild.append(b);
  }
  row.append(f,el("td",r.channelId),el("td",r.visibility),s,c,el("td",r.createdAt?new Date(r.createdAt).toLocaleString():"Demo"));body.append(row);
 }
 t.append(body);root.append(t);updateControls();
}
function demo(){
 config={};channel=null;session={token:"",expires:0};records=demoRecords.map(r=>({...r}));queue=[];
 const names=["sample_choice_01.mp4","sample_character_02.mp4","sample_adventure_03.mp4"];
 names.forEach((name,i)=>{const fp=(i+1).toString(16).repeat(64),meta=makeCopy(name,fp,new Set(queue.map(x=>x.title)),new Set(queue.map(x=>x.description)));queue.push({name,path:name,file:{name,size:(i+12)*1024**2},fp,...meta,state:"ready",progress:0});});
 $("import-status").textContent="Synthetic examples only. No actual videos are attached.";
 $("config").open=false;renderChannel();renderQueue();renderHistory();resetConfirmation();
}
async function switchMode(next){
 if(running||loading||mode===next)return;
 if(mode==="live"&&queue.length&&!confirm("Switching modes clears this local queue, but not saved upload receipts. Continue?"))return;
 mode=next;session={token:"",expires:0};channel=null;queue=[];records=[];storageReady=false;notify("");
 $("demo-mode").setAttribute("aria-pressed",String(next==="demo"));$("live-mode").setAttribute("aria-pressed",String(next==="live"));
 $("mode-badge").textContent=next==="demo"?"DEMO MODE":"LIVE MODE";
 $("mode-hint").textContent=next==="demo"?"Sample data only. Nothing connects to Google or uploads in Demo.":"Use your own Google project. Video bytes go directly to YouTube.";
 for(const id of ["client","brand","website"])$(id).value="";
 if(next==="demo"){demo();return;}
 $("import-status").textContent="No files selected. Choose a folder or videos.";
 loading=true;renderChannel();renderQueue();renderHistory();
 try{config=await getConfig();records=await readRecords();storageReady=true;$("client").value=config.clientId||"";$("brand").value=config.brand||"";$("website").value=config.website||"";$("config").open=!config.clientId;if(config.clientId)loadGsi().catch(e=>notify(e.message,true));}
 catch(e){notify("Local storage unavailable. Live upload is disabled to prevent duplicate posts.",true);}
 finally{loading=false;renderHistory();renderQueue();renderChannel();resetConfirmation();}
}
function loadGsi(){
 if(window.google?.accounts?.oauth2)return Promise.resolve(window.google.accounts.oauth2);
 if(!gsiPromise)gsiPromise=new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=()=>window.google?.accounts?.oauth2?resolve(window.google.accounts.oauth2):reject(Error("Google authorization module did not load."));s.onerror=()=>reject(Error("Google authorization module could not load. Check your browser and network."));document.head.append(s);}).catch(e=>{gsiPromise=undefined;throw e;});
 return gsiPromise;
}
async function save(){
 try{
  const clientId=$("client").value.trim(),brand=$("brand").value.trim(),input=$("website").value.trim(),website=validWebsite(input);
  if(input&&!website)throw Error("Enter an HTTPS website or leave it empty.");
  if(!CLIENT_ID.test(clientId))throw Error("Use a Web application OAuth Client ID, not a client secret.");
  await saveConfig({clientId,brand,website});config={clientId,brand,website};session={token:"",expires:0};channel=null;markDuplicates();resetConfirmation();renderChannel();renderQueue();
  notify("Preferences saved. Connect YouTube and verify the channel.");await loadGsi();updateControls();
 }catch(e){notify(e.message,true);}
}
function connect(){
 if(mode!=="live"||running||!config.clientId)return;
 const oauth=window.google?.accounts?.oauth2;
 if(!oauth){notify("Loading the authorization module. Click Connect again when ready.");loadGsi().then(()=>notify("Ready to connect.")).catch(e=>notify(e.message,true));return;}
 const client=oauth.initTokenClient({client_id:config.clientId,scope:SCOPES,include_granted_scopes:false,prompt:"select_account",
  callback:async answer=>{
   if(mode!=="live")return;
   try{
    if(answer.error||!answer.access_token)throw Error("Google authorization was not completed.");
    if(typeof oauth.hasGrantedAllScopes==="function"&&!oauth.hasGrantedAllScopes(answer,...SCOPES.split(" ")))throw Error("Grant both upload and channel verification permissions.");
    session={token:answer.access_token,expires:Date.now()+Number(answer.expires_in||0)*1000};if(!validToken())throw Error("Invalid authorization duration.");
    channel=await listChannel(session.token);records=await readRecords();markDuplicates();resetConfirmation();renderChannel();renderQueue();renderHistory();notify("Channel verified. Review your selection before sending videos.");
   }catch(e){disconnect();notify(e.message,true);}
  },error_callback:()=>notify("Google authorization popup was closed or blocked. Try again from this page in a modern browser.",true)});
 client.requestAccessToken({prompt:"select_account"});
}
function disconnect(){session={token:"",expires:0};channel=null;markDuplicates();renderChannel();renderQueue();resetConfirmation();notify("Session token cleared. You can revoke the grant in Google account settings.");}
async function addFiles(files){
 if(mode!=="live"||running||loading||!storageReady)return;
 loading=true;notify("");resetConfirmation();updateControls();let added=0,skipped=0;
 try{
  for(const item of files){
   const file=item.file??item;if(!isVideo(file)||queue.length>=MAX_FILES){skipped++;continue;}
   $("import-status").textContent="Checking file contents · "+file.name;
   const fp=await fingerprint(file);if(queue.some(q=>q.fp===fp)){skipped++;continue;}
   const meta=makeCopy(file.name,fp,new Set(queue.map(q=>q.title)),new Set(queue.map(q=>q.description)),0,config.brand,config.website);
   queue.push({file,fp,name:file.name,path:item.path??(file.webkitRelativePath||file.name),...meta,state:"ready",progress:0});added++;
  }
  records=await readRecords();markDuplicates();$("import-status").textContent=added+" added · "+skipped+" skipped (duplicate, invalid type or batch limit).";
 }catch(e){notify("Import stopped: "+e.message,true);}
 finally{loading=false;renderQueue();renderHistory();}
}
async function readFolderEntry(entry,folder=""){
 if(entry.isFile)return new Promise((res,rej)=>entry.file(file=>res([{file,path:folder+file.name}]),rej));
 if(!entry.isDirectory)return [];
 const reader=entry.createReader(),items=[];
 while(true){const batch=await new Promise((r,j)=>reader.readEntries(r,j));if(!batch.length)break;for(const x of batch){items.push(...await readFolderEntry(x,folder+entry.name+"/"));if(items.length>=1000)return items;}}
 return items;
}
async function simulate(){
 running=true;stopping=false;renderQueue();const ready=queue.filter(q=>q.state==="ready");
 try{for(let i=0;i<ready.length;i++){if(stopping)break;const q=ready[i];q.state="uploading";q.progress=0;renderQueue();for(let p=0;p<=100;p+=20){await delay(65);q.progress=p;if(q.progressNode)q.progressNode.value=p;}
   q.state="simulated";records.unshift({filename:q.name,title:q.title,channelId:"DEMO CHANNEL",visibility:"unlisted",state:"simulated",size:q.file.size});
   $("progress").textContent=(i+1)+" / "+ready.length;renderQueue();renderHistory();}
  notify("Demo simulation complete. No Google requests or real uploads occurred.");
 }finally{running=false;stopping=false;renderQueue();renderHistory();}
}
async function start(){
 if(running||loading)return;
 if(mode==="demo"){await simulate();return;}
 if(!validToken()||!channel||!storageReady){notify("Reconnect your channel before uploading.",true);return;}
 if(!$("confirm").checked||!$("kids").value||!$("synthetic").value)return;
 const settings={visibility:$("visibility").value,kids:$("kids").value==="yes",synthetic:$("synthetic").value==="yes"};
 for(const q of queue.filter(q=>q.state==="ready")){const error=validateMetadata(q);if(error){notify(q.name+": "+error,true);return;}}
 running=true;stopping=false;renderQueue();
 try{
  records=await readRecords();markDuplicates();renderQueue();const ready=queue.filter(q=>q.state==="ready");
  for(let i=0;i<ready.length;i++){
   if(stopping||!validToken()){notify(stopping?"Paused. Unsent files remain in the queue.":"Authorization expired. Reconnect before continuing.",true);break;}
   const q=ready[i],attempt=crypto.randomUUID(),stamp=new Date().toISOString(),key=recordKey(channel.id,q.fp);let sent=false,claimed=false,videoId="";
   $("progress").textContent=(i+1)+" / "+ready.length;
   try{
    const lock=await reserve({key,channelId:channel.id,fingerprint:q.fp,attempt,filename:q.name.slice(0,280),size:q.file.size,title:q.title.trim(),visibility:settings.visibility,state:"reserved",videoId:"",createdAt:stamp,updatedAt:stamp});
    if(!lock.reserved){q.state=lock.record.state==="uploaded"?"duplicate":"locked";q.link=videoUrl(lock.record.videoId);renderQueue();continue;}
    claimed=true;q.state="uploading";q.progress=0;renderQueue();
    const result=await uploadVideo(q,settings,session,{onSending:()=>{sent=true;},onProgress:p=>{q.progress=Math.min(p,99.8);if(q.progressNode)q.progressNode.value=q.progress;}});
    videoId=VIDEO_ID.test(result.id||"")?result.id:"";
    if(!videoId||result.snippet?.channelId!==channel.id||result.status?.privacyStatus!==settings.visibility)throw Error("YouTube response did not verify the video, channel and requested visibility.");
    q.link=videoUrl(videoId);const receipt=await transition(key,attempt,"uploaded",videoId);
    if(receipt?.state!=="uploaded"||receipt.videoId!==videoId)throw Error("Upload receipt could not be saved.");
    q.state="uploaded";q.detail="Received by YouTube; processing/review may still be pending.";
   }catch(e){
    q.state=sent?"review":"error";q.detail=e.message;
    if(claimed){try{await transition(key,attempt,sent?"review":"release",videoId);}catch{q.state="review";q.detail+=" Local receipt must be checked.";}}
    else {q.state="locked";q.detail+=" No video bytes sent. Check the local receipt.";}
    if(videoId)q.link=videoUrl(videoId);
    notify("Batch paused at "+q.name+": "+q.detail,true);break;
   }finally{try{records=await readRecords();}catch{stopping=true;notify("Local history is unavailable; stopping to prevent duplicates.",true);}renderQueue();renderHistory();}
  }
  if(!stopping&&!queue.some(q=>["error","review","locked","ready"].includes(q.state)))notify("Batch complete. Verified receipts and video links are in history.");
 }catch(e){notify(e.message,true);}
 finally{running=false;stopping=false;resetConfirmation();renderQueue();renderHistory();}
}
async function copy(value){try{await navigator.clipboard.writeText(value);notify("Copied.");}catch{notify("Clipboard unavailable. Use the export button or copy manually.",true);}}
function download(name, value, type){const u=URL.createObjectURL(new Blob([value],{type})),a=el("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);}
function exportCsv(){
 const rows=[["Filename","Title","Channel","Visibility","Status","Video ID","URL","Created"],...records.map(r=>[r.filename,r.title,r.channelId,r.visibility,r.state,r.videoId||"",r.state==="uploaded"?videoUrl(r.videoId):"",r.createdAt||""])];
 download(mode==="demo"?"example-receipts.csv":"youtube-upload-receipts.csv","\uFEFF"+rows.map(x=>x.map(safeCsv).join(",")).join("\r\n"),"text/csv;charset=utf-8");
}
function exportHistory(){
 if(mode!=="live")return;
 // Remove local attempt IDs. No credentials, upload session URLs or video bytes.
 const rows=records.map(({key,attempt,...r})=>r);
 download("history-transfer.json",JSON.stringify({format:"youtube-batch-history-v1",records:rows},null,2),"application/json");
}
function boot(){
 $("origin").textContent=location.origin;
 $("demo-mode").addEventListener("click",()=>switchMode("demo"));$("live-mode").addEventListener("click",()=>switchMode("live"));$("sample").addEventListener("click",()=>{if(!running&&mode==="demo")demo();});
 $("save").addEventListener("click",save);$("connect").addEventListener("click",connect);$("disconnect").addEventListener("click",disconnect);
 $("copy-origin").addEventListener("click",()=>copy(location.origin));
 $("folder").addEventListener("click",()=>$("folder-input").click());$("files").addEventListener("click",()=>$("file-input").click());
 ["folder-input","file-input"].forEach(id=>$(id).addEventListener("change",e=>{const files=[...e.target.files];e.target.value="";addFiles(files);}));
 $("drop").addEventListener("dragover",e=>{e.preventDefault();if(mode==="live"&&!running)$("drop").classList.add("active");});$("drop").addEventListener("dragleave",()=>$("drop").classList.remove("active"));
 $("drop").addEventListener("drop",async e=>{e.preventDefault();$("drop").classList.remove("active");if(mode!=="live"||running||loading)return;try{const entries=[...e.dataTransfer.items].map(x=>x.webkitGetAsEntry?.()).filter(Boolean),files=[...e.dataTransfer.files];if(entries.length){const nested=[];for(const x of entries)nested.push(...await readFolderEntry(x));await addFiles(nested);}else await addFiles(files);}catch{notify("Folder could not be read. Use the folder picker.",true);}});
 ["visibility","kids","synthetic"].forEach(id=>$(id).addEventListener("change",resetConfirmation));$("confirm").addEventListener("change",updateControls);
 $("start").addEventListener("click",start);$("stop").addEventListener("click",()=>{stopping=true;updateControls();notify("Pausing after the current file.");});
 $("clear-queue").addEventListener("click",()=>{queue=[];resetConfirmation();renderQueue();});
 $("copy-links").addEventListener("click",()=>copy(records.filter(r=>r.state==="uploaded"&&videoUrl(r.videoId)).map(r=>videoUrl(r.videoId)).join("\n")));
 $("export-csv").addEventListener("click",exportCsv);$("export-history").addEventListener("click",exportHistory);
 $("import-history").addEventListener("click",()=>$("history-input").click());$("history-input").addEventListener("change",async e=>{const file=e.target.files[0];e.target.value="";if(!file||mode!=="live"||running)return;try{if(file.size>3e6)throw Error("History file is too large.");const result=await importRecords(JSON.parse(await file.text()));records=await readRecords();markDuplicates();renderHistory();renderQueue();notify(result.imported+" imported; "+result.ignored+" ignored.");}catch(err){notify(err.message,true);}});
 $("clear-data").addEventListener("click",async()=>{if(!confirm("Clear local settings and upload receipts? This does not delete YouTube videos but prevents deduplication against old records."))return;try{const r=await readRecords();if(r.some(x=>x.state==="reserved"&&Date.now()-Date.parse(x.updatedAt)<2*3600000))throw Error("A recent upload is locked. Wait or review its receipt before clearing.");await clearData();config={};records=[];queue=[];disconnect();for(const id of ["client","brand","website"])$(id).value="";renderHistory();renderQueue();notify("Local configuration and receipts cleared.");}catch(e){notify(e.message,true);}});
 window.addEventListener("beforeunload",e=>{if(running&&mode==="live"){e.preventDefault();e.returnValue="";}});
 setInterval(()=>{if(mode==="live"&&!running){updateControls();if(session.token&&!validToken())renderChannel();}},30000);
 demo();
}
window.addEventListener("DOMContentLoaded",boot);

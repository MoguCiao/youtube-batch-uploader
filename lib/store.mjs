import { CHANNEL_ID, FINGERPRINT, VIDEO_ID, CLIENT_ID, VISIBILITIES, RETENTION_MS } from "./core.mjs";
const DB_NAME = "youtube-batch-uploader-v1";
const request = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const complete = tx => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || Error("Local database transaction aborted.")); });
export const recordKey = (channel, fp) => channel + ":" + fp;
export function validRecord(r) {
  return !!r && CHANNEL_ID.test(r.channelId || "") && FINGERPRINT.test(r.fingerprint || "") &&
    typeof r.title === "string" && r.title.length <= 100 && typeof r.filename === "string" && r.filename.length <= 280 &&
    Number.isSafeInteger(r.size) && r.size > 0 && VISIBILITIES.includes(r.visibility) &&
    ["reserved", "review", "uploaded"].includes(r.state) &&
    (r.state !== "uploaded" || VIDEO_ID.test(r.videoId || "")) && Number.isFinite(Date.parse(r.createdAt)) &&
    Number.isFinite(Date.parse(r.updatedAt)) && Date.parse(r.updatedAt) <= Date.now() + 60000 &&
    Date.parse(r.updatedAt) > Date.now() - RETENTION_MS;
}
export function nextRecord(record, operation, attempt, videoId = "") {
  if (!record || record.attempt !== attempt || record.state !== "reserved") return record;
  if (operation === "release") return null;
  if (operation === "uploaded" && !VIDEO_ID.test(videoId)) throw Error("Missing confirmed video ID.");
  if (!["uploaded", "review"].includes(operation)) throw Error("Unsupported record transition.");
  return { ...record, state: operation, videoId: VIDEO_ID.test(videoId) ? videoId : "", updatedAt: new Date().toISOString() };
}
let promise;
function getDB() {
  if (!promise) promise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore("settings"); req.result.createObjectStore("records", { keyPath: "key" }); };
    req.onerror = () => { promise = null; reject(req.error); }; req.onsuccess = () => resolve(req.result);
  });
  return promise;
}
async function run(store, mode, work) {
  const db = await getDB(), tx = db.transaction(store, mode), done = complete(tx);
  try { const value = await work(tx.objectStore(store)); await done; return value; }
  catch (e) { try { tx.abort(); } catch {} await done.catch(()=>{}); throw e; }
}
export async function getConfig() { return (await run("settings", "readonly", s => request(s.get("config")))) || {}; }
export async function saveConfig(c) {
  if (!CLIENT_ID.test(c.clientId)) throw Error("Enter a Web application OAuth Client ID.");
  // Only the public client identifier and optional copy preferences, never a secret/token.
  await run("settings", "readwrite", s => request(s.put({ clientId:c.clientId, brand:c.brand||"", website:c.website||"" }, "config")));
}
export async function readRecords() {
  return run("records", "readwrite", async store => {
    const all = await request(store.getAll()), rows = [];
    for (const r of all) { if (validRecord(r)) rows.push(r); else await request(store.delete(r.key)); }
    return rows.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  });
}
export async function reserve(record) {
  if (!validRecord(record) || record.state !== "reserved" || record.key !== recordKey(record.channelId, record.fingerprint) || !record.attempt) throw Error("Invalid upload record.");
  return run("records", "readwrite", async s => {
    const existing = await request(s.get(record.key));
    if (existing && validRecord(existing)) return { reserved:false, record:existing };
    await request(s.put(record));
    return { reserved:true, record };
  });
}
export async function transition(key, attempt, operation, videoId) {
  return run("records", "readwrite", async s => {
    const old = await request(s.get(key));
    const r = nextRecord(old, operation, attempt, videoId);
    if (r !== old) { if (r) await request(s.put(r)); else await request(s.delete(key)); }
    return r;
  });
}
export async function removeAfterReview(key) {
  return run("records", "readwrite", async s => {
    const r = await request(s.get(key));
    if (!r) return true;
    if (r.state === "review" || (r.state === "reserved" && Date.now() - Date.parse(r.updatedAt) > 2*3600000)) {
      await request(s.delete(key)); return true;
    } return false;
  });
}
export async function clearData() {
  await run("records", "readwrite", s=>request(s.clear()));
  await run("settings", "readwrite", s=>request(s.clear()));
}
export async function importRecords(payload) {
  if (!payload || payload.format !== "youtube-batch-history-v1" || !Array.isArray(payload.records) || payload.records.length > 1500) throw Error("Invalid history format.");
  return run("records","readwrite",async s=>{
    let imported=0,ignored=0;
    for (const item of payload.records) {
      if (!validRecord(item)) { ignored++; continue; }
      const key=recordKey(item.channelId,item.fingerprint);
      if(await request(s.get(key))) { ignored++; continue; }
      // Imported unresolved receipts remain locked; no session URLs or OAuth data are accepted.
      const record={key,channelId:item.channelId,fingerprint:item.fingerprint,title:item.title,filename:item.filename,size:item.size,visibility:item.visibility,
        state:item.state==="uploaded"?"uploaded":"review", videoId:VIDEO_ID.test(item.videoId||"")?item.videoId:"",createdAt:item.createdAt,updatedAt:item.updatedAt, attempt:"imported"};
      await request(s.add(record)); imported++;
    }
    return {imported,ignored};
  });
}

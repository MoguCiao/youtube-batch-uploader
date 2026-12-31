// Local development server; only serves an explicit static allowlist.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("./", import.meta.url));
const files = new Set(["index.html","style.css","app.mjs","lib/core.mjs","lib/store.mjs"]);
const host = "127.0.0.1", port = Number(process.env.PORT || 8080);
http.createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
  if (!files.has(path) || req.method !== "GET") { res.writeHead(404);return res.end("Not found"); }
  try { const data=await readFile(root+path);res.writeHead(200,{"Content-Type":path.endsWith(".html")?"text/html; charset=utf-8":path.endsWith(".css")?"text/css; charset=utf-8":"text/javascript; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Opener-Policy":"same-origin-allow-popups"});res.end(data); } catch {res.writeHead(404);res.end("Not found");}
}).listen(port,host,()=>console.log(`YouTube Batch Uploader preview: http://${host}:${port}/`));

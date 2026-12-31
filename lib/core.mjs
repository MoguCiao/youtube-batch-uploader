// Portable, dependency-free helpers. No access tokens or account details are stored here.
export const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
].join(" ");
export const MAX_FILES = 100;
export const MAX_BYTES = 256 * 1024 ** 3;
export const VIDEO_EXT = /\.(mp4|mov|m4v|webm|avi|mkv|mpeg|mpg|wmv|3gp|mts|flv)$/i;
export const CLIENT_ID = /^[0-9]+-[A-Za-z0-9_-]{8,}\.apps\.googleusercontent\.com$/;
export const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export const FINGERPRINT = /^[a-f0-9]{64}$/;
export const VISIBILITIES = ["unlisted", "private"];
export const RETENTION_MS = 30 * 86400000;
export const isVideo = file => !!file && VIDEO_EXT.test(file.name) && file.size > 0 && file.size <= MAX_BYTES;
export const videoUrl = id => VIDEO_ID.test(id || "") ? "https://www.youtube.com/watch?v=" + id : "";
export const sizeText = n => n >= 1024 ** 3 ? (n / 1024 ** 3).toFixed(2) + " GB" : (n / 1024 ** 2).toFixed(1) + " MB";
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
export async function fingerprint(file) {
  const parts = [], chunk = 8 * 1024 ** 2;
  for (let p = 0; p < file.size; p += chunk) parts.push(hex(await crypto.subtle.digest("SHA-256", await file.slice(p, p + chunk).arrayBuffer())));
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("video-batch-v1:" + file.size + ":" + parts.join(":"))));
}
export function allowedSession(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.port && !u.username && !u.password &&
      ["www.googleapis.com", "youtube.googleapis.com"].includes(u.hostname) && u.pathname === "/upload/youtube/v3/videos" &&
      u.searchParams.has("upload_id") ? u.href : null;
  } catch { return null; }
}
export function ackOffset(range, size) {
  if (!range) return 0;
  const m = /^bytes=0-(\d+)$/.exec(range);
  if (!m) return null;
  const n = Number(m[1]) + 1;
  return Number.isSafeInteger(n) && n >= 0 && n < size ? n : null;
}
export function safeCsv(value) {
  const s = String(value ?? "");
  return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"';
}
export function validWebsite(s) {
  if (!s) return "";
  try { const u = new URL(s); return u.protocol === "https:" && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
// Generic story/demo metadata templates, not a claim about the video contents.
const THEMES = [
  { match: /choice|choose|decision|branch|选择|抉择|分支/i, leads: [
    ["Choose Your Next Chapter", "Explore how decisions can shape an interactive story."],
    ["What Would You Choose?", "Discover a narrative and consider its next direction."],
    ["The Story Is in Your Hands", "Follow a character and explore the possibilities."],
    ["One Choice at a Time", "Imagine a new direction and see how a story develops."],
    ["Make the Next Move", "Take the lead in a fictional, interactive narrative."],
    ["A New Path Begins Here", "Choose what interests you and explore it at your own pace."],
    ["Follow Your Own Story", "Discover how a different response can lead somewhere new."],
    ["Your Decision, Your Adventure", "Bring your ideas into an imaginative storytelling experience."]
  ]},
  { match: /character|chat|conversation|roleplay|角色|对话|聊天|剧情/i, leads: [
    ["Meet a New Character", "Discover a fictional character and imagine the next conversation."],
    ["Every Character Has a Story", "Explore character-driven narratives and new perspectives."],
    ["Start with a Conversation", "See how a conversation can become a story."],
    ["Get to Know a Different World", "Explore fictional personalities and imaginative scenarios."],
    ["Behind the Character", "Discover different story settings and character perspectives."],
    ["The Next Scene Is Yours", "Bring your own ideas to an interactive storytelling experience."],
    ["Explore a Character Story", "Choose a scenario that sparks your imagination."],
    ["A Conversation, a New Chapter", "Follow a fictional story through dialogue and choices."]
  ]},
  { match: /fantasy|adventure|rpg|magic|quest|mystery|奇幻|冒险|悬疑|魔法/i, leads: [
    ["Find Your Next Adventure", "Explore imaginative worlds and discover a story to follow."],
    ["A New World Awaits", "Discover fictional settings that invite your curiosity."],
    ["Every Adventure Has a Beginning", "Imagine the possibilities in an interactive narrative."],
    ["Follow the Unexpected", "Discover a different direction through imagination and choice."],
    ["Step Into Another World", "Explore the next chapter of a character-driven adventure."],
    ["What Lies Beyond?", "Follow your curiosity through fictional worlds."],
    ["Explore a New Scenario", "Find an imaginative setting and make the next decision."],
    ["Your Adventure Starts Here", "Discover a story that captures your imagination."]
  ]},
  { match: /demo|product|walkthrough|tutorial|录屏|演示/i, leads: [
    ["Explore the Experience", "Take a closer look at this experience."],
    ["A Closer Look", "Discover the possibilities at your own pace."],
    ["See What's Possible", "Explore the experience and find what interests you."],
    ["Discover Something New", "Take a moment to explore the next step."],
    ["An Overview of the Experience", "Discover a different way to explore."],
    ["Get Started Exploring", "Take a closer look and find your next step."],
    ["Find Your Starting Point", "Explore the experience at your own pace."],
    ["A Look at What's Next", "Discover an experience and its possibilities."]
  ]},
  { match: null, leads: [
    ["Discover a New Story", "Explore a fictional world and follow your imagination."],
    ["A New Chapter Awaits", "Discover a narrative that captures your curiosity."],
    ["Explore Something Different", "Choose a new scenario and imagine what comes next."],
    ["Your Next Story Starts Here", "Explore interactive storytelling one moment at a time."],
    ["Make the Story Your Own", "Bring your own ideas to a narrative experience."],
    ["Find Your Next Chapter", "Discover a different path and see where it leads."],
    ["Imagine a New Direction", "Follow your curiosity through stories and scenarios."],
    ["Stories Made Through Choices", "Explore a story from a different perspective."]
  ]}
];
const ENDINGS = [
  ["Your Next Chapter", "Find a new direction to explore."], ["A New Perspective", "Discover what interests you."],
  ["Explore More", "Take a moment to explore the possibilities."], ["Story Studio", "Begin with a story that sparks your curiosity."],
  ["Interactive Storytelling", "Let your imagination guide the next step."], ["Discover and Explore", "Find your own starting point."],
  ["Your Story, Your Way", "Follow the part of the experience that captures your attention."], ["A Different Path", "See where your curiosity leads."],
  ["Creative Exploration", "Explore new ideas at your own pace."], ["Choose Your Path", "Decide where to begin."],
  ["A World of Possibilities", "Imagine the next chapter."], ["New Adventures", "Take your time exploring."],
  ["A Story of Your Own", "Make the experience your own."], ["Start Exploring", "Discover the next step."],
  ["Your Choices", "Choose a direction that interests you."], ["One Step Further", "Keep exploring the possibilities."]
];
export function makeCopy(name, fp, existingTitles = new Set(), existingDescriptions = new Set(), variation = 0, brand = "", website = "") {
  const theme = THEMES.find(t => t.match?.test(name)) ?? THEMES.at(-1);
  const total = theme.leads.length * ENDINGS.length;
  let hash = 2166136261;
  for (const c of String(name) + "|" + String(fp) + "|" + variation) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  const brandLabel = String(brand).replace(/[<>\r\n]/g, "").trim().slice(0, 22);
  const link = validWebsite(website);
  for (let i = 0; i < total; i++) {
    const k = (hash + i) % total, [lead, a] = theme.leads[Math.floor(k / ENDINGS.length)], [end, b] = ENDINGS[k % ENDINGS.length];
    const title = (lead + " | " + end + (brandLabel ? " | " + brandLabel : "")).slice(0, 100);
    const description = a + " " + b + (brandLabel ? "\nDiscover " + brandLabel + "." : "") + (link ? "\nLearn more: " + link : "");
    if (!existingTitles.has(title) && !existingDescriptions.has(description)) return { title, description };
  }
  return { title: "Explore a New Experience", description: "Explore a new experience and discover what interests you." };
}
export function validateMetadata(q) {
  if (!q.title?.trim() || Array.from(q.title.trim()).length > 100 || /[<>]/.test(q.title)) return "Title must contain 1–100 characters without < or >.";
  if (new TextEncoder().encode(q.description ?? "").length > 5000 || /[<>]/.test(q.description ?? "")) return "Description must be at most 5,000 bytes without < or >.";
  return "";
}
export async function listChannel(token, fetcher = fetch) {
  const response = await fetcher("https://www.googleapis.com/youtube/v3/channels?part=id%2Csnippet&mine=true&maxResults=50", { headers: { Authorization: "Bearer " + token }, redirect: "error", cache: "no-store" });
  const x = await response.json().catch(() => ({}));
  if (!response.ok) throw Error("Channel verification failed (HTTP " + response.status + ").");
  if (x.items?.length !== 1 || !CHANNEL_ID.test(x.items[0].id)) throw Error("Choose an account with exactly one identifiable YouTube channel.");
  return { id: x.items[0].id, name: x.items[0].snippet?.title || x.items[0].id };
}
export function putSession(url, file, token, start, onProgress, probe = false, XHR = XMLHttpRequest) {
  return new Promise((resolve, reject) => {
    const xhr = new XHR();
    xhr.open("PUT", url, true);
    xhr.timeout = probe ? 30000 : 0;
    xhr.setRequestHeader("Authorization", "Bearer " + token);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    if (probe) xhr.setRequestHeader("Content-Range", "bytes */" + file.size);
    else {
      if (start > 0) xhr.setRequestHeader("Content-Range", "bytes " + start + "-" + (file.size - 1) + "/" + file.size);
      xhr.upload.onprogress = e => onProgress((start + e.loaded) / file.size * 100);
    }
    xhr.onload = () => resolve({ status: xhr.status, range: xhr.getResponseHeader("Range"), text: xhr.responseText });
    xhr.onerror = () => reject(Error("Upload network error."));
    xhr.ontimeout = () => reject(Error("Upload status query timed out."));
    xhr.send(probe ? null : file.slice(start));
  });
}
const parseBody = x => { try { return JSON.parse(x.text); } catch { return {}; } };
export async function uploadVideo(q, settings, session, { onSending=()=>{}, onProgress=()=>{}, fetcher=fetch, put=putSession, sleep=ms=>new Promise(r=>setTimeout(r,ms)) } = {}) {
  const auth = () => {
    if (!session.token || Date.now() >= session.expires - 60000) throw Error("Authorization expired. Reconnect before continuing.");
    return session.token;
  };
  const problem = validateMetadata(q); if (problem) throw Error(problem);
  if (!VISIBILITIES.includes(settings.visibility) || typeof settings.kids !== "boolean" || typeof settings.synthetic !== "boolean") throw Error("Confirm visibility and disclosures.");
  const response = await fetcher("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet%2Cstatus", {
    method: "POST", redirect: "error", cache: "no-store",
    headers: { Authorization: "Bearer " + auth(), "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Length": String(q.file.size), "X-Upload-Content-Type": q.file.type || "application/octet-stream" },
    body: JSON.stringify({ snippet: { title: q.title.trim(), description: (q.description ?? "").trim(), categoryId: "22" },
      status: { privacyStatus: settings.visibility, selfDeclaredMadeForKids: settings.kids, containsSyntheticMedia: settings.synthetic } })
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw Error("YouTube initialization failed: HTTP " + response.status + " (" + (error.error?.errors?.[0]?.reason || "check access or quota") + ").");
  }
  const url = allowedSession(response.headers.get("Location"));
  if (!url) throw Error("YouTube did not return a valid upload session. No video bytes were sent.");
  let offset = 0; onSending();
  for (let retry = 0; retry <= 3; retry++) {
    let result; const t=auth();
    try { result = await put(url, q.file, t, offset, onProgress); } catch { result = { status: 0 }; }
    if (result.status === 200 || result.status === 201) return parseBody(result);
    if (![0, 308, 429, 500, 502, 503, 504].includes(result.status)) throw Error("Upload not confirmed (HTTP " + result.status + ").");
    await sleep(1000 * 2 ** retry);
    const probe = await put(url, q.file, auth(), offset, onProgress, true);
    if (probe.status === 200 || probe.status === 201) return parseBody(probe);
    if (probe.status !== 308) throw Error("Upload session could not be confirmed. Check YouTube Studio.");
    offset = ackOffset(probe.range, q.file.size);
    if (offset === null) throw Error("Upload progress could not be verified.");
  }
  throw Error("The same resumable session could not finish. Check YouTube Studio before retrying.");
}

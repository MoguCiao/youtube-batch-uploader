# YouTube Batch Uploader

A lightweight, local-first video workspace for creators and marketing teams. Review an entire folder, generate editable English metadata, upload to your own YouTube channel, and collect video links.

**Public showcase:** the app starts in Demo mode with synthetic example files. Demo does not contact Google, access a channel, or upload a video. To use real uploads, switch to Live and bring your own authorized Google Cloud project.

## Dashboard walkthrough / 看板使用图示

All screenshots below are from the real standalone dashboard running in **Demo mode**, using synthetic filenames and simulated receipts. No real channel, video, credential, or private business data appears in the images.

### 1. Connect a channel and import a folder

![Dashboard overview showing Demo and Live modes, channel connection and folder import](docs/images/dashboard-demo.jpg)

**Demo:** no credentials are needed. Explore the sample queue and simulate an upload.  
**Live:** choose **Live**, open **OAuth configuration**, save your own Web OAuth Client ID, then connect and verify your channel. Select a folder or multiple videos.

中文：先切换 Live，填写自己的 OAuth Client ID 并授权指定频道，再选择整个素材文件夹。Demo 模式仅用于安全体验，不发起真实上传。

### 2. Review each video's metadata and visibility

![Upload queue with individual title and description editors, visibility, audience designation and synthetic-content disclosure](docs/images/metadata-queue.jpg)

- The uploader generates a distinct title and a matching description from each filename's theme; click **⟳** for another pair or edit each field directly.
- Choose Unlisted or Private, select made-for-kids and AI disclosure settings based on the actual videos, and confirm the batch.
- Click **Start batch upload** in Live. Keep the tab open; pause between files if necessary.

中文：每条视频自动生成不同的英文标题和描述，可逐条编辑或点击 ⟳ 换一组。确认可见性、儿童内容和合成内容披露后，再开始批量上传。

### 3. Collect the video links and receipts

![Simulated upload receipts and export controls with only sample data](docs/images/upload-history-demo.jpg)

After a verified Live upload, the history shows the file, actual title, channel ID, visibility, status and video link. Copy the links or export CSV; use History JSON to transfer recent receipt records between browser profiles. The screenshot is a **simulated** run, so it deliberately contains no actual YouTube video URLs.

中文：上传成功后自动汇总视频链接，支持复制、CSV 导出及历史 JSON 跨设备转移。结果不确定时请先在 YouTube Studio 核实，不要直接重复上传。

## Features

- Pick a folder or multi-select individual videos. Common video formats are recognized; other files and duplicate byte content are skipped.
- Preview an editable title and matching description for each video. Local, reusable story, character, adventure and product-demo templates use filename hints, not video-content recognition or an AI API.
- Verify the signed-in YouTube channel, then explicitly approve the batch's visibility, audience designation and realistic altered/synthetic-content disclosure.
- Default to **Unlisted**; Private is available. Public publishing is intentionally not supported.
- Upload sequentially, display progress, pause between files, and recover from transient network interruptions within the same resumable upload session.
- Store verified upload receipts in IndexedDB; an ambiguous result stays locked until the user checks YouTube Studio. Export links as CSV or export/import a local history JSON file to transfer deduplication receipts to another browser.
- No third-party server storing video bytes, access/refresh tokens, or production account data. No advertising-platform actions.

## Quick start

Requirements: a modern Chrome, Edge, Safari or Firefox browser with Web Crypto and IndexedDB; Node.js 20+ for the optional development server and tests. Folder drag/drop and directory chooser support varies by browser; multi-file selection is also available.

```bash
git clone https://github.com/MoguCiao/youtube-batch-uploader.git
cd youtube-batch-uploader
npm test
npm run dev
```

Open `http://127.0.0.1:8080/`. Demo mode is selected automatically. Click **Simulate upload** to try the workflow without a network request or any Google account.

Alternatively, serve the repository root on a trusted static HTTPS host. Use relative paths (the app supports a project subdirectory). Do not open the HTML as a `file://` URL: module loading and browser security restrictions can prevent it from working.

### Publish your own demo on GitHub Pages

1. Create a new repository and push this source. Do not commit credentials, footage, exports, or local configuration.
2. In the repository's **Settings → Pages**, select **Deploy from a branch → main → /(root)**, then save. The repository includes `.nojekyll` and needs no build step.
3. Open the verified Pages deployment URL. The page begins in Demo mode.

[GitHub Pages publishing-source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Configure real uploads

Only configure Live mode if you are authorized to upload to the intended channel and have rights to the selected video/audio.

1. Open [Google Cloud Console](https://console.cloud.google.com/), select your own project, and enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).
2. Configure the Google Auth Platform consent screen. For an external app in Testing, add the actual channel owner's Google account to Test users; complete any verification requirements shown by Google.
3. Create a client under **Google Auth Platform → Clients → Create client → Web application**. In **Authorized JavaScript origins**, add the exact origin displayed in the app's OAuth configuration. For local use this is `http://127.0.0.1:8080`; for a Pages project use the site origin (scheme and host, no project path).
4. Copy the new **OAuth Client ID** into Live mode. A Web OAuth Client ID is an identifier, not a client secret. Never paste a Client Secret, service-account JSON, Google password, access token or refresh token into this client or a GitHub issue.
5. Optionally specify your own brand name and HTTPS link for metadata. Save preferences, then click **Connect YouTube**. Google’s own account chooser and consent flow request the upload and read-only channel-verification scopes. Confirm the displayed channel name and ID.
6. Import one authorized test video. Check the generated title/description, select **Unlisted**, select the appropriate made-for-kids and realistic AI disclosure settings, and affirm the batch checkbox. Click **Start batch upload**.
7. Verify the returned video ID/link and actual settings in [YouTube Studio](https://studio.youtube.com/). “Received” means Google returned a matching video, channel and requested visibility; processing, copyright and ad review can still be pending. If a video returns Private instead of Unlisted, do not re-upload blindly: check platform eligibility, app review requirements and channel settings.
8. Once the test succeeds, import a full folder. Keep the tab open. Refreshing or closing the page may interrupt a transfer; a short-lived token must be reauthorized when it expires. The app never creates a new upload automatically when a prior session is uncertain.

Check Google's current API quotas and any compliance/verification requirements for your app before production use. The public showcase contains no shared API key or OAuth credentials; your Google project owns its own quota.

## How it works

```text
Folder / video picker
       │
       ├─ browser file-content fingerprint → local IndexedDB receipt check
       ├─ filename hints → editable English metadata
       │
       └─ user confirms channel + disclosures
             │
             ├─ Google OAuth access token (memory only)
             ├─ YouTube resumable session → direct upload from browser
             └─ verified video ID → local receipt → CSV / JSON
```

- **Demo** uses synthetic file descriptors and simulated progress only. It makes no OAuth/API request and never saves a real upload receipt.
- **Live** requires a user-supplied Web OAuth client and explicit account consent. Access tokens remain only in the page's memory. Disconnect clears the page token; to revoke the grant entirely, use [Google Account permissions](https://security.google.com/settings/security/permissions).
- The uploader requests only `youtube.upload` and `youtube.readonly`, the latter to verify the signed-in channel. The user sees the selected channel before upload; the ordinary channel upload API uses that signed-in identity.
- The upload session must be an HTTPS Google API upload URL. Retries use the same session and a verified byte range; a second video is not created automatically after an ambiguous transfer.
- The file fingerprint hashes every 8 MiB chunk and includes file length. Rename detection is content-based. It is not a media equivalence/perceptual hash: transcodes produce a different fingerprint.
- Storage is **per browser profile and website origin**, not a central database. IndexedDB reservations reduce duplicate uploads across tabs on the same browser. Copies uploaded through other tools or another browser are not automatically known. Export history JSON and import it on another device if you want to transfer recent receipts; avoid uploading from different devices simultaneously.
- Records older than 30 days are filtered and purged when Live history is opened/refreshed. The local data management button deletes settings and receipts; it does not delete YouTube videos. Protect exported history: it can contain unlisted URLs, local filenames and channel identifiers. Don't put it in a public repo.
- The optional brand name/link are browser-local preferences. The templates do not inspect actual video frames or generate copyright claims.
- For sensitive production usage, deploy to a dedicated trusted HTTPS origin: pages at different paths on the same domain share an origin; keep unrelated scripts and untrusted apps off the origin. This standalone edition intentionally avoids a server-side cross-device database.

## Ads and visibility

Unlisted videos usually don't appear in the channel's public videos list or regular search, but anyone with the link may watch and share them. They can be used as ad assets when eligible. They are not private, and videos still need normal ad and copyright review. Never use account or channel separation to bypass platform enforcement.

- [YouTube visibility settings](https://support.google.com/youtube/answer/157177)
- [Google Ads video ad requirements](https://support.google.com/google-ads/answer/6055025)
- [YouTube realistic altered or synthetic content disclosure](https://support.google.com/youtube/answer/14328491)

## Testing and project files

```
index.html          responsive dashboard, default Demo mode
style.css           dashboard styles
app.mjs             UI, account consent, queue and history actions
lib/core.mjs        fingerprint, metadata, policy inputs, upload session protocol
lib/store.mjs       IndexedDB reservations and receipts
server.mjs          optional loopback-only static preview server
tests/core.test.mjs  dependency-free unit and mocked protocol tests
```

Run `npm test` to check metadata variety, content hashing, exact Google session origin, resume logic, safe CSV encoding, channel verification and receipt transitions. Tests do not contact YouTube. Actual Live success depends on your channel, OAuth project, browser and file. This is a standalone, sanitized implementation; no previous private application data or account settings are shipped.

## 中文使用指南

1. 打开 Demo，可直接模拟 3 个素材的上传流程，不需要登录，也不会向 Google 发送视频。
2. 正式使用时，在自己的 Google Cloud 项目启用 YouTube Data API v3，创建 **Web application OAuth Client ID**。Authorized JavaScript origins 填看板显示的 origin；不需要 Client Secret。
3. 切换 Live，保存自己的 Client ID，授权 YouTube，核对频道名称和 ID。
4. 拖入文件夹，自动识别视频、按内容指纹去重；英文标题和描述按文件名主题配对，不是识别视频画面。可逐条修改或点 ⟳ 换一组。
5. 选择 Unlisted 或 Private，并根据素材真实情况设置儿童内容及 AI 合成披露，确认后批量上传。先上传一个测试视频，在 Studio 核对成功再跑整批。
6. 自动汇总视频链接，支持 CSV 和跨浏览器历史 JSON 导入/导出。当前公开版采用浏览器本地记录，不包含任何真实账号、视频、认领记录或公司数据；没有私有生产看板的中央数据库。
7. 不确定是否传成功时进入待核验，不会自动重复创建视频。可先查 Studio，再决定是否解除锁定。长时间上传请保持页面开启。

## References

- [Google Identity Services token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)
- [YouTube Data API authorization](https://developers.google.com/youtube/data/guides/authentication)
- [YouTube resumable uploads](https://developers.google.com/youtube/data/guides/using_resumable_upload_protocol)
- [YouTube API Services developer policies](https://developers.google.com/youtube/terms/developer-policies)

This repository is an independent demonstration and is not affiliated with YouTube or Google. The owner has not specified a separate software license.

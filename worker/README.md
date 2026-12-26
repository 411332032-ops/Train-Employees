# AI 對話關卡的 Worker

網站本身是純靜態網頁，沒辦法安全地保管 AI 金鑰。這個 Worker 是中間的代理：網頁把「情境 id 和對話」傳給它，它在伺服器端組好 prompt、用金鑰呼叫 Google Gemini，再把顧客回覆或評分傳回去。金鑰只存在 Cloudflare 的 secret 裡，不會出現在 repo 或網頁。

```
瀏覽器（GitHub Pages）──► Cloudflare Worker ──► Gemini API
```

## 部署（只需要做一次，由你本人操作）

需要 Node.js 22 以上。以下指令都在 `worker/` 資料夾裡執行，用 `npx` 執行 `wrangler`（版本要 4.36.0 以上），不用安裝任何東西到專案。

1. **註冊 Cloudflare 帳號**（免費方案即可）：https://dash.cloudflare.com/sign-up
2. **申請 Gemini API key**：到 Google AI Studio（https://aistudio.google.com/apikey）用 Google 帳號建立 key。**不要把 key 貼到對話、程式碼或任何會 commit 的檔案裡。**
3. **確認模型還能用**：`wrangler.toml` 的 `GEMINI_MODEL` 目前是 `gemini-3.5-flash-lite`（2026-12-27 用真的金鑰試過可以用）。`gemini-2.5-flash` 對新用戶已經下架，會回 404。模型名稱常常換，如果之後又下架或不再免費，到 AI Studio 的模型清單和 https://ai.google.dev/gemini-api/docs/rate-limits 找目前免費的 Flash 系列模型，改這個設定值即可，不用改程式。Gemini 偶爾會回 503「需求量高」，Worker 會等不到 1 秒自動重試一次；如果還是 503，網站才會顯示「AI 服務暫時有問題」，這時手動重試即可。429（額度用完）和其他錯誤不會自動重試。
4. **登入 Cloudflare**：
   ```
   npx wrangler login
   ```
   會開啟瀏覽器請你授權。
5. **存入金鑰**：
   ```
   npx wrangler secret put GEMINI_API_KEY
   ```
   出現提示後貼上第 2 步的 key（畫面不會顯示輸入內容）。
6. **部署**：
   ```
   npx wrangler deploy
   ```
   成功時會印出網址，格式像 `https://train-employees-ai.<你的帳號>.workers.dev`。
7. **把網址填進網站**：編輯專案根目錄的 `js/config.js`，把 `WORKER_URL` 改成上一步的網址（結尾不要加斜線），commit。
8. **讓網站和 Worker 對得上**：Worker 會從已部署的網站讀情境檔，所以要先把 `feat/ai-chat-scenario` 合併並 push 到 `main`，等 GitHub Actions 部署完成後，AI 關卡才會真正可以玩。

`wrangler.toml` 裡的 `ALLOWED_ORIGIN` 只允許 `https://411332032-ops.github.io` 和 `http://localhost:8080` 呼叫；如果網站網址不同，要改成你的網址。

## 免費額度與限制

- Cloudflare Workers 的免費方案每天約 10 萬次請求，這個專案遠低於這個數字。
- Gemini 免費額度有每分鐘與每天的次數上限，數字會被 Google 調整，請以上面第 3 步的頁面為準。一場 5 回合的演練會呼叫 6 次（5 次對話加 1 次評分），所以每天能玩的場數大約是「每日上限 ÷ 6」。超過時網站會顯示「AI 目前忙碌或額度用完」，並提供選項式關卡的連結。
- Worker 對每個 IP 限制 60 秒內最多 10 次請求，避免被拿來當免費的 Gemini 入口。網站的 Origin 檢查只擋得住瀏覽器，這個頻率限制才是對 Gemini 額度的實際保護，所以不要調得太高。
- **不要在這個 Google 專案開啟付費（billing）。** 金鑰只靠免費額度保護，一旦開了付費，被濫用時就會產生費用。
- 免費方案的對話內容可能被 Google 用來改進產品，所以不要讓使用者在對話裡輸入個資或公司機密。

## 本機測試

**不需要金鑰：** 用內建的假 Worker 試畫面。

```
npm run serve          # 一個終端機，網站在 http://localhost:8080
npm run mock:worker    # 另一個終端機，假 Worker 在 http://localhost:8787
```

把 `js/config.js` 的 `WORKER_URL` 暫時改成 `http://localhost:8787`（試完記得改回去）。想試錯誤畫面，可以用 `MOCK_FAIL=busy`、`network`、`blocked` 或 `server` 啟動假 Worker，例如 `MOCK_FAIL=busy npm run mock:worker`。

**用真的 Gemini：** 在 `worker/` 建立 `.dev.vars`（已在 `.gitignore`，不會被 commit），內容兩行：

```
GEMINI_API_KEY=你的key
SITE_ORIGIN=http://localhost:8080
```

然後執行 `npx wrangler dev`（預設也是 8787 埠），再把 `WORKER_URL` 暫時指向它。

## 程式結構

| 檔案 | 責任 |
|---|---|
| `src/index.js` | 路由、CORS、頻率限制，串起下面的模組 |
| `src/site-content.js` | 從已部署的網站讀情境檔和 SOP |
| `src/prompts.js` | 組顧客對話與評分的 prompt |
| `src/gemini.js` | 呼叫 Gemini，並把錯誤分成 busy、blocked、server |
| `src/parse.js` | 解析並限制 Gemini 回傳的 JSON（分數限制在 0 到 100） |

要換模型或換成別家供應商，只需要改 `src/gemini.js`。測試在專案根目錄的 `tests/worker-*.test.js`，用假的 Gemini 回應，不會呼叫真實 API，用 `npm test` 執行。

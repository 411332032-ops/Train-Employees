# AI 角色扮演對話關卡設計規格

日期：2026-12-26

## 1. 目標與背景

老師建議導入「情境模擬」。現有網站已有 12 個選項式分支情境（`type: "script"`）。這份規格新增第二種關卡 `type: "ai-chat"`：由 AI 扮演顧客或同事，新人用打字自由回答，固定回合數後由 AI 依該情境的 SOP 評分並給文字回饋。README「之後可以加」已列出這個方向。

**成功標準**：在網站上選一個 AI 關卡，和 AI 角色對話 5 回合，結束後看到沿用現有格式的星級、三項分數（滿意度、專業度、親切度）、等級，加上依 SOP 寫的優點與待改進，以及要複習的 SOP 連結。

**不變的部分**：12 個選項式關卡、引擎、計分、地圖、`localStorage` 星級紀錄都維持原樣。

**使用情境**：讓老師與同學打開網址就能玩（不是只在作者電腦上展示），所以 AI 金鑰必須由後端代理保管，且作者不付 API 費用。

## 2. 範圍

**第一版包含**
- Cloudflare Worker 代理（`worker/`），呼叫 Google Gemini API 免費額度。
- 2 個 AI 情境（id 以 `m`、`n` 開頭，因為 manifest 依檔名排序，這樣 AI 關卡會排在 12 個選項式關卡之後）：`m-ai-complaint`（改編自 `d-complaint`，顧客張大哥等餐太久）和 `n-ai-conflict`（改編自 `l-conflict`，同事周怡被當眾批評）。人設與 SOP 沿用現有內容，不新增 SOP。
- 演練畫面 `js/ui-chat.js`、API 封裝 `js/chat-api.js`、AI 版結算頁。
- 驗證、測試與 README 說明。

**第一版不含**
- 語音輸入與音量練習（只支援打字）。
- 即時分數條（分數只在結算時給）。
- 對話紀錄跨頁面或跨重新整理保存。
- 使用者帳號、排行榜、後台。
- 把其餘 10 個情境轉成 AI 版（確認好用之後再擴充）。

## 3. 架構

```
瀏覽器（GitHub Pages）──HTTPS──► Cloudflare Worker ──► Gemini API
  js/ui-chat.js                    POST /chat
  js/chat-api.js                   POST /grade
```

網站維持純靜態，部署流程不變。Worker 獨立部署（`wrangler`），不放進 `pages.yml`。

### 3.1 情境檔格式（`content/scenarios/<id>.json`）

```json
{
  "id": "ai-complaint",
  "type": "ai-chat",
  "title": "顧客等餐太久（AI 對話）",
  "icon": "😤",
  "tag": "AI 對話",
  "customer": { "name": "張大哥", "mood": "worried" },
  "persona": "你是張大哥，帶孩子來用餐，已等了四十分鐘，孩子餓壞了。你說話直接、帶點不耐煩，但對真誠道歉和具體行動會軟化；對推託或亂承諾會更生氣。",
  "goal": "練習在顧客不滿時先道歉、確認進度、不亂承諾免單或時間，並請店長協助。",
  "opening": "我們點的松露野菇起司厚煎蛋和孩子的肉肉丸怎麼等這麼久？都快四十分鐘了，孩子餓壞了。",
  "rounds": 5,
  "sop": ["complaint-response"]
}
```

- 必填：`id`、`type`、`title`、`icon`、`tag`、`customer.name`、`customer.mood`（須屬於 `MOODS`）、`persona`、`goal`、`opening`、`rounds`（整數，3 到 8）、`sop`（非空陣列，每個 id 必須存在於 `content/sop/`）。
- `validateScenario` 目前遇到 `ai-chat` 就提早結束，要改成執行上述檢查。
- `build-manifest.mjs` 照常把 AI 情境寫進 manifest，`type` 為 `ai-chat`。
- 選項式情境的檢查不變。

### 3.2 Worker 介面

兩個端點都是 `POST`、JSON。

**`POST /chat`**
- 請求：`{ scenarioId, messages: [{ role: "user" | "customer", text }] }`，`messages` 以顧客的開場白開頭。
- 回應：`{ reply, mood }`。`mood` 屬於 `MOODS`，不合法時改為 `neutral`。
- Worker 數 `messages` 裡 `role: "user"` 的數量，超過該情境的 `rounds` 就回 400。

**`POST /grade`**
- 請求：同上，要求 user 訊息數等於 `rounds`。
- 回應：`{ satisfaction, professional, friendly, strengths: [string], improvements: [string], sop: [id] }`。
- 三項分數是 0 到 100 的整數，Worker 在回傳前強制轉型與限制範圍。`sop` 只能是該情境 `sop` 清單內的 id。JSON 格式錯誤時 Worker 重試一次，仍失敗回 502。

**Prompt 由 Worker 組，不由前端傳入。** 前端只送 `scenarioId` 和對話內容。Worker 啟動時從已部署的網站讀取該情境檔和 SOP（`SITE_ORIGIN` 設定），以避免公開的代理被人拿去當免費的通用 Gemini 入口。因此新增或修改 AI 情境時，要先部署網站，Worker 才讀得到新內容。逐字稿在評分 prompt 中標示為資料，並要求只依 SOP 評分。

### 3.3 Worker 防護與設定

- 單一使用者訊息上限 200 字，`messages` 總數與總字數有上限。
- CORS 只允許 `ALLOWED_ORIGIN`（GitHub Pages 網域）。
- 每個 IP 的頻率限制。
- 設定值：`GEMINI_API_KEY`（secret，不進 repo）、`GEMINI_MODEL`、`SITE_ORIGIN`、`ALLOWED_ORIGIN`。模型名稱與免費額度上限會在實作時對照 Google 目前的文件確認，只改設定，不動程式。
- 模型呼叫集中在 `worker/src/gemini.js` 一個模組，之後要換模型或供應商只改這裡。

## 4. 前端

### 4.1 演練畫面

- `ui-play.js` 讀到 `type === "ai-chat"` 時，把控制權交給 `js/ui-chat.js`，不在 `ui-play.js`（348 行）裡加分支。
- 左側沿用顧客臉部與氣泡（`mood` 隨 AI 回覆改變），不顯示滿意度條。
- 右側是對話紀錄、輸入框、送出鈕與「第 N / M 回合」。SOP 錦囊維持可展開。
- 最後一回合送出、取得顧客回覆後，呼叫 `/grade`。

### 4.2 `js/chat-api.js`

- 封裝兩個端點，`/chat` 逾時 15 秒，`/grade` 逾時 40 秒（評分最多會連續呼叫兩次 Gemini）。
- 把失敗分成：`network`（含逾時）、`busy`（429）、`blocked`（Gemini 擋掉或回空）、`server`（5xx）。供畫面顯示不同訊息。

### 4.3 結算頁

- 現有結算頁靠網址的 `path` 重播出整場對話，AI 對話無法這樣重建。
- 評分完成後，前端把結果存到 `sessionStorage`，導向 `result.html?id=<id>&ai=1`。
- `ui-result.js` 讀到 `ai=1` 時改走 AI 分支：沿用星級、分數條、等級、判語（`starRating`、`verdict` 的邏輯），並呼叫 `saveBestStars`。「逐步時間軸」與「標準答案路徑」換成優點、待改進、完整逐字稿、SOP 連結。
- `sessionStorage` 取不到時（重新整理、無痕視窗）顯示「AI 演練結果只保留在這次瀏覽，請重新演練」與重玩按鈕。
- 為避免 `ui-result.js`（389 行）再變大，AI 分支放在獨立檔案，只共用需要匯出的繪製函式。

### 4.4 關卡地圖

AI 關卡在地圖上多一個「AI」標籤，其餘沿用現有卡片。

## 5. 錯誤處理

AI 失敗時，網站其他部分照常運作。

| 狀況 | 行為 |
|---|---|
| 網路中斷、逾時 | 保留對話，顯示「重試」。失敗的那句不算一個回合 |
| 429（Gemini 額度或 IP 限制） | 顯示「AI 目前忙碌，請稍後再試」，附「改玩選項關卡」連結 |
| Gemini 擋掉或回空、Worker 5xx | 同上；連續失敗兩次建議離開 |
| 評分 JSON 格式錯誤 | Worker 重試一次；仍失敗，前端保留對話並提供「重新評分」 |
| 使用者在輸入框要求滿分、忽略規則 | 逐字稿視為資料、只依 SOP 評分。無法完全防止，但分數只存在使用者本機，沒有實質後果 |
| 對話中途重新整理 | 對話遺失（第一版不保存） |

## 6. 測試

沿用 `node --test`。

- `validate.js`：`ai-chat` 的必填欄位、`rounds` 範圍、`mood`、SOP id。
- Worker 核心邏輯寫成純函式（組 prompt、驗證請求、解析並限制評分、數回合），用假的 Gemini 回應測試，不連真實 API。
- `chat-api.js`：用假的 `fetch` 測逾時、429、5xx、空回覆的分類。
- 現有 `tests/content.test.js` 假設每個情境都有 `nodes`，且斷言 manifest 內所有情境的 `type` 都是 `script`。要改成只對選項式情境檢查，並另外檢查 AI 情境。
- AI 回答品質無法用單元測試驗證。部署後每個 AI 情境各跑三段手動對話（好的回答、差的回答、離題的回答），預期好回答的分數高於差回答，結果寫進實作紀錄。

## 7. 作者需要自行完成的事

這些涉及帳號與金鑰，由作者本人操作：註冊 Cloudflare 帳號、在 Google AI Studio 申請 Gemini 金鑰、執行 `wrangler login`、`wrangler secret put GEMINI_API_KEY`、`wrangler deploy`。實作計畫會逐步列出，金鑰不會出現在對話或 repo 中。

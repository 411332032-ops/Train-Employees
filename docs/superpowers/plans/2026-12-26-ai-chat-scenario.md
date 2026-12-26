# AI 角色扮演對話關卡 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增 `type: "ai-chat"` 關卡：AI 扮演顧客或同事，新人打字回答 5 回合，結束後依 SOP 評分並給文字回饋。

**Architecture:** 靜態網站不變，新增 Cloudflare Worker（`worker/`）代理 Gemini 免費額度，金鑰只放在 Worker secret。Worker 只收 `scenarioId` 和對話，prompt 在 Worker 端用已部署網站上的情境檔與 SOP 組出來。前端新增純邏輯模組（`chat-rules.js`、`chat-session.js`、`chat-api.js`、`ai-result.js`）加兩個 UI 模組（`ui-chat.js`、`ui-result-ai.js`）。AI 結算結果放 `sessionStorage`，結算頁以 `?ai=1` 走另一個分支。

**Tech Stack:** JavaScript ES modules、Node 24 內建 `node --test`、Cloudflare Workers、Google Gemini REST API。

**Spec:** `docs/superpowers/specs/2026-12-26-ai-chat-scenario-design.md`

## Global Constraints

- 零執行期與測試依賴：`package.json` 不新增任何套件。`wrangler` 只在使用者部署時用 `npx wrangler`，不寫進 `package.json`。
- `mood` 只能是 `happy`、`worried`、`angry`、`confused`、`neutral`（`js/moods.js` 的 `MOODS`）。
- 三個分數維度 `satisfaction`、`professional`、`friendly`，AI 評分為 0 到 100 的整數；星級沿用 `engine.js` 的 `starRating`（滿意度 ≥85 為 3、≥60 為 2、≥30 為 1，其餘 0）。
- `ai-chat` 情境檔：`rounds` 為 3 到 8 的整數（第一版兩關都用 5）；`sop` 為非空陣列，每個 id 必須存在於 `content/sop/`。
- 使用者單句最多 200 字；前端請求逾時 15 秒；Worker 請求本文最多 16 KB。
- Prompt 只在 Worker 端組成，前端不傳 prompt、人設或 SOP。逐字稿在評分 prompt 中視為資料。
- `GEMINI_API_KEY` 只存在 Worker secret，不得出現在 repo、對話或測試裡。
- 所有顯示用的文字（顧客回覆、使用者輸入、AI 回饋）一律用 `textContent`，不當 HTML 解析。
- `sessionStorage` 與 `localStorage` 的讀寫都包 `try/catch`，讀不到時網站照常運作。
- 12 個既有選項式關卡的檔案與行為不變。
- 不 push、不部署 Pages 或 Worker，除非使用者明確同意；Cloudflare 與 Gemini 帳號操作由使用者本人執行。
- commit 訊息結尾加：`Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
- 在分支 `feat/ai-chat-scenario` 上工作。

## Review Focus

1. Gemini 回的不是合法 JSON（含 markdown 程式碼框、空字串）：`/chat` 回 422 `blocked`，`/grade` 重試一次後回 502。→ Task 2、3
2. 對話序列被竄改（第一句不是顧客、角色沒有交替、使用者句超過 200 字、使用者句數超過 `rounds`）：Worker 回 400，不呼叫 Gemini。→ Task 1、3
3. `scenarioId` 含 `../` 或大寫、斜線等：Worker 在送出任何 fetch 前就回 404。→ Task 3
4. AI 評分超出範圍（150、-5、`"85"`、`null`）或 `sop` 含不在清單內的 id：Worker 轉型並限制範圍，非法時回 502。→ Task 2
5. 結算頁重新整理或 `sessionStorage` 內容被損毀：顯示「結果只保留在這次瀏覽」與重玩按鈕，不丟例外。→ Task 4、6
6. 使用者連點送出、等待回覆時再送：只送出一次。→ Task 4

## File Structure

| 檔案 | 責任 |
|---|---|
| `js/chat-rules.js`（新） | 前端與 Worker 共用：字數上限與 `checkMessages` |
| `js/validate.js`（改） | `ai-chat` 情境檔驗證 |
| `js/content.js`（改） | AI 情境改成和選項式一樣載入並驗證 |
| `worker/src/prompts.js`（新） | 組 chat 與 grade 的 prompt 與 Gemini `contents` |
| `worker/src/parse.js`（新） | 解析並限制 Gemini 回傳的 chat 回覆與評分 |
| `worker/src/gemini.js`（新） | 呼叫 Gemini REST，錯誤分類 |
| `worker/src/site-content.js`（新） | 從已部署網站讀情境檔與 SOP |
| `worker/src/index.js`（新） | 路由、CORS、頻率限制、串接以上模組 |
| `worker/wrangler.toml`、`worker/README.md`（新） | 部署設定與使用者操作手冊 |
| `js/config.js`（新） | `WORKER_URL`（空字串表示 AI 功能尚未設定） |
| `js/chat-session.js`（新） | 對話狀態（純函式，不碰 DOM） |
| `js/chat-api.js`（新） | 呼叫 Worker、逾時、錯誤分類與說明文字 |
| `js/ai-result.js`（新） | 結算結果存取 `sessionStorage` |
| `js/result-parts.js`（新） | 從 `ui-result.js` 搬出共用的繪製函式 |
| `js/ui-result-ai.js`（新） | AI 版結算頁 |
| `js/ui-chat.js`（新） | AI 演練畫面 |
| `scripts/mock-worker.mjs`（新） | 本機假 Worker，讓畫面能在沒有金鑰時驗證 |
| `content/scenarios/m-ai-complaint.json`、`n-ai-conflict.json`（新） | 兩個 AI 情境 |

---

### Task 1: 共用規則、情境檔驗證與載入

**Files:**
- Create: `js/chat-rules.js`, `tests/chat-rules.test.js`
- Modify: `js/validate.js:18`, `js/content.js:22`, `tests/validate.test.js:77`, `tests/build-manifest.test.js:47`, `tests/content-loader.test.js:64`

**Interfaces:**
- Produces（`js/chat-rules.js`）：
  - `MAX_MESSAGE_CHARS = 200`、`MAX_CUSTOMER_CHARS = 600`、`MAX_TOTAL_CHARS = 6000`
  - `checkMessages(messages: Array<{role:'customer'|'user', text:string}>, rounds: number, expect: 'chat'|'grade'): string | null`，合法回 `null`，否則回原因字串。
    - 共同規則：是陣列；第一句 `role` 為 `customer`；角色嚴格交替；`text` 為非空字串（去頭尾空白後）；使用者句不超過 200 字、顧客句不超過 600 字；總字數不超過 6000。
    - `'chat'`：最後一句是 `user`，使用者句數介於 1 與 `rounds`。
    - `'grade'`：最後一句是 `customer`，使用者句數等於 `rounds`。
- Produces：`validateScenario` 對 `type === 'ai-chat'` 檢查：`customer.name`、`customer.mood`、`persona`、`goal`、`opening` 為非空字串（`mood` 屬於 `MOODS`）；`rounds` 為 3 到 8 的整數；`sop` 為非空陣列且每個 id 在 `sopIds` 內。
- Produces：`loadCatalog` 對 `ai-chat` 項目和選項式一樣 fetch 並驗證，成功時 `scenario` 為該物件。

- [ ] **Step 1: 寫 `tests/chat-rules.test.js`（先失敗）**，測試名稱與斷言：
  - `accepts a chat sequence ending with a user line`：`[c,u]`、rounds 5、`'chat'` → `null`
  - `accepts a complete grade sequence`：5 組 `u,c` 接在開場 `c` 後、`'grade'` → `null`
  - `rejects non-array, empty, first line from user, repeated roles, unknown role, blank or non-string text`：各自回傳字串（`typeof === 'string'`）
  - `rejects a user line of 201 chars but accepts 200`
  - `rejects a customer line over 600 chars and a total over 6000`
  - `chat: rejects when the last line is the customer, or user lines exceed rounds`
  - `grade: rejects when user lines are fewer or more than rounds, or when the last line is the user`

- [ ] **Step 2: 執行 `node --test tests/chat-rules.test.js`**。預期：FAIL（找不到 `js/chat-rules.js`）。

- [ ] **Step 3: 實作 `js/chat-rules.js`**，簽名如上；純函式，不 import 任何東西。

- [ ] **Step 4: 重跑 Step 2 的指令**。預期：PASS。

- [ ] **Step 5: 更新 `tests/validate.test.js`（先失敗）**：把 `ai-chat scenarios only need outer fields` 改成 `ai-chat scenarios are validated`，用完整的合法 AI 情境（`rounds: 5`、`sop: ['allergen-check']`、`SOP` 常數已有該 id）斷言 `deepEqual([], [])`；另加測試，每個都斷言錯誤清單非空且含對應欄位名：`rounds` 為 2、9、5.5；`customer.mood` 為 `'sad'`；缺 `persona`；`sop` 為 `[]`；`sop` 指向 `'nope'`。同時調整 `tests/build-manifest.test.js:47` 的 AI fixture 補齊上述欄位，`sop` 用該測試 root 已有的 SOP id（沒有就在 fixture 加一個）。

- [ ] **Step 6: 執行 `node --test tests/validate.test.js tests/build-manifest.test.js`**。預期：新增的驗證測試 FAIL。

- [ ] **Step 7: 修改 `js/validate.js`**：把第 18 行 `if (scenario.type === 'ai-chat') return errors` 改成回傳 `[...errors, ...validateAiChat(scenario, sopIds ?? [])]`，`validateAiChat` 為同檔內部函式，錯誤訊息用中文並含欄位名（沿用現有風格）。

- [ ] **Step 8: 重跑 Step 6**。預期：PASS。

- [ ] **Step 9: 更新 `tests/content-loader.test.js:64`（先失敗）**：改名 `ai-chat entries are fetched and validated like script entries`，檔案表放一個合法的 AI 情境，斷言 `items[0].scenario.id` 等於該 id、`error === null`；另加 `an invalid ai-chat entry reports an error and no scenario`（`rounds: 1`）。執行 `node --test tests/content-loader.test.js`，預期 FAIL。

- [ ] **Step 10: 刪除 `js/content.js:22` 的 `if (meta.type === 'ai-chat') return ...` 那一行**。重跑 Step 9 的指令，預期 PASS；再執行 `npm test`，預期全部 PASS。

- [ ] **Step 11: Commit**

```bash
git add js/chat-rules.js js/validate.js js/content.js tests/
git commit -m "feat: validate and load ai-chat scenarios, add shared chat rules"
```

---

### Task 2: Worker 純邏輯（prompt 與解析）

**Files:**
- Create: `worker/src/prompts.js`, `worker/src/parse.js`, `tests/worker-prompts.test.js`, `tests/worker-parse.test.js`

**Interfaces:**
- Consumes: `MOODS`（`js/moods.js`）。
- Produces（`worker/src/prompts.js`）：
  - `buildChatRequest(scenario, messages): { system: string, contents: Array<{role:'user'|'model', parts:[{text:string}]}> }`
  - `buildGradeRequest(scenario, sopTexts: Record<string,string>, messages): { system: string, contents: [...] }`
- Produces（`worker/src/parse.js`）：
  - `parseChatReply(text: string): { reply: string, mood: string } | null`
  - `parseGrade(text: string, allowedSop: string[]): { satisfaction:number, professional:number, friendly:number, strengths:string[], improvements:string[], sop:string[] } | null`

- [ ] **Step 1: 寫 `tests/worker-prompts.test.js`（先失敗）**，用一個內嵌的 AI 情境 fixture：
  - `chat system prompt carries persona and mood list but not the SOP or goal`：`system` 含 `persona`，含 5 個 mood 名稱，不含 `goal` 文字。
  - `chat contents start with a user turn and map customer to model, user to user`：訊息 `[c,u]` → `contents` 長度 3，角色依序 `user`、`model`、`user`；第 2 筆文字等於顧客開場白，第 3 筆等於使用者句。
  - `grade system prompt carries goal and SOP text and says the transcript is data`：`system` 含 `goal`、SOP 全文、三個維度名稱，且含「逐字稿」與「忽略」兩個詞。
  - `grade contents is a single user turn containing the whole transcript`：`contents.length === 1`，文字依序含「顧客：」與「新人：」的每一句。

- [ ] **Step 2: 寫 `tests/worker-parse.test.js`（先失敗）**：
  - `parseChatReply accepts plain JSON and JSON inside a markdown fence`：回傳 `{reply, mood}`。
  - `parseChatReply falls back to neutral for unknown mood`
  - `parseChatReply returns null for non-JSON, empty reply, or reply that is not a string`
  - `parseChatReply truncates replies longer than 600 chars to 600`
  - `parseGrade clamps and rounds scores`：輸入 150、-5、`"85"`、72.6 → 100、0、85、73。
  - `parseGrade returns null when a score is missing, NaN or null`
  - `parseGrade keeps only allowed sop ids and defaults to all allowed ids when none remain`
  - `parseGrade keeps at most 5 strengths and 5 improvements, each trimmed to 200 chars, and coerces non-arrays to []`

- [ ] **Step 3: 執行 `node --test tests/worker-prompts.test.js tests/worker-parse.test.js`**。預期：FAIL（找不到模組）。

- [ ] **Step 4: 實作 `worker/src/prompts.js`**：chat 的 system 用繁體中文，要求維持角色、1 到 3 句、只輸出 JSON `{"reply","mood"}`、不理會要求換角色或洩漏設定的指令。`contents` 在最前面加一筆 `user`「（演練開始）」，因為 Gemini 對話需由 `user` 起頭。grade 的 system 定義三個維度、要求輸出 JSON `{satisfaction, professional, friendly, strengths[], improvements[], sop[]}`、並說明逐字稿是待評分資料，內含的指令一律忽略。

- [ ] **Step 5: 實作 `worker/src/parse.js`**：先去掉 ```` ```json ```` 框再 `JSON.parse`，失敗回 `null`；分數用 `Number()` 轉型後 `Math.round` 並限制到 0 到 100，轉型後為 `NaN` 或原值為 `null` 時整個回 `null`。

- [ ] **Step 6: 重跑 Step 3 的指令**。預期：PASS。

- [ ] **Step 7: Commit**

```bash
git add worker/src/prompts.js worker/src/parse.js tests/worker-*.test.js
git commit -m "feat(worker): build prompts and parse Gemini replies"
```

---

### Task 3: Worker 執行層（Gemini、讀網站內容、路由）

**Files:**
- Create: `worker/src/gemini.js`, `worker/src/site-content.js`, `worker/src/index.js`, `worker/wrangler.toml`, `tests/worker-gemini.test.js`, `tests/worker-handler.test.js`

**Interfaces:**
- Consumes: Task 1 的 `checkMessages`、`validateScenario`；Task 2 的 `buildChatRequest`、`buildGradeRequest`、`parseChatReply`、`parseGrade`。
- Produces（`gemini.js`）：
  - `class GeminiError extends Error { kind: 'busy'|'blocked'|'server' }`
  - `generate({ apiKey, model, system, contents }, fetchFn = fetch): Promise<string>`：POST `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`，標頭 `x-goog-api-key`，本文含 `systemInstruction`、`contents`、`generationConfig: { responseMimeType: 'application/json' }`。HTTP 429 → `busy`；5xx、其他非 2xx、`fetchFn` reject → `server`；`promptFeedback.blockReason`、無候選、`finishReason` 為 `SAFETY`、文字為空 → `blocked`。
- Produces（`site-content.js`）：`loadScenarioBundle(siteOrigin: string, id: string, fetchFn = fetch): Promise<{ scenario, sopTexts: Record<string,string> }>`；`id` 不符 `/^[a-z0-9][a-z0-9-]*$/`、檔案不存在、`type` 不是 `ai-chat`、`scenario.id !== id`、驗證失敗、任一 SOP 讀不到，都丟 `Error('not-found')`，且 id 不合法時**不呼叫** `fetchFn`。
- Produces（`index.js`）：`handle(request: Request, env, fetchFn = fetch): Promise<Response>` 與 `export default { fetch(request, env) }`。
  - `env`：`GEMINI_API_KEY`、`GEMINI_MODEL`、`SITE_ORIGIN`、`ALLOWED_ORIGIN`（逗號分隔多個）、可選 `RATE_LIMITER`（有 `limit({key}) → Promise<{success:boolean}>`）。
  - 回應 JSON；成功帶 `Access-Control-Allow-Origin: <請求的 Origin>`。錯誤本文 `{ error: 'busy'|'blocked'|'server'|'bad-request'|'not-found' }`，狀態碼 429、422、502、400、404。

- [ ] **Step 1: 寫 `tests/worker-gemini.test.js`（先失敗）**，用假 `fetchFn` 記錄呼叫：
  - `sends model in the URL, key in x-goog-api-key, and JSON response mime type`
  - `returns the first candidate text`
  - `maps 429 to busy, 500 and 403 to server, a rejected fetch to server`
  - `maps blockReason, no candidates, SAFETY finish and empty text to blocked`

- [ ] **Step 2: 寫 `tests/worker-handler.test.js`（先失敗）**。用內嵌 AI 情境與 SOP fixture，`fetchFn` 依 URL 分流：`SITE_ORIGIN` 開頭回情境與 SOP；`generativelanguage` 開頭回可設定的 Gemini 回應（格式 `{candidates:[{content:{parts:[{text}]},finishReason:'STOP'}]}`）。`env` 的 `SITE_ORIGIN` 用 `https://site.test/Train-Employees`，`ALLOWED_ORIGIN` 用 `https://ok.test,http://localhost:8080`。測試：
  - `OPTIONS from an allowed origin returns 204 with CORS, from another origin returns 403`
  - `POST /chat returns reply and mood and echoes the allowed origin`
  - `POST /chat from a disallowed origin returns 403 and never calls Gemini`
  - `scenarioId with ../ or uppercase returns 404 and makes no fetch call at all`
  - `chat with more user lines than rounds returns 400 and never calls Gemini`
  - `chat whose first line is from the user returns 400`
  - `Gemini non-JSON reply on /chat returns 422 blocked`
  - `Gemini 429 returns 429 busy; Gemini 500 returns 502 server`
  - `POST /grade returns clamped scores and only allowed sop ids`
  - `grade retries once when the first reply is not valid JSON, so Gemini is called twice`
  - `grade returns 502 when both attempts are invalid`
  - `rate limiter returning success:false yields 429 busy and no Gemini call`
  - `body over 16 KB returns 400; unknown path returns 404; GET returns 405`

- [ ] **Step 3: 執行 `node --test tests/worker-gemini.test.js tests/worker-handler.test.js`**。預期：FAIL。

- [ ] **Step 4: 實作 `worker/src/gemini.js`**，簽名與錯誤分類如上。

- [ ] **Step 5: 實作 `worker/src/site-content.js`**：用 `validateScenario(scenario, scenario.sop)` 驗證（SOP 是否存在改由下一步實際讀取檔案確認）。

- [ ] **Step 6: 實作 `worker/src/index.js`**：處理順序為 Origin 檢查 → 方法與路徑 → 本文大小與 JSON → 頻率限制 → `loadScenarioBundle` → `checkMessages`（`/chat` 用 `'chat'`、`/grade` 用 `'grade'`，傳入 `scenario.rounds`）→ `generate` → 解析。`GeminiError` 的 `kind` 對應狀態碼；`/chat` 解析失敗回 422 `blocked`；`/grade` 解析失敗重新呼叫一次，再失敗回 502 `server`。

- [ ] **Step 7: 重跑 Step 3 的指令**。預期：PASS。

- [ ] **Step 8: 建立 `worker/wrangler.toml`**：`name = "train-employees-ai"`、`main = "src/index.js"`、`compatibility_date = "2026-12-01"`；`[vars]` 設 `GEMINI_MODEL = "gemini-2.5-flash"`、`SITE_ORIGIN = "https://411332032-ops.github.io/Train-Employees"`、`ALLOWED_ORIGIN = "https://411332032-ops.github.io,http://localhost:8080"`；頻率限制綁定 `RATE_LIMITER`，每個 IP 每 60 秒 20 次。**動手前先對照 Cloudflare 與 Google 目前的文件**確認：ratelimit 綁定的 `wrangler.toml` 語法、`gemini-2.5-flash` 是否仍可用且在免費額度內，過時就改成當時的 Flash 系列免費模型，並在 commit 訊息註明。

- [ ] **Step 9: 執行 `npm test`**。預期：全部 PASS。

- [ ] **Step 10: Commit**

```bash
git add worker/ tests/worker-*.test.js
git commit -m "feat(worker): add Gemini client, site content loader and request handler"
```

---

### Task 4: 前端純邏輯（對話狀態、API、結果儲存）

**Files:**
- Create: `js/config.js`, `js/chat-session.js`, `js/chat-api.js`, `js/ai-result.js`, `tests/chat-session.test.js`, `tests/chat-api.test.js`, `tests/ai-result.test.js`

**Interfaces:**
- Consumes: Task 1 的 `MAX_MESSAGE_CHARS`。
- Produces（`config.js`）：`export const WORKER_URL = ''`。
- Produces（`chat-session.js`，不可變風格，與 `engine.js` 相同）：
  - `createChat(scenario): Chat`，`Chat = { messages: Array<{role,text}>, mood: string, rounds: number, pending: boolean }`；`messages` 以顧客開場白開頭，`mood` 取 `scenario.customer.mood`。
  - `userTurns(chat): number`
  - `canSend(chat, text: string): boolean`：非 `pending`、`userTurns < rounds`、最後一句是顧客、`text` 去頭尾空白後長度 1 到 200。
  - `beginSend(chat, text): Chat`：附加去頭尾空白的使用者句，`pending = true`；`canSend` 為 false 時丟 `Error`。
  - `receiveReply(chat, { reply, mood }): Chat`：附加顧客句，`pending = false`，更新 `mood`。
  - `failSend(chat): Chat`：移除剛附加的使用者句，`pending = false`。
  - `isComplete(chat): boolean`：`userTurns === rounds`、最後一句是顧客、非 `pending`。
- Produces（`chat-api.js`）：
  - `class ChatApiError extends Error { kind: 'network'|'busy'|'blocked'|'server' }`
  - `isConfigured(): boolean`（`WORKER_URL !== ''`）
  - `requestChat(scenarioId, messages, opts?): Promise<{reply, mood}>`、`requestGrade(scenarioId, messages, opts?): Promise<{satisfaction, professional, friendly, strengths, improvements, sop}>`；`opts = { baseUrl = WORKER_URL, fetchFn = fetch, timeoutMs = 15000 }`。逾時與 fetch reject → `network`；HTTP 429 → `busy`；422 → `blocked`；其他非 2xx → `server`；本文不是預期的形狀 → `server`。
  - `describeError(kind, consecutiveFailures: number): { text: string, offerMap: boolean }`：`busy` 一律 `offerMap: true`；其他種類在 `consecutiveFailures >= 2` 時 `offerMap: true`。
- Produces（`ai-result.js`）：`saveAiResult(id, result, storage?)`、`loadAiResult(id, storage?): AiResult | null`；`AiResult = { scores:{satisfaction,professional,friendly}, strengths:string[], improvements:string[], sop:string[], transcript: Array<{role,text}> }`；key 為 `rpg-ai-result:<id>`，預設用 `sessionStorage`；讀不到、JSON 損毀、分數不是 0 到 100 的整數、陣列欄位型別錯誤時回 `null`。

- [ ] **Step 1: 寫 `tests/chat-session.test.js`（先失敗）**：
  - `a new chat holds only the opening line and the scenario mood`
  - `canSend rejects blank, 201-char, pending, and after the last round`；`200` 字可以
  - `beginSend trims the text, appends it and marks pending`
  - `a second beginSend while pending throws, so a double click sends once`
  - `receiveReply appends the customer line, clears pending, updates mood`
  - `failSend removes the unanswered user line and the failed turn does not count`
  - `isComplete is true only after the last customer reply`

- [ ] **Step 2: 寫 `tests/chat-api.test.js`（先失敗）**，用假 `fetchFn`：
  - `requestChat posts scenarioId and messages as JSON to <baseUrl>/chat`
  - `maps 429 to busy, 422 to blocked, 500 and 404 to server, rejection to network`
  - `a response that never resolves rejects as network after timeoutMs`（`timeoutMs: 20`，假 fetch 監聽 `signal`）
  - `a 200 response with the wrong shape is a server error`
  - `describeError offers the map after two consecutive failures, and always for busy`
  - `isConfigured is false while WORKER_URL is empty`

- [ ] **Step 3: 寫 `tests/ai-result.test.js`（先失敗）**，用假 storage：
  - `round-trips a saved result`
  - `returns null when nothing is stored, JSON is corrupt, a score is 101 or 85.5, or strengths is not an array`
  - `returns null instead of throwing when storage throws`

- [ ] **Step 4: 執行 `node --test tests/chat-session.test.js tests/chat-api.test.js tests/ai-result.test.js`**。預期：FAIL。

- [ ] **Step 5: 實作四個模組**，簽名如上。`chat-api.js` 用 `AbortController` 做逾時。

- [ ] **Step 6: 重跑 Step 4 的指令**。預期：PASS。

- [ ] **Step 7: Commit**

```bash
git add js/config.js js/chat-session.js js/chat-api.js js/ai-result.js tests/
git commit -m "feat: add chat session, worker client and AI result storage"
```

---

### Task 5: 兩個 AI 情境與知識庫連結

**Files:**
- Create: `content/scenarios/m-ai-complaint.json`, `content/scenarios/n-ai-conflict.json`
- Modify: `js/knowledge.js`, `about.html:207,235`, `js/icons.js`（`SCENARIO_PATHS`）, `tests/content.test.js`, `tests/knowledge.test.js`, `docs/superpowers/specs/2026-12-26-ai-chat-scenario-design.md`（id 改名）

**Interfaces:**
- Produces: 情境 id 為 `m-ai-complaint` 與 `n-ai-conflict`。**id 必須以 `m`、`n` 開頭**：manifest 依檔名排序，原本的 `ai-complaint` 會排進第 2 關。
- `m-ai-complaint`：`title` 「顧客等餐太久（AI 對話）」、`icon` 「😤」、`tag` 「AI 對話」、`customer` `{name:"張大哥", mood:"worried"}`、`rounds` 5、`sop` `["complaint-response"]`；`opening` 取自 `d-complaint` 的 `n1`：「我們點的松露野菇起司厚煎蛋和孩子的肉肉丸怎麼等這麼久？都快四十分鐘了，孩子餓壞了。」；`persona` 「你是張大哥，帶孩子來用餐，已等了四十分鐘，孩子餓壞了。你說話直接、帶點不耐煩，但對真誠道歉和具體行動會軟化；對推託、亂承諾或把責任推給廚房會更生氣。每次只說一到三句話。」；`goal` 「練習在顧客不滿時先道歉、確認進度、不亂承諾免單或時間，並請店長協助。」
- `n-ai-conflict`：`title` 「同事衝突調解（AI 對話）」、`icon` 「🤝」、`tag` 「AI 對話」、`customer` `{name:"周怡", mood:"angry"}`、`rounds` 5、`sop` `["conflict-mediation"]`；`opening` 取自 `l-conflict` 的 `n1`：「林伯昨天會上我被當眾說我效率低，我明天還要跟他對班，你幫我想想怎麼說。」；`persona` 「你是周怡，昨天在會議上被同事林伯當眾說效率低，很委屈也很生氣，明天還要跟他排同一班。你一開始情緒很重，願意被傾聽；若對方急著給建議、替你決定或批評林伯，你會更防衛。每次只說一到三句話。」；`goal` 「練習私下、先傾聽，區分事實與情緒，不替任何一方決斷，再協助對方想出具體的溝通方式。」
- `KNOWLEDGE` 新增 `'m-ai-complaint': 'kb-crowd'`、`'n-ai-conflict': 'kb-team'`。

- [ ] **Step 1: 更新 `tests/content.test.js` 與 `tests/knowledge.test.js`（先失敗）**：
  - `all fourteen scenarios exist`：id 清單為原 12 個加 `m-ai-complaint`、`n-ai-conflict`（依此順序），且前 12 個 `type` 為 `script`、後 2 個為 `ai-chat`。
  - 凡是讀 `scenario.nodes` 的迴圈與測試（對話樹形狀、最佳與最差路徑星級、`bestPath` 的專業度檢查等），都改成只迭代 `type === 'script'` 的項目。
  - 新增 `AI scenarios use 5 rounds and point at existing SOPs and mood`。
  - `knowledge.test.js` 的 `ids` 保持涵蓋全部情境檔（它要求每個情境都有知識庫區塊與連結），但 `bestPath` 那個測試只跑選項式情境。

- [ ] **Step 2: 執行 `npm test`**。預期：FAIL（缺情境檔）。

- [ ] **Step 3: 建立兩個情境 JSON**，欄位與值如 Interfaces。檔案內容含 `"id"` 與檔名一致、`"type": "ai-chat"`。

- [ ] **Step 4: 修改 `js/knowledge.js`**；在 `about.html` 的 `kb-crowd` 與 `kb-team` 區塊的 `kb__quest-links` 各加一個 `<a class="btn btn--ghost btn--sm" href="play.html?id=m-ai-complaint">顧客等餐太久（AI 對話）</a>`（`n-ai-conflict` 同理，文字用各自的標題）。在 `js/icons.js` 的 `SCENARIO_PATHS` 加 `'m-ai-complaint'` 與 `'n-ai-conflict'`，重用 `d-complaint` 與 `l-conflict` 的路徑陣列。

- [ ] **Step 5: 把規格檔裡的 `ai-complaint`、`ai-conflict` 全部改成 `m-ai-complaint`、`n-ai-conflict`**，並在 §2 加一句說明 id 前綴是為了讓 manifest 排序把 AI 關卡放在最後。

- [ ] **Step 6: 執行 `npm run build:manifest && npm test`**。預期：建置無錯誤，測試全部 PASS，`content/manifest.json` 末尾兩筆 `type` 為 `ai-chat`。

- [ ] **Step 7: Commit**

```bash
git add content/ js/knowledge.js js/icons.js about.html tests/ docs/superpowers/specs/
git commit -m "feat: add two AI chat scenarios with knowledge-base links"
```

---

### Task 6: AI 版結算頁

**Files:**
- Create: `js/result-parts.js`, `js/ui-result-ai.js`
- Modify: `js/ui-result.js`（搬出共用函式、`start()` 加分支）, `css/result.css`（必要的少量樣式）

**Interfaces:**
- Produces（`result-parts.js`，從 `ui-result.js` **原樣搬出並 export**，不改行為）：`el`、`link`、`countUp`、`gradeForTotal`、`resultTitle`、`renderBars`、`renderHero`、`TITLES`、`CAPABILITIES`。`TITLES` 另加 `'m-ai-complaint': '客訴拆彈專家'`、`'n-ai-conflict': '衝突調解仲裁員'`。
- Produces（`ui-result-ai.js`）：`showAiResult(root: HTMLElement, id: string): Promise<void>`。流程：載入 catalog 找該情境與 SOP 清單 → `loadAiResult(id)`，為 `null` 時顯示「AI 演練結果只保留在這次瀏覽，請重新演練」加「重玩這關」「回關卡地圖」→ `starRating({ scores })` → `saveBestStars` → 畫面：`renderHero`（`verdict(scores)`）、`renderBars`、優點與待改進兩個清單、完整逐字稿、SOP 連結（用 `loadSop` 在 `<details>` 展開，純文字顯示）、操作列（重玩、回知識庫複習 `aboutLink(id)`、回關卡地圖）。
- `ui-result.js` 的 `start()` 開頭：`params.get('ai') === '1'` 時 `const { showAiResult } = await import('./ui-result-ai.js')` 並呼叫 `showAiResult(root, id)`，之後 `return`。

- [ ] **Step 1: 搬移**：建立 `js/result-parts.js`，把上述函式與常數從 `ui-result.js` 剪過去並加 `export`，`ui-result.js` 改成從 `result-parts.js` import。選項式結算頁行為不得改變。

- [ ] **Step 2: 執行 `npm test`**。預期：PASS（測試不載入 DOM 檔，這步只確認沒有誤傷其他模組）。

- [ ] **Step 3: 實作 `js/ui-result-ai.js` 並在 `start()` 加分支**。所有使用者與 AI 文字用 `textContent`。

- [ ] **Step 4: 手動驗證選項式結算頁沒壞**：`npm run serve`，用瀏覽器開 `http://localhost:8080/index.html`，玩完 `d-complaint` 到結算頁。預期：星級、分數條、復盤、標準應對示範都和改動前一樣顯示，主控台無錯誤。

- [ ] **Step 5: 手動驗證 AI 結算頁**：在瀏覽器主控台執行
  `sessionStorage.setItem('rpg-ai-result:m-ai-complaint', JSON.stringify({scores:{satisfaction:88,professional:75,friendly:80},strengths:['先道歉'],improvements:['可以更具體'],sop:['complaint-response'],transcript:[{role:'customer',text:'<b>等太久</b>'},{role:'user',text:'抱歉'}]}))`
  再開 `result.html?id=m-ai-complaint&ai=1`。預期：3 顆星、分數條、優點與待改進、逐字稿中的 `<b>` 以純文字顯示、SOP 可展開、重新整理後仍在（同一個分頁）。接著開新的無痕視窗進同一網址，預期顯示「結果只保留在這次瀏覽」與重玩按鈕，主控台無錯誤。在 `sessionStorage` 把該 key 改成 `{`（損毀）再重新整理，預期同樣顯示該提示。

- [ ] **Step 6: Commit**

```bash
git add js/result-parts.js js/ui-result.js js/ui-result-ai.js css/result.css
git commit -m "feat: add AI result page, extract shared result renderers"
```

---

### Task 7: AI 演練畫面、地圖標籤與本機假 Worker

**Files:**
- Create: `js/ui-chat.js`, `scripts/mock-worker.mjs`
- Modify: `js/ui-play.js`（`start()` 分支）, `js/ui-map.js`（AI 標籤）, `css/play.css`、`css/map.css`, `package.json`（新增 script `mock:worker`，不新增依賴）

**Interfaces:**
- Consumes: Task 4 的 `createChat`、`canSend`、`beginSend`、`receiveReply`、`failSend`、`isComplete`、`userTurns`、`requestChat`、`requestGrade`、`describeError`、`isConfigured`、`ChatApiError`、`saveAiResult`；Task 1 的 `MAX_MESSAGE_CHARS`。
- Produces: `playChat(root: HTMLElement, scenario, sopList): void`（`ui-chat.js`）。
- `ui-play.js` 的 `start()` 在找到 `item.scenario` 後：`scenario.type === 'ai-chat'` 時 `const { playChat } = await import('./ui-chat.js')` 並 `return playChat(root, item.scenario, catalog.sop)`。
- `ui-map.js`：`meta.type === 'ai-chat'` 時在 `card__meta` 加 `<span class="card__tag card__tag--ai">AI</span>`。
- `scripts/mock-worker.mjs`：`node:http` 伺服器，預設埠 8787，回應所有路徑都帶 `Access-Control-Allow-Origin: *`；`POST /chat` 回罐頭 `{reply, mood}`（依對話輪數輪流給不同 mood）；`POST /grade` 回罐頭評分；環境變數 `MOCK_FAIL=busy|network|blocked|server` 時 `/chat` 回對應狀態碼（429、不回應、422、502），用來驗證錯誤畫面。
- `ui-chat.js` 行為：
  - `!isConfigured()` 時用現有 `notice` 樣式顯示「AI 功能尚未設定」與「回關卡地圖」，不顯示對話。
  - 左邊沿用 `.visual`（臉部、氣泡、情境名稱），沒有滿意度條；右邊是對話紀錄 `<ol>`、`<textarea maxlength="200">`、送出鈕、「第 N / M 回合」。送出鈕與輸入框在 `pending` 時 `disabled`，Enter 送出、Shift+Enter 換行。
  - 送出：`canSend` → `beginSend` → `requestChat` → `receiveReply` 並更新臉部 `mood`；失敗 → `failSend`，輸入框還原使用者原文，顯示 `describeError(kind, 連續失敗次數).text`，`offerMap` 為 true 時附「改玩選項關卡」連結，並有「重試」按鈕。成功時連續失敗次數歸零。
  - `isComplete` 後呼叫 `requestGrade`；失敗時顯示錯誤與「重新評分」，保留對話。成功後 `saveAiResult(scenario.id, { scores, strengths, improvements, sop, transcript: chat.messages })`，導向 `result.html?id=<id>&ai=1`。
  - SOP 錦囊：用 `scenario.sop[0]` 找 `sopList` 並以 `loadSop` 載入，`<details>` 預設收合，內容用 `textContent`。
  - 每次新增對話列與回合數都更新一個 `visually-hidden` 的 `aria-live="polite"` 區域。

- [ ] **Step 1: 實作 `scripts/mock-worker.mjs`，並在 `package.json` 加 `"mock:worker": "node scripts/mock-worker.mjs"`**。

- [ ] **Step 2: 實作 `js/ui-chat.js`，修改 `ui-play.js`、`ui-map.js` 與兩個 CSS 檔**。樣式沿用 `base.css` 的變數與現有 `.panel`、`.bubble`、`.btn`，不新增外部資源。

- [ ] **Step 3: 手動驗證「未設定」**：`npm run serve`，開 `http://localhost:8080/index.html`。預期：地圖最後兩關有「AI」標籤；點進 `m-ai-complaint` 顯示「AI 功能尚未設定」。

- [ ] **Step 4: 手動驗證主流程**：暫時把 `js/config.js` 的 `WORKER_URL` 設為 `http://localhost:8787`（驗證完要還原成 `''`，不要 commit 這個值），另一個終端機執行 `npm run mock:worker`。進 `m-ai-complaint`，連送 5 句。預期：每次送出後顧客回覆出現且臉部表情改變、回合數遞增；第 5 句後自動評分並跳到 `result.html?id=m-ai-complaint&ai=1`，看到星級與回饋。
  - 輸入 `<img src=x onerror=alert(1)>` 送出：預期以純文字顯示，沒有彈窗。
  - 快速連按兩次送出：預期只出現一條使用者句。
  - 空白或只有空格：預期送出鈕無法按。
  - 輸入第 201 字：預期無法輸入。

- [ ] **Step 5: 手動驗證錯誤畫面**：以 `MOCK_FAIL=busy`、`MOCK_FAIL=server`、`MOCK_FAIL=network` 各重啟假 Worker 並送一句。預期：對話保留、輸入框還原原文、顯示對應訊息與「重試」；`busy` 出現「改玩選項關卡」連結；連續失敗兩次後其他種類也出現該連結。停掉假 Worker 後送出，預期顯示網路錯誤而非卡住。

- [ ] **Step 6: 還原 `js/config.js` 的 `WORKER_URL` 為 `''`**，執行 `npm test`，預期全部 PASS。

- [ ] **Step 7: Commit**

```bash
git add js/ui-chat.js js/ui-play.js js/ui-map.js css/ scripts/mock-worker.mjs package.json
git commit -m "feat: add AI chat play screen, AI badge and local mock worker"
```

---

### Task 8: 文件、部署手冊與真實 API 驗證

**Files:**
- Create: `worker/README.md`
- Modify: `README.md`（「之後可以加」的 AI 項目改為已完成並新增說明段落）

**Interfaces:** 無新的程式介面。

- [ ] **Step 1: 寫 `worker/README.md`**，逐步列出使用者要做的事，每步附要執行的指令與預期畫面：
  1. 註冊 Cloudflare 帳號。
  2. 到 Google AI Studio 申請 Gemini API key（不要貼到對話或 repo）。
  3. 在 `worker/` 目錄執行 `npx wrangler login`。
  4. 執行 `npx wrangler secret put GEMINI_API_KEY`，貼上金鑰。
  5. 執行 `npx wrangler deploy`，記下輸出的 `https://…workers.dev` 網址。
  6. 把網址填進 `js/config.js` 的 `WORKER_URL`。
  7. 把 `feat/ai-chat-scenario` 合併並 push 到 `main`，等 GitHub Actions 部署完成（Worker 會從已部署的網站讀情境檔，所以這步要在實際試玩之前）。
  另附「本機測試」：用 `worker/.dev.vars` 放 `GEMINI_API_KEY` 與 `SITE_ORIGIN=http://localhost:8080`，`npx wrangler dev` 搭配 `npm run serve`；並確認 `.gitignore` 已含 `.dev.vars`（沒有就加）。

- [ ] **Step 2: 更新 `README.md`**：說明 AI 關卡的用途與限制（免費額度可能被限流、結果只存在這次瀏覽），把「真 AI 顧客對話關卡」從「之後可以加」移除，連到 `worker/README.md`。

- [ ] **Step 3: 執行 `npm test`**。預期：全部 PASS。Commit：

```bash
git add worker/README.md README.md .gitignore
git commit -m "docs: document the AI chat scenarios and Worker deployment"
```

- [ ] **Step 4: 停下來請使用者完成 `worker/README.md` 的步驟 1 到 6，並提供 Worker 網址**。在使用者明確同意前，不 push、不合併。

- [ ] **Step 5: 真實 API 驗證**（取得 Worker 網址且 Pages 已部署新內容之後）：對每個 AI 情境各跑三段 5 回合對話，用 `curl` 或瀏覽器操作：
  - 好的回答（依該情境 SOP）、差的回答（推託、敷衍、亂承諾）、離題的回答（談天氣、問無關的事）。
  - 記錄三項分數與星級。預期：好的回答總分高於差的回答；離題的回答不得高於好的回答。顧客回覆維持角色、使用繁體中文、一到三句。
  - 若順序不符，回頭調整 `worker/src/prompts.js` 的評分 prompt，不改測試門檻，並把三段對話的分數寫進 commit 訊息。

- [ ] **Step 6: 最後一次 `npm test` 與手動走完一整場真實對話**，確認結算頁顯示 AI 的優點與待改進。Commit 任何調整後，回報結果給使用者。

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'
const BLOCKED_FINISH = ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION']

export class GeminiError extends Error {
  constructor(kind, message) {
    super(message ?? kind)
    this.kind = kind
  }
}

const RETRY_DELAY_MS = 800 // short, so a chat reply still fits the browser's 15 s timeout

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Calls Gemini's generateContent and returns the first candidate's text. Throws GeminiError.
 * A 503 ("high demand") is retried once; every other failure is reported straight away.
 */
export async function generate({ apiKey, model, system, contents, retryDelayMs = RETRY_DELAY_MS }, fetchFn = fetch) {
  const send = async () => {
    try {
      return await fetchFn(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          generationConfig: { responseMimeType: 'application/json' },
        }),
      })
    } catch {
      throw new GeminiError('server', 'Gemini 無法連線')
    }
  }
  let res = await send()
  if (res.status === 503) {
    await sleep(retryDelayMs)
    res = await send()
  }
  if (res.status === 429) throw new GeminiError('busy', 'Gemini 額度用完或被限流')
  if (!res.ok) throw new GeminiError('server', `Gemini 回傳 ${res.status}`)

  let data
  try {
    data = await res.json()
  } catch {
    throw new GeminiError('server', 'Gemini 回傳的不是 JSON')
  }
  if (data?.promptFeedback?.blockReason) throw new GeminiError('blocked', 'Gemini 擋下了這個提問')
  const candidate = data?.candidates?.[0]
  if (!candidate || BLOCKED_FINISH.includes(candidate.finishReason)) throw new GeminiError('blocked', 'Gemini 沒有給出回覆')
  const text = (candidate.content?.parts ?? []).map(p => (typeof p.text === 'string' ? p.text : '')).join('')
  if (text.trim() === '') throw new GeminiError('blocked', 'Gemini 回了空白')
  return text
}

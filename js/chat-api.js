import { WORKER_URL } from './config.js'

const CHAT_TIMEOUT_MS = 15000
const GRADE_TIMEOUT_MS = 40000 // grading may make two sequential Gemini calls

export class ChatApiError extends Error {
  constructor(kind) {
    super(kind)
    this.kind = kind // 'network' | 'busy' | 'blocked' | 'server'
  }
}

export const isConfigured = (baseUrl = WORKER_URL) => baseUrl !== ''

const isScore = n => Number.isInteger(n) && n >= 0 && n <= 100
const isStringList = list => Array.isArray(list) && list.every(item => typeof item === 'string')

const isChatReply = data => data !== null && typeof data === 'object' && typeof data.reply === 'string' && data.reply !== '' && typeof data.mood === 'string'
const isGrade = data =>
  data !== null && typeof data === 'object' &&
  isScore(data.satisfaction) && isScore(data.professional) && isScore(data.friendly) &&
  isStringList(data.strengths) && isStringList(data.improvements) && isStringList(data.sop)

async function post(path, body, check, { baseUrl = WORKER_URL, fetchFn = fetch, timeoutMs } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    let res
    try {
      res = await fetchFn(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
    } catch {
      throw new ChatApiError('network')
    }
    if (res.status === 429) throw new ChatApiError('busy')
    if (res.status === 422) throw new ChatApiError('blocked')
    if (!res.ok) throw new ChatApiError('server')
    let data
    try {
      data = await res.json()
    } catch {
      throw new ChatApiError(controller.signal.aborted ? 'network' : 'server')
    }
    if (!check(data)) throw new ChatApiError('server')
    return data
  } finally {
    clearTimeout(timer)
  }
}

export const requestChat = (scenarioId, messages, opts) =>
  post('/chat', { scenarioId, messages }, isChatReply, { timeoutMs: CHAT_TIMEOUT_MS, ...opts })
export const requestGrade = (scenarioId, messages, opts) =>
  post('/grade', { scenarioId, messages }, isGrade, { timeoutMs: GRADE_TIMEOUT_MS, ...opts })

const TEXT = {
  network: '網路好像不穩，對話已保留，請再試一次。',
  busy: 'AI 目前忙碌或額度用完，請稍後再試。',
  blocked: 'AI 這次沒有回應，請再試一次。',
  server: 'AI 服務暫時有問題，請稍後再試。',
}

export function describeError(kind, consecutiveFailures) {
  return { text: TEXT[kind] ?? TEXT.server, offerMap: kind === 'busy' || consecutiveFailures >= 2 }
}

const KEY_PREFIX = 'rpg-ai-result:'
const DIMENSIONS = ['satisfaction', 'professional', 'friendly']

function resolve(storage) {
  try {
    return storage ?? globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}

const isScore = n => Number.isInteger(n) && n >= 0 && n <= 100
const isStringList = list => Array.isArray(list) && list.every(item => typeof item === 'string')
const isLine = line => line !== null && typeof line === 'object' && (line.role === 'customer' || line.role === 'user') && typeof line.text === 'string'

function isResult(value) {
  return (
    value !== null && typeof value === 'object' &&
    value.scores !== null && typeof value.scores === 'object' &&
    DIMENSIONS.every(d => isScore(value.scores[d])) &&
    isStringList(value.strengths) && isStringList(value.improvements) && isStringList(value.sop) &&
    Array.isArray(value.transcript) && value.transcript.every(isLine)
  )
}

export function saveAiResult(id, result, storage) {
  try {
    resolve(storage)?.setItem(KEY_PREFIX + id, JSON.stringify(result))
  } catch {
    // storage unavailable: the result page will say the result was not kept
  }
}

export function loadAiResult(id, storage) {
  try {
    const raw = resolve(storage)?.getItem(KEY_PREFIX + id)
    if (!raw) return null
    const value = JSON.parse(raw)
    return isResult(value) ? value : null
  } catch {
    return null
  }
}

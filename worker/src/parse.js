import { MOODS } from '../../js/moods.js'

const MAX_REPLY_CHARS = 600
const MAX_ITEMS = 5
const MAX_ITEM_CHARS = 200

function parseJson(text) {
  if (typeof text !== 'string') return null
  const unfenced = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    const value = JSON.parse(unfenced)
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

const cut = (text, limit) => Array.from(text).slice(0, limit).join('')

export function parseChatReply(text) {
  const data = parseJson(text)
  if (!data || typeof data.reply !== 'string' || data.reply.trim() === '') return null
  return {
    reply: cut(data.reply.trim(), MAX_REPLY_CHARS),
    mood: MOODS.includes(data.mood) ? data.mood : 'neutral',
  }
}

function score(value) {
  const numeric = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '') ? Number(value) : NaN
  return Number.isFinite(numeric) ? Math.max(0, Math.min(100, Math.round(numeric))) : null
}

function strings(value) {
  if (!Array.isArray(value)) return []
  return value
    .filter(item => typeof item === 'string' && item.trim() !== '')
    .slice(0, MAX_ITEMS)
    .map(item => cut(item.trim(), MAX_ITEM_CHARS))
}

export function parseGrade(text, allowedSop) {
  const data = parseJson(text)
  if (!data) return null
  const satisfaction = score(data.satisfaction)
  const professional = score(data.professional)
  const friendly = score(data.friendly)
  if (satisfaction === null || professional === null || friendly === null) return null
  const requested = Array.isArray(data.sop) ? data.sop.filter(id => allowedSop.includes(id)) : []
  return {
    satisfaction,
    professional,
    friendly,
    strengths: strings(data.strengths),
    improvements: strings(data.improvements),
    sop: requested.length ? requested : [...allowedSop],
  }
}

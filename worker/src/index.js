import { checkMessages } from '../../js/chat-rules.js'
import { GeminiError, generate } from './gemini.js'
import { parseChatReply, parseGrade } from './parse.js'
import { buildChatRequest, buildGradeRequest } from './prompts.js'
import { loadScenarioBundle } from './site-content.js'

const MAX_BODY_BYTES = 16 * 1024
const STATUS_FOR_KIND = { busy: 429, blocked: 422, server: 502 }

const allowedOrigins = env => String(env.ALLOWED_ORIGIN ?? '').split(',').map(o => o.trim()).filter(Boolean)

function respond(status, body, origin) {
  const headers = { 'content-type': 'application/json; charset=utf-8' }
  if (origin) {
    headers['access-control-allow-origin'] = origin
    headers.vary = 'Origin'
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers })
}

const fail = (kind, origin) => respond(STATUS_FOR_KIND[kind] ?? 400, { error: kind }, origin)

async function readJson(request) {
  const text = await request.text()
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return null
  try {
    const value = JSON.parse(text)
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

async function gradeWithRetry(call, allowedSop) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const grade = parseGrade(await call(), allowedSop)
    if (grade) return grade
  }
  return null
}

export async function handle(request, env, fetchFn = fetch) {
  const origin = request.headers.get('origin')
  if (!origin || !allowedOrigins(env).includes(origin)) return respond(403, { error: 'forbidden' })

  if (request.method === 'OPTIONS') {
    const res = respond(204, null, origin)
    res.headers.set('access-control-allow-methods', 'POST, OPTIONS')
    res.headers.set('access-control-allow-headers', 'content-type')
    res.headers.set('access-control-max-age', '86400')
    return res
  }
  if (request.method !== 'POST') return respond(405, { error: 'bad-request' }, origin)
  const path = new URL(request.url).pathname
  if (path !== '/chat' && path !== '/grade') return respond(404, { error: 'not-found' }, origin)

  if (env.RATE_LIMITER) {
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown'
    const { success } = await env.RATE_LIMITER.limit({ key })
    if (!success) return fail('busy', origin)
  }

  const body = await readJson(request)
  if (!body) return respond(400, { error: 'bad-request' }, origin)

  let bundle
  try {
    bundle = await loadScenarioBundle(env.SITE_ORIGIN, body.scenarioId, fetchFn)
  } catch {
    return respond(404, { error: 'not-found' }, origin)
  }
  const { scenario, sopTexts } = bundle
  const isChat = path === '/chat'
  if (checkMessages(body.messages, scenario.rounds, isChat ? 'chat' : 'grade') !== null) {
    return respond(400, { error: 'bad-request' }, origin)
  }
  // the first line is always the scenario's own opening; refusing anything else stops callers from scripting the customer side
  if (body.messages[0].text !== scenario.opening) return respond(400, { error: 'bad-request' }, origin)

  const model = { apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }
  try {
    if (isChat) {
      const text = await generate({ ...model, ...buildChatRequest(scenario, body.messages) }, fetchFn)
      const reply = parseChatReply(text)
      return reply ? respond(200, reply, origin) : fail('blocked', origin)
    }
    const request2 = buildGradeRequest(scenario, sopTexts, body.messages)
    const grade = await gradeWithRetry(() => generate({ ...model, ...request2 }, fetchFn), scenario.sop)
    return grade ? respond(200, grade, origin) : fail('server', origin)
  } catch (e) {
    if (e instanceof GeminiError) return fail(e.kind, origin)
    return fail('server', origin)
  }
}

export default {
  fetch: (request, env) => handle(request, env),
}

import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { requestChat, requestGrade, describeError, isConfigured, ChatApiError } from '../js/chat-api.js'

const BASE = 'https://worker.test'
const messages = [{ role: 'customer', text: '開場' }, { role: 'user', text: '您好' }]
const respond = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

async function kindOf(call) {
  try {
    await call()
  } catch (e) {
    assert.ok(e instanceof ChatApiError, String(e))
    return e.kind
  }
  return 'no-error'
}

test('requestChat posts scenarioId and messages as JSON to <baseUrl>/chat', async () => {
  const calls = []
  const fetchFn = async (url, init) => (calls.push({ url, init }), respond(200, { reply: '好吧', mood: 'angry' }))
  const out = await requestChat('m-ai-complaint', messages, { baseUrl: BASE, fetchFn })
  assert.deepEqual(out, { reply: '好吧', mood: 'angry' })
  assert.equal(calls[0].url, `${BASE}/chat`)
  assert.equal(calls[0].init.method, 'POST')
  assert.deepEqual(JSON.parse(calls[0].init.body), { scenarioId: 'm-ai-complaint', messages })
})

test('requestGrade posts to <baseUrl>/grade and returns the grade', async () => {
  const grade = { satisfaction: 80, professional: 70, friendly: 90, strengths: ['a'], improvements: ['b'], sop: ['x'] }
  const fetchFn = async url => (assert.equal(url, `${BASE}/grade`), respond(200, grade))
  assert.deepEqual(await requestGrade('m-ai-complaint', messages, { baseUrl: BASE, fetchFn }), grade)
})

test('maps 429 to busy, 422 to blocked, 500 and 404 to server, rejection to network', async () => {
  const run = fetchFn => () => requestChat('id', messages, { baseUrl: BASE, fetchFn })
  assert.equal(await kindOf(run(async () => respond(429, {}))), 'busy')
  assert.equal(await kindOf(run(async () => respond(422, {}))), 'blocked')
  assert.equal(await kindOf(run(async () => respond(500, {}))), 'server')
  assert.equal(await kindOf(run(async () => respond(404, {}))), 'server')
  assert.equal(await kindOf(run(async () => { throw new TypeError('offline') })), 'network')
})

test('a response that never resolves rejects as network after timeoutMs', async () => {
  const fetchFn = (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  })
  assert.equal(await kindOf(() => requestChat('id', messages, { baseUrl: BASE, fetchFn, timeoutMs: 20 })), 'network')
})

test('a 200 response with the wrong shape is a server error', async () => {
  const chat = fetchFn => () => requestChat('id', messages, { baseUrl: BASE, fetchFn })
  assert.equal(await kindOf(chat(async () => respond(200, { reply: 5, mood: 'angry' }))), 'server')
  assert.equal(await kindOf(chat(async () => respond(200, null))), 'server')
  const grade = fetchFn => () => requestGrade('id', messages, { baseUrl: BASE, fetchFn })
  assert.equal(await kindOf(grade(async () => respond(200, { satisfaction: 'x' }))), 'server')
  assert.equal(await kindOf(grade(async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json') } }))), 'server')
})

test('describeError offers the map after two consecutive failures, and always for busy', () => {
  for (const kind of ['network', 'blocked', 'server']) {
    assert.equal(describeError(kind, 1).offerMap, false, kind)
    assert.equal(describeError(kind, 2).offerMap, true, kind)
  }
  assert.equal(describeError('busy', 1).offerMap, true)
  for (const kind of ['network', 'busy', 'blocked', 'server']) assert.ok(describeError(kind, 1).text.length > 0)
})

test('isConfigured is false for an empty worker URL and true for a real one', () => {
  assert.equal(isConfigured(''), false)
  assert.equal(isConfigured('https://x.workers.dev'), true)
})

test('requestGrade waits longer than requestChat before giving up (grading may need two Gemini calls)', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const hang = (url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    })
    const state = { chat: 'pending', grade: 'pending' }
    requestChat('id', messages, { baseUrl: BASE, fetchFn: hang }).catch(e => { state.chat = e.kind })
    requestGrade('id', messages, { baseUrl: BASE, fetchFn: hang }).catch(e => { state.grade = e.kind })
    const flush = () => new Promise(resolve => setImmediate(resolve))
    mock.timers.tick(15000)
    await flush()
    assert.equal(state.chat, 'network')
    assert.equal(state.grade, 'pending')
    mock.timers.tick(25000)
    await flush()
    assert.equal(state.grade, 'network')
  } finally {
    mock.timers.reset()
  }
})

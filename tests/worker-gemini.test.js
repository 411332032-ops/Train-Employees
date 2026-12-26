import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generate, GeminiError } from '../worker/src/gemini.js'

const ok = text => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }) })
const reply = (status, body = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const args = { apiKey: 'KEY', model: 'gemini-test', system: 'sys', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] }

async function kindOf(fetchFn) {
  try {
    await generate(args, fetchFn)
  } catch (e) {
    assert.ok(e instanceof GeminiError, String(e))
    return e.kind
  }
  return 'no-error'
}

test('sends model in the URL, key in x-goog-api-key, and JSON response mime type', async () => {
  const calls = []
  await generate(args, async (url, init) => (calls.push({ url, init }), ok('{}')))
  assert.equal(calls.length, 1)
  assert.ok(calls[0].url.includes('/models/gemini-test:generateContent'))
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'KEY')
  assert.ok(!calls[0].url.includes('KEY'))
  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.systemInstruction.parts[0].text, 'sys')
  assert.deepEqual(body.contents, args.contents)
  assert.equal(body.generationConfig.responseMimeType, 'application/json')
})

test('returns the first candidate text', async () => {
  assert.equal(await generate(args, async () => ok('{"a":1}')), '{"a":1}')
})

test('maps 429 to busy, 500 and 403 to server, a rejected fetch to server', async () => {
  assert.equal(await kindOf(async () => reply(429)), 'busy')
  assert.equal(await kindOf(async () => reply(500)), 'server')
  assert.equal(await kindOf(async () => reply(403)), 'server')
  assert.equal(await kindOf(async () => { throw new Error('offline') }), 'server')
})

test('maps blockReason, no candidates, SAFETY finish and empty text to blocked', async () => {
  assert.equal(await kindOf(async () => reply(200, { promptFeedback: { blockReason: 'SAFETY' } })), 'blocked')
  assert.equal(await kindOf(async () => reply(200, { candidates: [] })), 'blocked')
  assert.equal(await kindOf(async () => reply(200, { candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'SAFETY' }] })), 'blocked')
  assert.equal(await kindOf(async () => ok('')), 'blocked')
  assert.equal(await kindOf(async () => reply(200, {})), 'blocked')
})

// a fetch that answers from a queue and records how many times it was called
const queued = answers => {
  const fn = async () => { fn.calls += 1; return answers.shift() }
  fn.calls = 0
  return fn
}
const noDelay = { ...args, retryDelayMs: 0 }

test('retries once after a 503 and returns the second answer', async () => {
  const fetchFn = queued([reply(503), ok('{"a":1}')])
  assert.equal(await generate(noDelay, fetchFn), '{"a":1}')
  assert.equal(fetchFn.calls, 2)
})

test('gives up with a server error after a second 503, having called Gemini exactly twice', async () => {
  const fetchFn = queued([reply(503), reply(503), ok('never reached')])
  await assert.rejects(generate(noDelay, fetchFn), e => e instanceof GeminiError && e.kind === 'server')
  assert.equal(fetchFn.calls, 2)
})

test('does not retry 429, 500, 403 or a blocked answer: one call each', async () => {
  for (const first of [reply(429), reply(500), reply(403), reply(200, { promptFeedback: { blockReason: 'SAFETY' } })]) {
    const fetchFn = queued([first, ok('{}')])
    await assert.rejects(generate(noDelay, fetchFn), GeminiError)
    assert.equal(fetchFn.calls, 1, `status ${first.status}`)
  }
})

test('waits before the retry (default delay is under a second so a chat reply still fits the 15 s client timeout)', async () => {
  const times = []
  const fetchFn = async () => (times.push(Date.now()), times.length === 1 ? reply(503) : ok('{}'))
  await generate({ ...args, retryDelayMs: 120 }, fetchFn)
  assert.ok(times[1] - times[0] >= 100, `gap was ${times[1] - times[0]} ms`)
})

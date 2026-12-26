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

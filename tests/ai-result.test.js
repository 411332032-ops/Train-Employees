import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saveAiResult, loadAiResult } from '../js/ai-result.js'

function fakeStorage(initial = {}) {
  const data = { ...initial }
  return { getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = value }, data }
}

const result = () => ({
  scores: { satisfaction: 88, professional: 75, friendly: 80 },
  strengths: ['先道歉'],
  improvements: ['可以更具體'],
  sop: ['complaint-response'],
  transcript: [{ role: 'customer', text: '怎麼等這麼久？' }, { role: 'user', text: '抱歉' }],
})

test('round-trips a saved result', () => {
  const storage = fakeStorage()
  saveAiResult('m-ai-complaint', result(), storage)
  assert.deepEqual(loadAiResult('m-ai-complaint', storage), result())
  assert.ok(Object.keys(storage.data)[0].startsWith('rpg-ai-result:'))
})

test('returns null when nothing is stored, JSON is corrupt, a score is 101 or 85.5, or strengths is not an array', () => {
  assert.equal(loadAiResult('x', fakeStorage()), null)
  assert.equal(loadAiResult('x', fakeStorage({ 'rpg-ai-result:x': '{' })), null)
  for (const bad of [{ satisfaction: 101 }, { professional: 85.5 }, { friendly: -1 }, { friendly: '80' }]) {
    const r = result()
    r.scores = { ...r.scores, ...bad }
    assert.equal(loadAiResult('x', fakeStorage({ 'rpg-ai-result:x': JSON.stringify(r) })), null, JSON.stringify(bad))
  }
  const noArray = { ...result(), strengths: 'oops' }
  assert.equal(loadAiResult('x', fakeStorage({ 'rpg-ai-result:x': JSON.stringify(noArray) })), null)
  const badTranscript = { ...result(), transcript: [{ role: 'user' }] }
  assert.equal(loadAiResult('x', fakeStorage({ 'rpg-ai-result:x': JSON.stringify(badTranscript) })), null)
})

test('returns null instead of throwing when storage throws, and save does not throw either', () => {
  const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.equal(loadAiResult('x', broken), null)
  assert.doesNotThrow(() => saveAiResult('x', result(), broken))
})

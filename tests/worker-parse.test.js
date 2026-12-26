import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseChatReply, parseGrade } from '../worker/src/parse.js'

const grade = (extra = {}) => JSON.stringify({
  satisfaction: 80, professional: 70, friendly: 90,
  strengths: ['先道歉'], improvements: ['再具體一點'], sop: ['complaint-response'], ...extra,
})

test('parseChatReply accepts plain JSON and JSON inside a markdown fence', () => {
  assert.deepEqual(parseChatReply('{"reply":"好吧","mood":"angry"}'), { reply: '好吧', mood: 'angry' })
  assert.deepEqual(parseChatReply('```json\n{"reply":"好吧","mood":"happy"}\n```'), { reply: '好吧', mood: 'happy' })
})

test('parseChatReply falls back to neutral for unknown mood', () => {
  assert.equal(parseChatReply('{"reply":"嗯","mood":"sleepy"}').mood, 'neutral')
  assert.equal(parseChatReply('{"reply":"嗯"}').mood, 'neutral')
})

test('parseChatReply returns null for non-JSON, empty reply, or reply that is not a string', () => {
  assert.equal(parseChatReply('hello'), null)
  assert.equal(parseChatReply(''), null)
  assert.equal(parseChatReply('{"reply":"   ","mood":"happy"}'), null)
  assert.equal(parseChatReply('{"reply":5,"mood":"happy"}'), null)
  assert.equal(parseChatReply('[1,2]'), null)
})

test('parseChatReply truncates replies longer than 600 chars to 600', () => {
  const out = parseChatReply(JSON.stringify({ reply: '字'.repeat(700), mood: 'neutral' }))
  assert.equal(Array.from(out.reply).length, 600)
})

test('parseGrade clamps and rounds scores', () => {
  const out = parseGrade(grade({ satisfaction: 150, professional: -5, friendly: '85' }), ['complaint-response'])
  assert.deepEqual([out.satisfaction, out.professional, out.friendly], [100, 0, 85])
  assert.equal(parseGrade(grade({ satisfaction: 72.6 }), ['complaint-response']).satisfaction, 73)
})

test('parseGrade returns null when a score is missing, NaN or null', () => {
  assert.equal(parseGrade(grade({ satisfaction: null }), ['x']), null)
  assert.equal(parseGrade(grade({ professional: 'abc' }), ['x']), null)
  const noFriendly = JSON.parse(grade())
  delete noFriendly.friendly
  assert.equal(parseGrade(JSON.stringify(noFriendly), ['x']), null)
  assert.equal(parseGrade('not json', ['x']), null)
})

test('parseGrade keeps only allowed sop ids and defaults to all allowed ids when none remain', () => {
  assert.deepEqual(parseGrade(grade({ sop: ['complaint-response', 'evil'] }), ['complaint-response', 'other']).sop, ['complaint-response'])
  assert.deepEqual(parseGrade(grade({ sop: ['evil'] }), ['complaint-response']).sop, ['complaint-response'])
  assert.deepEqual(parseGrade(grade({ sop: 'complaint-response' }), ['complaint-response']).sop, ['complaint-response'])
})

test('parseGrade keeps at most 5 strengths and 5 improvements, each trimmed to 200 chars, and coerces non-arrays to []', () => {
  const out = parseGrade(grade({ strengths: Array.from({ length: 8 }, (_, i) => `s${i}`), improvements: ['字'.repeat(300)] }), ['x'])
  assert.equal(out.strengths.length, 5)
  assert.equal(Array.from(out.improvements[0]).length, 200)
  const bad = parseGrade(grade({ strengths: 'oops', improvements: null }), ['x'])
  assert.deepEqual([bad.strengths, bad.improvements], [[], []])
})

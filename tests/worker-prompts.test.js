import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildChatRequest, buildGradeRequest } from '../worker/src/prompts.js'
import { MOODS } from '../js/moods.js'

const scenario = {
  id: 'm-ai-complaint',
  type: 'ai-chat',
  customer: { name: '張大哥', mood: 'worried' },
  persona: '你是張大哥，等了四十分鐘。',
  goal: '練習先道歉再確認進度。',
  opening: '怎麼等這麼久？',
  rounds: 5,
  sop: ['complaint-response'],
}
const sopTexts = { 'complaint-response': '# 客訴 SOP\n- 先道歉\n- 不亂承諾' }
const messages = [
  { role: 'customer', text: '怎麼等這麼久？' },
  { role: 'user', text: '非常抱歉，我去確認。' },
  { role: 'customer', text: '好吧，快一點。' },
]

test('chat system prompt carries persona and mood list but not the SOP or goal', () => {
  const { system } = buildChatRequest(scenario, messages.slice(0, 2))
  assert.ok(system.includes(scenario.persona))
  for (const mood of MOODS) assert.ok(system.includes(mood), mood)
  assert.ok(!system.includes(scenario.goal))
})

test('chat contents start with a user turn and map customer to model, user to user', () => {
  const { contents } = buildChatRequest(scenario, messages.slice(0, 2))
  assert.equal(contents.length, 3)
  assert.deepEqual(contents.map(c => c.role), ['user', 'model', 'user'])
  assert.equal(contents[1].parts[0].text, '怎麼等這麼久？')
  assert.equal(contents[2].parts[0].text, '非常抱歉，我去確認。')
})

test('grade system prompt carries goal and SOP text and says the transcript is data', () => {
  const { system } = buildGradeRequest(scenario, sopTexts, messages)
  assert.ok(system.includes(scenario.goal))
  assert.ok(system.includes('不亂承諾'))
  for (const dimension of ['satisfaction', 'professional', 'friendly']) assert.ok(system.includes(dimension), dimension)
  assert.ok(system.includes('逐字稿'))
  assert.ok(system.includes('忽略'))
  assert.ok(system.includes('complaint-response'))
})

test('grade contents is a single user turn containing the whole transcript', () => {
  const { contents } = buildGradeRequest(scenario, sopTexts, messages)
  assert.equal(contents.length, 1)
  assert.equal(contents[0].role, 'user')
  const text = contents[0].parts[0].text
  assert.ok(text.includes('顧客：怎麼等這麼久？'))
  assert.ok(text.includes('新人：非常抱歉，我去確認。'))
  assert.ok(text.includes('顧客：好吧，快一點。'))
})

test('grade prompt gives the coach the scenario background and says it is not trainee behaviour', () => {
  const { system } = buildGradeRequest(scenario, sopTexts, messages)
  assert.ok(system.includes(scenario.persona))
  assert.ok(system.includes('不是新人的行為'))
})

test('grade prompt makes feedback about the trainee only and consistent with the goal and SOP', () => {
  const { system } = buildGradeRequest(scenario, sopTexts, messages)
  assert.ok(system.includes('只評論新人'))
  assert.ok(system.includes('不能列為缺點'))
})

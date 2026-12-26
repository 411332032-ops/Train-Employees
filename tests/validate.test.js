import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateScenario } from '../js/validate.js'

const SOP = ['allergen-check']

function valid() {
  return {
    id: 'b-allergen',
    title: '過敏原與成分突擊',
    icon: '🥜',
    tag: '不熟過敏原',
    customer: { name: '王小姐', mood: 'worried' },
    start: 'n1',
    nodes: {
      n1: {
        customer: '請問這道菜有花生嗎？我會過敏。',
        choices: [
          { text: '應該沒有吧……', effect: { satisfaction: -20, professional: -10, friendly: 0 }, mood: 'angry', next: 'n2', sop: 'allergen-check' },
          { text: '我先確認成分，請稍等。', effect: { satisfaction: 15, professional: 10, friendly: 5 }, mood: 'happy', next: 'n2' },
        ],
      },
      n2: {
        customer: '好的，謝謝。',
        choices: [
          { text: '不客氣', effect: { satisfaction: 5 }, mood: 'happy', next: null },
          { text: '嗯', effect: { satisfaction: -5 }, mood: 'neutral', next: null },
        ],
      },
    },
  }
}

function errs(mutate) {
  const m = valid()
  mutate(m)
  return validateScenario(m, SOP)
}

test('accepts a valid scenario', () => {
  assert.deepEqual(validateScenario(valid(), SOP), [])
})

test('reports missing required field by name', () => {
  assert.ok(errs(m => delete m.title).some(e => e.includes('title')))
})

test('rejects unknown mood', () => {
  assert.ok(errs(m => (m.customer.mood = 'sleepy')).length)
  assert.ok(errs(m => (m.nodes.n1.choices[0].mood = 'sleepy')).length)
})

test('rejects next pointing to missing node', () => {
  assert.ok(errs(m => (m.nodes.n1.choices[0].next = 'zzz')).some(e => e.includes('zzz')))
})

test('rejects sop pointing to missing file id', () => {
  assert.ok(errs(m => (m.nodes.n1.choices[0].sop = 'nope')).some(e => e.includes('nope')))
})

test('rejects non-integer effect', () => {
  assert.ok(errs(m => (m.nodes.n1.choices[0].effect.satisfaction = 1.5)).length)
})

test('rejects node without choices', () => {
  assert.ok(errs(m => (m.nodes.n1.choices = [])).length)
})

test('rejects dialogue cycles', () => {
  assert.ok(errs(m => (m.nodes.n2.choices[0].next = 'n1')).some(e => e.includes('迴圈')))
})

test('rejects start pointing to missing node', () => {
  assert.ok(errs(m => (m.start = 'zzz')).length)
})

function validAi() {
  return {
    id: 'm-ai', type: 'ai-chat', title: 't', icon: '🤖', tag: 'AI 對話',
    customer: { name: '張大哥', mood: 'worried' },
    persona: '你是張大哥', goal: '練習道歉', opening: '怎麼等這麼久？',
    rounds: 5, sop: ['allergen-check'],
  }
}

function aiErrs(mutate) {
  const m = validAi()
  mutate(m)
  return validateScenario(m, SOP)
}

test('ai-chat scenarios are validated', () => {
  assert.deepEqual(validateScenario(validAi(), SOP), [])
})

test('ai-chat rejects rounds outside 3..8 or not an integer', () => {
  for (const rounds of [2, 9, 5.5, '5']) {
    assert.ok(aiErrs(m => (m.rounds = rounds)).some(e => e.includes('rounds')), String(rounds))
  }
  for (const rounds of [3, 8]) assert.deepEqual(aiErrs(m => (m.rounds = rounds)), [])
})

test('ai-chat rejects an unknown customer mood and a missing customer name', () => {
  assert.ok(aiErrs(m => (m.customer.mood = 'sad')).some(e => e.includes('mood')))
  assert.ok(aiErrs(m => delete m.customer.name).some(e => e.includes('customer.name')))
})

test('ai-chat requires persona, goal and opening', () => {
  for (const key of ['persona', 'goal', 'opening']) {
    assert.ok(aiErrs(m => delete m[key]).some(e => e.includes(key)), key)
  }
})

test('ai-chat requires a non-empty sop list of known ids', () => {
  assert.ok(aiErrs(m => (m.sop = [])).some(e => e.includes('sop')))
  assert.ok(aiErrs(m => delete m.sop).some(e => e.includes('sop')))
  assert.ok(aiErrs(m => (m.sop = ['nope'])).some(e => e.includes('nope')))
})

test('non-object input returns errors instead of throwing', () => {
  assert.ok(validateScenario(null, []).length)
  assert.ok(validateScenario('x', []).length)
  assert.ok(validateScenario([], []).length)
})

test('rejects unknown effect dimension (typo)', () => {
  assert.ok(errs(m => (m.nodes.n1.choices[0].effect.satsifaction = 5)).some(e => e.includes('satsifaction')))
})

test('speak must be a boolean when present', () => {
  assert.deepEqual(errs(m => (m.nodes.n1.choices[1].speak = true)), [])
  assert.ok(errs(m => (m.nodes.n1.choices[1].speak = 'yes')).some(e => e.includes('speak')))
  assert.ok(errs(m => (m.nodes.n1.choices[1].speak = 1)).some(e => e.includes('speak')))
})

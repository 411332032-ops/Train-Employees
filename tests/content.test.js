import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildManifest } from '../scripts/build-manifest.mjs'
import { createSession, choose, starRating } from '../js/engine.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { manifest, errors } = buildManifest(root)
const load = entry => JSON.parse(fs.readFileSync(path.join(root, entry.file), 'utf8'))
const scripted = manifest.scenarios.filter(s => s.type === 'script')
const aiScenarios = manifest.scenarios.filter(s => s.type === 'ai-chat')

// every complete play-through as { choiceIndexes, session }
function allPlaythroughs(scenario) {
  const out = []
  const walk = (session, path) => {
    if (session.finished) return out.push({ path, session })
    scenario.nodes[session.nodeId].choices.forEach((_, i) => walk(choose(session, scenario, i), [...path, i]))
  }
  walk(createSession(scenario), [])
  return out
}

test('real content builds without errors', () => {
  assert.deepEqual(errors, [])
})

test('all fourteen scenarios exist, the twelve scripted ones first', () => {
  assert.deepEqual(manifest.scenarios.map(s => s.id), [
    'a-serving',
    'b-allergen',
    'c-spice',
    'd-complaint',
    'e-wrong-order',
    'f-quality',
    'g-billing',
    'h-crowd',
    'i-phone-reservation',
    'j-meeting',
    'k-handoff',
    'l-conflict',
    'm-ai-complaint',
    'n-ai-conflict',
  ])
  assert.deepEqual(scripted.length, 12)
  assert.deepEqual(aiScenarios.map(s => s.id), ['m-ai-complaint', 'n-ai-conflict'])
})

for (const entry of aiScenarios) {
  test(`${entry.id}: AI scenario uses 5 rounds, an existing SOP and a valid mood`, () => {
    const scenario = load(entry)
    assert.equal(scenario.rounds, 5)
    assert.ok(scenario.sop.every(id => manifest.sop.some(s => s.id === id)))
    assert.ok(['happy', 'worried', 'angry', 'confused', 'neutral'].includes(scenario.customer.mood))
    assert.equal(scenario.tag, 'AI 對話')
  })
}

for (const entry of scripted) {
  test(`${entry.id}: shape of the dialogue tree`, () => {
    const scenario = load(entry)
    for (const [id, node] of Object.entries(scenario.nodes)) {
      assert.ok(node.choices.length >= 3 && node.choices.length <= 4, `${id} has ${node.choices.length} choices`)
    }
    const depths = allPlaythroughs(scenario).map(p => p.path.length)
    assert.ok(Math.max(...depths) >= 3 && Math.max(...depths) <= 4, `longest path ${Math.max(...depths)}`)
    assert.ok(Object.values(scenario.nodes).some(n => n.choices.some(c => c.sop)), 'at least one SOP hint')
  })

  test(`${entry.id}: best path earns 3 stars, worst path earns 0`, () => {
    const stars = allPlaythroughs(load(entry)).map(p => starRating(p.session))
    assert.equal(Math.max(...stars), 3)
    assert.equal(Math.min(...stars), 0)
  })
}

for (const entry of scripted) {
  test(`${entry.id}: volume practice only on the first round`, () => {
    const scenario = load(entry)
    const startChoices = scenario.nodes[scenario.start].choices
    const startSpeaks = startChoices.filter(c => c.speak === true)
    for (const [id, node] of Object.entries(scenario.nodes)) {
      if (id === scenario.start) {
        if (startSpeaks.length > 0) {
          // marking only some lines would reveal which answers are the good ones
          for (const c of startChoices) assert.equal(c.speak === true, !c.text.startsWith('（'), c.text)
        } else {
          for (const c of startChoices) assert.equal(c.speak, undefined, `${id}: ${c.text}`)
        }
      } else {
        for (const c of node.choices) assert.equal(c.speak, undefined, `${id}: ${c.text}`)
      }
    }
    assert.ok(startSpeaks.every(c => !c.text.startsWith('（')))
  })
}

for (const entry of scripted) {
  test(`${entry.id}: four choices per node, four rounds, a tempting wrong answer in every node`, () => {
    const scenario = load(entry)
    for (const [nodeId, node] of Object.entries(scenario.nodes)) {
      assert.equal(node.choices.length, 4, `${nodeId} choices`)
      assert.ok(
        node.choices.some(c => c.effect.satisfaction > 0 && c.effect.professional < 0),
        `${nodeId} needs a pleasing-but-wrong choice`,
      )
    }
    const depths = new Set(allPlaythroughs(scenario).map(p => p.path.length))
    assert.deepEqual([...depths], [4])
  })
}

test('m-ai-complaint goal asks for the manager only when the SOP does (compensation or the customer asks)', () => {
  const entry = aiScenarios.find(s => s.id === 'm-ai-complaint')
  const goal = load(entry).goal
  assert.ok(goal.includes('才請店長出面'), goal)
  assert.ok(goal.includes('補償') && goal.includes('要求主管'), goal)
})

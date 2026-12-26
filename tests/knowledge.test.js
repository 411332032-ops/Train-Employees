import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { KNOWLEDGE, aboutLink } from '../js/knowledge.js'
import { bestPath } from '../js/engine.js'

const ids = readdirSync('content/scenarios').map(f => f.replace('.json', ''))
const about = readFileSync('about.html', 'utf8')

test('every scenario maps to a knowledge-base section that exists on about.html', () => {
  for (const id of ids) {
    assert.ok(KNOWLEDGE[id], `${id} 沒有對應的知識庫區塊`)
    assert.ok(about.includes(`id="${KNOWLEDGE[id]}"`), `about.html 缺少 #${KNOWLEDGE[id]}`)
  }
  assert.equal(aboutLink('nope'), 'about.html')
})

test('each knowledge-base section links back to the scenarios that point at it', () => {
  for (const id of ids) {
    const section = about.split(`id="${KNOWLEDGE[id]}"`)[1].split('</article>')[0]
    assert.ok(section.includes(`play.html?id=${id}`), `#${KNOWLEDGE[id]} 沒有連到 ${id}`)
  }
})

test('the model answer of every scenario never costs professionalism', () => {
  for (const id of ids) {
    const scenario = JSON.parse(readFileSync(`content/scenarios/${id}.json`, 'utf8'))
    if (scenario.type === 'ai-chat') continue // no dialogue tree, so no model answer
    for (const { nodeId, choiceIndex } of bestPath(scenario)) {
      assert.ok((scenario.nodes[nodeId].choices[choiceIndex].effect?.professional ?? 0) >= 0, `${id}/${nodeId}`)
    }
  }
})

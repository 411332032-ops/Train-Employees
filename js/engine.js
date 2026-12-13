const DIMENSIONS = ['satisfaction', 'professional', 'friendly']
const START_SCORE = 50

const clamp = n => Math.max(0, Math.min(100, n))

export function createSession(scenario) {
  return {
    nodeId: scenario.start,
    mood: scenario.customer.mood,
    scores: Object.fromEntries(DIMENSIONS.map(d => [d, START_SCORE])),
    history: [],
    finished: false,
  }
}

export function getNode(session, scenario) {
  return session.finished ? null : scenario.nodes[session.nodeId]
}

export function choose(session, scenario, choiceIndex) {
  if (session.finished) throw new Error('演練已經結束')
  const node = scenario.nodes[session.nodeId]
  if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= node.choices.length) {
    throw new RangeError(`選項 ${choiceIndex} 不存在`)
  }
  const choice = node.choices[choiceIndex]
  const effect = choice.effect ?? {}
  const scores = Object.fromEntries(
    DIMENSIONS.map(d => [d, clamp(session.scores[d] + (effect[d] ?? 0))]),
  )
  const finished = choice.next === null
  return {
    nodeId: finished ? null : choice.next,
    mood: choice.mood,
    scores,
    history: [...session.history, { nodeId: session.nodeId, choiceIndex }],
    finished,
  }
}

export function replay(scenario, choiceIndexes) {
  return choiceIndexes.reduce((session, i) => choose(session, scenario, i), createSession(scenario))
}

export function starRating(session) {
  const { satisfaction } = session.scores
  if (satisfaction >= 85) return 3
  if (satisfaction >= 60) return 2
  if (satisfaction >= 30) return 1
  return 0
}

export function verdict(scores) {
  const average = DIMENSIONS.reduce((sum, d) => sum + scores[d], 0) / DIMENSIONS.length
  if (average >= 80) return '表現優秀！你已經能自信、專業地應對這個情境。'
  if (average >= 50) return '表現不錯，但還有幾個地方可以更好，建議複習下方的 SOP。'
  return '這關還需要多練習，先看看下方的 SOP 重點再挑戰一次吧。'
}

const effectSum = choice => DIMENSIONS.reduce((sum, d) => sum + (choice.effect?.[d] ?? 0), 0)

/**
 * Best-scoring choice at every reachable node: the choice whose effects, plus the best that
 * can still be earned after it, add up highest. Ties go to the earlier choice.
 */
function planBest(scenario) {
  const memo = new Map()
  const visiting = new Set()
  const value = nodeId => {
    if (memo.has(nodeId)) return memo.get(nodeId).value
    if (visiting.has(nodeId)) return 0
    visiting.add(nodeId)
    let best = { value: -Infinity, index: 0 }
    scenario.nodes[nodeId].choices.forEach((choice, index) => {
      const total = effectSum(choice) + (choice.next === null ? 0 : value(choice.next))
      if (total > best.value) best = { value: total, index }
    })
    visiting.delete(nodeId)
    memo.set(nodeId, best)
    return best.value
  }
  value(scenario.start)
  return memo
}

export function bestChoiceAt(scenario, nodeId) {
  return planBest(scenario).get(nodeId)?.index ?? 0
}

/** The model run through a scenario: [{ nodeId, choiceIndex }, ...] from start to the ending. */
export function bestPath(scenario) {
  const plan = planBest(scenario)
  const path = []
  let nodeId = scenario.start
  while (nodeId !== null && plan.has(nodeId) && path.length < plan.size) {
    const choiceIndex = plan.get(nodeId).index
    path.push({ nodeId, choiceIndex })
    nodeId = scenario.nodes[nodeId].choices[choiceIndex].next
  }
  return path
}

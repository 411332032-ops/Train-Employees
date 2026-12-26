// Rendering pieces shared by the scripted result page (ui-result.js) and the AI result page (ui-result-ai.js).
const COUNT_UP_MS = 1200

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const CAPABILITIES = [
  ['friendly', '情緒安撫', '親切度'],
  ['professional', 'SOP 準確度', '專業度'],
  ['satisfaction', '顧客滿意度', '滿意度'],
]

export const TITLES = {
  'a-serving': '送餐節奏掌控',
  'b-allergen': '過敏安心守護',
  'c-spice': '辣度推薦專家',
  'd-complaint': '客訴拆彈專家',
  'e-wrong-order': '訂單修正能手',
  'f-quality': '品質把關員',
  'g-billing': '結帳爭議調解',
  'h-crowd': '人潮調度師',
  'i-phone-reservation': '電話訂位達人',
  'j-meeting': '會議節奏大師',
  'k-handoff': '跨團隊交接穩棋手',
  'l-conflict': '衝突調解仲裁員',
  'm-ai-complaint': '客訴拆彈專家',
  'n-ai-conflict': '衝突調解仲裁員',
}

export function gradeForTotal(total) {
  const average = total / 3
  if (average >= 85) return 'S'
  if (average >= 70) return 'A'
  if (average >= 50) return 'B'
  return 'C'
}

export function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export function link(href, className, text) {
  const a = el('a', className, text)
  a.href = href
  return a
}

export function countUp(target, to) {
  if (reducedMotion || to === 0) {
    target.textContent = String(to)
    return
  }
  const t0 = performance.now()
  const tick = now => {
    const progress = Math.min(1, (now - t0) / COUNT_UP_MS)
    target.textContent = String(Math.round(to * progress))
    if (progress < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  setTimeout(() => (target.textContent = String(to)), COUNT_UP_MS + 200)
}

export function resultTitle(scenario, grade) {
  if (grade === 'S' || grade === 'A') return TITLES[scenario.id] ?? '情境達人'
  if (grade === 'B') return '持續練習中'
  return '再加油'
}

export function renderBars(scores) {
  const bars = el('div', 'bars')
  const fills = []

  for (const [key, label, note] of CAPABILITIES) {
    const item = el('div', 'bar')
    const head = el('div', 'bar__head')
    head.append(el('span', null, label), el('span', 'bar__value', String(scores[key])))

    const track = el('div', 'bar__track')
    track.setAttribute('role', 'progressbar')
    track.setAttribute('aria-valuemin', '0')
    track.setAttribute('aria-valuemax', '100')
    track.setAttribute('aria-valuenow', String(scores[key]))
    track.setAttribute('aria-label', label)

    const fill = el('div', 'bar__fill')
    fill.setAttribute('aria-hidden', 'true')
    track.append(fill)

    item.append(head, track, el('p', 'bar__note', note))
    bars.append(item)
    fills.push([fill, scores[key]])
  }

  requestAnimationFrame(() =>
    requestAnimationFrame(() => fills.forEach(([fill, value]) => (fill.style.width = `${value}%`))),
  )
  return bars
}

export function renderHero(scenario, stars, total, previousBest, summary) {
  const hero = el('section', 'result-hero')
  hero.append(el('p', 'result__kicker', scenario.title))

  const grade = gradeForTotal(total)
  const badge = el('div', 'level-badge', grade)
  badge.append(el('small', null, '級'))
  badge.setAttribute('role', 'img')
  badge.setAttribute('aria-label', `${grade} 級`)

  const scoreline = el('div', 'result__scoreline')
  const score = el('p', 'result__score')
  const number = el('strong', null, '0')
  score.append(number, el('span', null, ' / 300'))
  scoreline.append(badge, score)
  hero.append(scoreline)

  hero.append(el('p', 'result__title', resultTitle(scenario, grade)))
  hero.append(el('p', 'result__summary', summary))
  hero.append(el('p', 'result__meta', `${stars} 顆星${stars > previousBest ? ' · 新紀錄' : ''}`))

  countUp(number, total)
  return hero
}

import { loadCatalog, loadSop } from './content.js'
import { replay, starRating, verdict, bestPath, bestChoiceAt } from './engine.js'
import { aboutLink } from './knowledge.js'
import { getBestStars, saveBestStars } from './storage.js'

const root = document.getElementById('result')
const COUNT_UP_MS = 1200
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const CAPABILITIES = [
  ['friendly', '情緒安撫', '親切度'],
  ['professional', 'SOP 準確度', '專業度'],
  ['satisfaction', '顧客滿意度', '滿意度'],
]

const TITLES = {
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
}

const GRADE = { 3: 'S', 2: 'A', 1: 'B', 0: 'C' }

function gradeForTotal(total) {
  const average = total / 3
  if (average >= 85) return 'S'
  if (average >= 70) return 'A'
  if (average >= 50) return 'B'
  return 'C'
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function link(href, className, text) {
  const a = el('a', className, text)
  a.href = href
  return a
}

function showNotice(message, playId) {
  const box = el('div', 'notice')
  box.append(el('p', null, message))
  if (playId) box.append(link(`play.html?id=${encodeURIComponent(playId)}`, 'btn', '去演練這關'), document.createTextNode(' '))
  box.append(link('index.html', 'btn btn--ghost', '回關卡地圖'))
  root.replaceChildren(box)
}

function parsePath(raw) {
  if (raw === null || raw === '') return []
  const parts = raw.split(',')
  return parts.every(p => /^\d+$/.test(p)) ? parts.map(Number) : null
}

function countUp(target, to) {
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

function signed(value) {
  return value > 0 ? `+${value}` : String(value)
}

function classify(choice) {
  const satisfaction = choice.effect?.satisfaction ?? 0
  const professional = choice.effect?.professional ?? 0
  const friendly = choice.effect?.friendly ?? 0

  if (professional < 0 || satisfaction < 0) return { label: '踩雷', tone: 'bad', miss: true }
  if (satisfaction > 0 && professional >= 0 && friendly >= 0) return { label: '亮點', tone: 'good', miss: false }
  return { label: '維持', tone: 'neutral', miss: false }
}

function resultTitle(scenario, grade) {
  if (grade === 'S' || grade === 'A') return TITLES[scenario.id] ?? '情境達人'
  if (grade === 'B') return '持續練習中'
  return '再加油'
}

function renderBars(scores) {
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

function renderAnalysis(choice, info, sopList) {
  const wrap = el('div', 'timeline__analysis')
  const effects = choice.effect ?? {}

  const deltas = el('div', 'timeline__deltas')
  for (const [key, label] of [['satisfaction', '滿意度'], ['professional', '專業度'], ['friendly', '親切度']]) {
    const value = effects[key] ?? 0
    const tone = value > 0 ? 'pos' : value < 0 ? 'neg' : 'flat'
    deltas.append(el('span', `timeline__delta timeline__delta--${tone}`, `${label} ${signed(value)}`))
  }
  wrap.append(deltas, el('p', 'timeline__pick', `你：${choice.text}`))

  const explanation = el('p', 'timeline__explanation')
  if (info.miss) {
    explanation.textContent = '這個選項讓專業度或滿意度受損；即使當下可能讓客人開心，也不建議複製。下次可以先確認事實、把能承諾的範圍說清楚，再給出下一步。'
  } else if (info.label === '亮點') {
    explanation.textContent = '這個選項在專業與親切度上都守住，是一個可以複製的穩健做法。'
  } else {
    explanation.textContent = '這個選項的效果相稱；下次可以觀察客人反應，再決定是否更積極或更穩健。'
  }
  wrap.append(explanation)

  if (choice.sop) {
    const entry = sopList.find(s => s.id === choice.sop)
    if (entry) {
      const sopDetails = el('details', 'timeline__sop')
      const sopSummary = el('summary', null, `SOP 錦囊：${entry.title}`)
      if (entry.draft) sopSummary.append(' ', el('span', 'badge-draft', '待確認'))
      const body = el('pre', 'timeline__sop-body')
      const source = el('p', 'timeline__sop-source', `出處：${entry.file}`)
      sopDetails.append(sopSummary, body, source)
      let loaded = false
      sopDetails.addEventListener('toggle', async () => {
        if (!sopDetails.open || loaded) return
        loaded = true
        try {
          body.textContent = await loadSop(entry)
        } catch {
          body.textContent = 'SOP 載入失敗。'
          loaded = false
        }
      })
      wrap.append(sopDetails)
    }
  }

  return wrap
}

function buildTimeline(session, scenario, sopList) {
  const list = el('ol', 'timeline')
  if (!session.history.length) {
    list.append(el('li', 'timeline__empty', '尚無對話紀錄。'))
    return list
  }

  session.history.forEach((entry, index) => {
    const node = scenario.nodes[entry.nodeId]
    const choice = node.choices[entry.choiceIndex]
    const info = classify(choice)

    const item = el('li', `timeline__item timeline__item--${info.tone}`)
    const marker = el('span', 'timeline__marker', String(index + 1))
    marker.setAttribute('aria-hidden', 'true')

    const body = el('div', 'timeline__body')
    const head = el('div', 'timeline__head')
    head.append(
      el('span', `timeline__label timeline__label--${info.tone}`, info.label),
      el('span', 'timeline__round', `第 ${index + 1} 輪`),
    )

    const excerpt = el('p', 'timeline__excerpt')
    excerpt.append(
      el('span', 'timeline__quote', `客人：${node.customer}`),
      document.createTextNode(' '),
      el('span', 'timeline__quote', `你：${choice.text}`),
    )

    const details = el('details', 'timeline__detail')
    details.append(el('summary', null, '查看這輪的解析'), renderAnalysis(choice, info, sopList))
    body.append(head, excerpt, details)

    item.append(marker, body)
    list.append(item)
  })

  return list
}

function renderModel(scenario, session) {
  const panel = el('section', 'result-panel result-panel--model')
  panel.append(el('h2', null, '標準應對示範'))
  panel.append(el('p', 'section__hint', '依最佳路徑整理的滿分應對，可以直接對照自己的回答，邊看邊練習說出口。'))

  const list = el('ol', 'model')
  bestPath(scenario).forEach(({ nodeId, choiceIndex }, index) => {
    const node = scenario.nodes[nodeId]
    const mine = session.history.some(h => h.nodeId === nodeId && h.choiceIndex === choiceIndex)
    const item = el('li', 'model__item')
    const head = el('div', 'model__head')
    head.append(el('span', 'model__round', `第 ${index + 1} 輪`))
    if (mine) head.append(el('span', 'model__match', '你也這樣回答'))
    item.append(head, el('p', 'model__customer', `客人：${node.customer}`), el('p', 'model__reply', node.choices[choiceIndex].text))
    list.append(item)
  })
  panel.append(list)
  return panel
}

function buildReport(scenario, session, total, grade, stars) {
  const lines = [
    '【外場新人 RPG 訓練成績單】',
    `關卡：${scenario.title}`,
    `總分：${total} / 300（${stars} 顆星）`,
    `等級評價：${grade} 級・${resultTitle(scenario, grade)}`,
    `能力表現：滿意度 ${session.scores.satisfaction}、專業度 ${session.scores.professional}、親切度 ${session.scores.friendly}`,
    '',
    '待改進重點：',
  ]
  const misses = session.history
    .map((entry, index) => ({ entry, index, choice: scenario.nodes[entry.nodeId].choices[entry.choiceIndex] }))
    .filter(({ choice }) => classify(choice).miss)
  if (!misses.length) lines.push('本次沒有踩雷的回應，繼續保持！')
  for (const { entry, index, choice } of misses) {
    const better = scenario.nodes[entry.nodeId].choices[bestChoiceAt(scenario, entry.nodeId)]
    lines.push(`第 ${index + 1} 輪`, `   你說：${choice.text}`, `   建議說：${better.text}`)
  }
  return lines.join('\n')
}

let toastTimer
function showToast(message) {
  let toast = document.getElementById('toast')
  if (!toast) {
    toast = el('div', 'toast')
    toast.id = 'toast'
    toast.setAttribute('role', 'status')
    document.body.append(toast)
  }
  toast.textContent = message
  toast.classList.add('toast--show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove('toast--show'), 2800)
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = el('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;top:-100px;opacity:0'
    document.body.append(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    return ok
  }
}

function renderHero(scenario, stars, total, previousBest, summary) {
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

async function start() {
  const params = new URLSearchParams(location.search)
  const id = params.get('id')
  const path = parsePath(params.get('path'))
  if (!id || path === null) return showNotice('這場演練尚未完成或網址有誤。')

  let catalog
  try {
    catalog = await loadCatalog()
  } catch {
    return showNotice('成績載入失敗，請檢查網路後再試一次。')
  }
  const index = catalog.items.findIndex(i => i.meta.id === id)
  const item = catalog.items[index]
  if (!item?.scenario) return showNotice('找不到這個情境。')

  let session
  try {
    session = replay(item.scenario, path)
  } catch {
    return showNotice('這場演練尚未完成或網址有誤。', id)
  }
  if (!session.finished) return showNotice('這場演練尚未完成或網址有誤。', id)

  const stars = starRating(session)
  const previousBest = getBestStars(id)
  saveBestStars(id, stars)
  document.title = `${item.scenario.title} 結算 - 外場新人 RPG 訓練場`

  const report = el('section', 'report')
  const total = Object.values(session.scores).reduce((sum, n) => sum + n, 0)
  report.append(renderHero(item.scenario, stars, total, previousBest, verdict(session.scores)))

  const capabilities = el('section', 'result-panel')
  capabilities.append(el('h2', null, '能力表現'))
  capabilities.append(el('p', 'section__hint', '依滿意度、專業度、親切度三項即時計算。'))
  capabilities.append(renderBars(session.scores))
  report.append(capabilities)

  const review = el('section', 'result-panel result-panel--review')
  review.append(el('h2', null, `對話復盤（${session.history.length} 輪）`))
  review.append(el('p', 'section__hint', '預設只顯示每輪的踩雷／亮點，展開即可看到解析與 SOP 錦囊。'))
  review.append(buildTimeline(session, item.scenario, catalog.sop))
  report.append(review)

  report.append(renderModel(item.scenario, session))

  const actions = el('div', 'actions')
  const copy = el('button', 'btn', '一鍵複製訓練成績單')
  copy.type = 'button'
  copy.addEventListener('click', async () => {
    const text = buildReport(item.scenario, session, total, gradeForTotal(total), stars)
    showToast((await copyText(text)) ? '已複製成績單，可直接貼給店長！' : '複製失敗，請手動選取文字後複製。')
  })
  actions.append(copy, link(`play.html?id=${encodeURIComponent(id)}`, 'btn', '重玩這關'))
  const next = catalog.items.slice(index + 1).find(i => i.scenario)
  if (next) actions.append(link(`play.html?id=${encodeURIComponent(next.meta.id)}`, 'btn', '下一關 →'))
  actions.append(link(aboutLink(id), 'btn btn--ghost', '回知識庫複習'), link('index.html', 'btn btn--ghost', '回關卡地圖'))
  report.append(actions)

  root.replaceChildren(report)
}

start()
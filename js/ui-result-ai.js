import { loadCatalog, loadSop } from './content.js'
import { starRating, verdict } from './engine.js'
import { aboutLink } from './knowledge.js'
import { getBestStars, saveBestStars } from './storage.js'
import { loadAiResult } from './ai-result.js'
import { el, link, renderBars, renderHero } from './result-parts.js'

function showNotice(root, message, playId) {
  const box = el('div', 'notice')
  box.append(el('p', null, message))
  if (playId) box.append(link(`play.html?id=${encodeURIComponent(playId)}`, 'btn', '重玩這關'), document.createTextNode(' '))
  box.append(link('index.html', 'btn btn--ghost', '回關卡地圖'))
  root.replaceChildren(box)
}

function feedbackList(title, items, emptyText) {
  const group = el('div', 'ai-feedback__group')
  group.append(el('h3', null, title))
  const list = el('ul', 'ai-feedback__list')
  for (const item of items.length ? items : [emptyText]) list.append(el('li', null, item))
  group.append(list)
  return group
}

function renderTranscript(scenario, transcript) {
  const panel = el('section', 'result-panel result-panel--model')
  panel.append(el('h2', null, '完整對話'))
  const list = el('ol', 'transcript')
  for (const line of transcript) {
    const mine = line.role === 'user'
    const item = el('li', `transcript__line${mine ? ' transcript__line--user' : ''}`)
    item.append(el('span', 'transcript__who', mine ? '你' : scenario.customer.name), el('p', null, line.text))
    list.append(item)
  }
  panel.append(list)
  return panel
}

function renderSops(sopIds, sopList) {
  const panel = el('section', 'result-panel result-panel--model')
  panel.append(el('h2', null, '建議複習的 SOP'))
  for (const id of sopIds) {
    const entry = sopList.find(s => s.id === id)
    if (!entry) continue
    const details = el('details', 'result-sop')
    details.append(el('summary', null, entry.title))
    const body = el('pre', 'result-sop__body')
    details.append(body)
    details.addEventListener('toggle', async () => {
      if (!details.open || body.textContent) return
      try {
        body.textContent = await loadSop(entry)
      } catch {
        body.textContent = 'SOP 載入失敗。'
      }
    })
    panel.append(details)
  }
  return panel
}

export async function showAiResult(root, id) {
  let catalog
  try {
    catalog = await loadCatalog()
  } catch {
    return showNotice(root, '成績載入失敗，請檢查網路後再試一次。')
  }
  const index = catalog.items.findIndex(i => i.meta.id === id)
  const scenario = catalog.items[index]?.scenario
  if (!scenario || scenario.type !== 'ai-chat') return showNotice(root, '找不到這個情境。')

  const result = loadAiResult(id)
  if (!result) return showNotice(root, 'AI 演練結果只保留在這次瀏覽，請重新演練。', id)

  const { scores } = result
  const stars = starRating({ scores })
  const previousBest = getBestStars(id)
  saveBestStars(id, stars)
  document.title = `${scenario.title} 結算 - 外場新人 RPG 訓練場`
  const total = scores.satisfaction + scores.professional + scores.friendly

  const report = el('section', 'report')
  report.append(renderHero(scenario, stars, total, previousBest, verdict(scores)))

  const capabilities = el('section', 'result-panel')
  capabilities.append(el('h2', null, '能力表現'))
  capabilities.append(el('p', 'section__hint', '由 AI 依這一關的目標與 SOP 評分。'))
  capabilities.append(renderBars(scores))
  report.append(capabilities)

  const feedback = el('section', 'result-panel result-panel--review')
  feedback.append(el('h2', null, '教練回饋'))
  feedback.append(feedbackList('做得好的地方', result.strengths, '這次沒有特別突出的地方，再試一次看看。'))
  feedback.append(feedbackList('可以再改進', result.improvements, '沒有需要特別改進的地方，繼續保持！'))
  report.append(feedback)

  report.append(renderTranscript(scenario, result.transcript))
  report.append(renderSops(result.sop, catalog.sop))

  const actions = el('div', 'actions')
  actions.append(
    link(`play.html?id=${encodeURIComponent(id)}`, 'btn', '重玩這關'),
    link(aboutLink(id), 'btn btn--ghost', '回知識庫複習'),
    link('index.html', 'btn btn--ghost', '回關卡地圖'),
  )
  report.append(actions)
  root.replaceChildren(report)
}

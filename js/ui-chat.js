import { loadSop } from './content.js'
import { moodFace } from './icons.js'
import { MAX_MESSAGE_CHARS } from './chat-rules.js'
import { createChat, userTurns, canSend, beginSend, receiveReply, failSend, isComplete } from './chat-session.js'
import { requestChat, requestGrade, describeError, isConfigured, ChatApiError } from './chat-api.js'
import { saveAiResult } from './ai-result.js'

const MOOD_LABELS = { happy: '開心', worried: '擔心', angry: '生氣', confused: '困惑', neutral: '平靜' }

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function backLink(label = '回關卡地圖') {
  const a = el('a', 'btn btn--ghost', label)
  a.href = 'index.html'
  return a
}

function showNotConfigured(root) {
  const box = el('div', 'notice')
  box.setAttribute('role', 'alert')
  box.append(el('p', null, 'AI 功能尚未設定，請先玩選項式的關卡。'), backLink())
  root.replaceChildren(box)
}

function buildSop(scenario, sopList) {
  const entry = sopList.find(s => s.id === scenario.sop[0])
  if (!entry) return null
  const details = el('details', 'sop')
  const summary = el('summary', null, `SOP 錦囊：${entry.title}`)
  if (entry.draft) summary.append(' ', el('span', 'badge-draft', '待確認'))
  const body = el('pre', 'sop__body')
  details.append(summary, body, el('p', 'sop__source', `出處：${entry.file}`))
  details.addEventListener('toggle', async () => {
    if (!details.open || body.textContent) return
    try {
      body.textContent = await loadSop(entry)
    } catch {
      body.textContent = 'SOP 載入失敗。'
    }
  })
  return details
}

export function playChat(root, scenario, sopList) {
  if (!isConfigured()) return showNotConfigured(root)
  document.title = `${scenario.title} - 外場新人 RPG 訓練場`

  const ui = {
    face: el('div', 'customer-face'),
    bubble: el('div', 'bubble bubble--idle'),
    log: el('ol', 'chat-log'),
    status: el('div', 'chat-status'),
    round: el('p', 'chat-round'),
    input: el('textarea', 'chat-input'),
    send: el('button', 'btn', '送出'),
    announce: el('div', 'visually-hidden'),
  }
  ui.face.setAttribute('aria-hidden', 'true')
  ui.announce.setAttribute('role', 'status')
  ui.announce.setAttribute('aria-live', 'polite')
  ui.status.setAttribute('role', 'alert')
  ui.input.maxLength = MAX_MESSAGE_CHARS
  ui.input.rows = 3
  ui.input.placeholder = '輸入你要對客人說的話…'
  ui.input.setAttribute('aria-label', '你的回答')
  ui.send.type = 'button'

  const visual = el('section', 'panel visual')
  visual.append(el('p', 'scene-title', scenario.title), el('p', 'customer-name', scenario.customer.name), ui.face, ui.bubble)
  const form = el('div', 'chat-form')
  form.append(ui.input, ui.send)
  const dialogue = el('section', 'panel dialogue')
  dialogue.append(ui.round, ui.log, ui.status, form)
  const sop = buildSop(scenario, sopList)
  if (sop) dialogue.append(sop)
  dialogue.append(ui.announce)
  const stage = el('div', 'stage')
  stage.append(visual, dialogue)
  root.replaceChildren(stage)

  let chat = createChat(scenario)
  let failures = 0
  let grading = false

  function paint() {
    ui.face.replaceChildren(moodFace(chat.mood))
    ui.face.className = `customer-face mood-${chat.mood}`
    ui.bubble.textContent = `${scenario.customer.name}現在的心情：${MOOD_LABELS[chat.mood] ?? '平靜'}`
    ui.log.replaceChildren(
      ...chat.messages.map(m => {
        const mine = m.role === 'user'
        const item = el('li', `chat-line${mine ? ' chat-line--user' : ''}`)
        item.append(el('span', 'chat-line__who', mine ? '你' : scenario.customer.name), el('p', null, m.text))
        return item
      }),
    )
    ui.log.scrollTop = ui.log.scrollHeight
    const finished = isComplete(chat) || grading
    ui.round.textContent = finished ? '對話結束，AI 教練評分中…' : `第 ${Math.min(userTurns(chat) + 1, chat.rounds)} / ${chat.rounds} 回合`
    const locked = chat.pending || finished
    ui.input.disabled = locked
    ui.send.disabled = locked || !canSend(chat, ui.input.value)
  }

  function showError(kind, retry, retryLabel) {
    const { text, offerMap } = describeError(kind, failures)
    const box = el('div', 'notice')
    box.append(el('p', null, text))
    const again = el('button', 'btn', retryLabel)
    again.type = 'button'
    again.addEventListener('click', retry)
    box.append(again)
    if (offerMap) box.append(document.createTextNode(' '), backLink('改玩選項關卡'))
    ui.status.replaceChildren(box)
  }

  const kindOf = e => (e instanceof ChatApiError ? e.kind : 'server')

  async function grade() {
    grading = true
    ui.status.replaceChildren()
    paint()
    try {
      const result = await requestGrade(scenario.id, chat.messages)
      saveAiResult(scenario.id, {
        scores: { satisfaction: result.satisfaction, professional: result.professional, friendly: result.friendly },
        strengths: result.strengths,
        improvements: result.improvements,
        sop: result.sop,
        transcript: chat.messages,
      })
      location.href = `result.html?id=${encodeURIComponent(scenario.id)}&ai=1`
    } catch (e) {
      grading = false
      failures += 1
      showError(kindOf(e), grade, '重新評分')
      ui.round.textContent = '評分失敗，對話已保留'
    }
  }

  async function onSend() {
    const text = ui.input.value
    if (!canSend(chat, text)) return
    chat = beginSend(chat, text)
    ui.input.value = ''
    ui.status.replaceChildren()
    paint()
    try {
      const reply = await requestChat(scenario.id, chat.messages)
      chat = receiveReply(chat, reply)
      failures = 0
      ui.announce.textContent = `${scenario.customer.name}（${MOOD_LABELS[chat.mood] ?? '平靜'}）：${reply.reply}`
    } catch (e) {
      chat = failSend(chat)
      ui.input.value = text
      failures += 1
      paint()
      showError(kindOf(e), onSend, '重試')
      return
    }
    paint()
    if (isComplete(chat)) return grade()
    ui.input.focus()
  }

  ui.send.addEventListener('click', onSend)
  ui.input.addEventListener('input', paint)
  ui.input.addEventListener('keydown', e => {
    // Enter sends, Shift+Enter breaks the line; never send while an IME is composing Chinese
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      onSend()
    }
  })

  paint()
  ui.input.focus({ preventScroll: true })
}

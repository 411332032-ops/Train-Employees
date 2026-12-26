import { MAX_MESSAGE_CHARS } from './chat-rules.js'

export function createChat(scenario) {
  return {
    messages: [{ role: 'customer', text: scenario.opening }],
    mood: scenario.customer.mood,
    rounds: scenario.rounds,
    pending: false,
  }
}

export const userTurns = chat => chat.messages.filter(m => m.role === 'user').length

const lastRole = chat => chat.messages[chat.messages.length - 1].role

export function canSend(chat, text) {
  const trimmed = typeof text === 'string' ? text.trim() : ''
  return (
    !chat.pending &&
    userTurns(chat) < chat.rounds &&
    lastRole(chat) === 'customer' &&
    trimmed.length > 0 &&
    Array.from(trimmed).length <= MAX_MESSAGE_CHARS
  )
}

export function beginSend(chat, text) {
  if (!canSend(chat, text)) throw new Error('現在不能送出這句話')
  return { ...chat, messages: [...chat.messages, { role: 'user', text: text.trim() }], pending: true }
}

export function receiveReply(chat, { reply, mood }) {
  return { ...chat, messages: [...chat.messages, { role: 'customer', text: reply }], mood, pending: false }
}

export function failSend(chat) {
  const messages = lastRole(chat) === 'user' ? chat.messages.slice(0, -1) : chat.messages
  return { ...chat, messages, pending: false }
}

export const isComplete = chat => !chat.pending && userTurns(chat) === chat.rounds && lastRole(chat) === 'customer'

// Enter sends, Shift+Enter breaks the line. Never send while an IME is composing Chinese:
// Safari reports isComposing=false on the Enter that confirms a character, but keyCode is 229.
export const isSendKey = e => e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229

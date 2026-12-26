import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createChat, userTurns, canSend, beginSend, receiveReply, failSend, isComplete, isSendKey } from '../js/chat-session.js'

const scenario = { customer: { name: '張大哥', mood: 'worried' }, opening: '怎麼等這麼久？', rounds: 2 }

test('a new chat holds only the opening line and the scenario mood', () => {
  const chat = createChat(scenario)
  assert.deepEqual(chat.messages, [{ role: 'customer', text: '怎麼等這麼久？' }])
  assert.equal(chat.mood, 'worried')
  assert.equal(chat.rounds, 2)
  assert.equal(chat.pending, false)
  assert.equal(userTurns(chat), 0)
})

test('canSend rejects blank, 201-char, pending, and after the last round; 200 chars is fine', () => {
  const chat = createChat(scenario)
  assert.equal(canSend(chat, '您好'), true)
  assert.equal(canSend(chat, '   '), false)
  assert.equal(canSend(chat, ''), false)
  assert.equal(canSend(chat, '字'.repeat(200)), true)
  assert.equal(canSend(chat, '字'.repeat(201)), false)
  assert.equal(canSend(beginSend(chat, '您好'), '再說'), false)
  const done = receiveReply(beginSend(receiveReply(beginSend(chat, 'a'), { reply: 'b', mood: 'happy' }), 'c'), { reply: 'd', mood: 'happy' })
  assert.equal(canSend(done, 'e'), false)
})

test('beginSend trims the text, appends it and marks pending', () => {
  const next = beginSend(createChat(scenario), '  您好  ')
  assert.deepEqual(next.messages.at(-1), { role: 'user', text: '您好' })
  assert.equal(next.pending, true)
})

test('a second beginSend while pending throws, so a double click sends once', () => {
  const sending = beginSend(createChat(scenario), '您好')
  assert.throws(() => beginSend(sending, '您好'))
  assert.equal(sending.messages.filter(m => m.role === 'user').length, 1)
})

test('receiveReply appends the customer line, clears pending, updates mood', () => {
  const next = receiveReply(beginSend(createChat(scenario), '您好'), { reply: '好吧', mood: 'angry' })
  assert.deepEqual(next.messages.at(-1), { role: 'customer', text: '好吧' })
  assert.equal(next.pending, false)
  assert.equal(next.mood, 'angry')
})

test('failSend removes the unanswered user line and the failed turn does not count', () => {
  const sent = beginSend(createChat(scenario), '您好')
  const failed = failSend(sent)
  assert.equal(failed.pending, false)
  assert.equal(userTurns(failed), 0)
  assert.deepEqual(failed.messages, createChat(scenario).messages)
  assert.equal(canSend(failed, '您好'), true)
})

test('isComplete is true only after the last customer reply', () => {
  let chat = createChat(scenario)
  assert.equal(isComplete(chat), false)
  chat = receiveReply(beginSend(chat, 'a'), { reply: 'b', mood: 'happy' })
  assert.equal(isComplete(chat), false)
  chat = beginSend(chat, 'c')
  assert.equal(isComplete(chat), false)
  chat = receiveReply(chat, { reply: 'd', mood: 'happy' })
  assert.equal(isComplete(chat), true)
})

test('the helpers do not mutate the chat they are given', () => {
  const chat = createChat(scenario)
  beginSend(chat, 'a')
  assert.equal(chat.messages.length, 1)
  assert.equal(chat.pending, false)
})

test('isSendKey: plain Enter sends; Shift+Enter, IME composition (including Safari keyCode 229) and other keys do not', () => {
  const key = extra => ({ key: 'Enter', shiftKey: false, isComposing: false, keyCode: 13, ...extra })
  assert.equal(isSendKey(key()), true)
  assert.equal(isSendKey(key({ shiftKey: true })), false)
  assert.equal(isSendKey(key({ isComposing: true })), false)
  assert.equal(isSendKey(key({ keyCode: 229 })), false) // Safari reports isComposing=false on the Enter that confirms a character
  assert.equal(isSendKey(key({ key: 'a', keyCode: 65 })), false)
})

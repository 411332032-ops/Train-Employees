import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkMessages, MAX_MESSAGE_CHARS, MAX_CUSTOMER_CHARS, MAX_TOTAL_CHARS } from '../js/chat-rules.js'

const c = text => ({ role: 'customer', text })
const u = text => ({ role: 'user', text })

// opening + n full exchanges, ending on the customer
const complete = n => [c('開場'), ...Array.from({ length: n }, (_, i) => [u(`答${i}`), c(`回${i}`)]).flat()]

test('limits are the spec values', () => {
  assert.equal(MAX_MESSAGE_CHARS, 200)
  assert.equal(MAX_CUSTOMER_CHARS, 600)
  assert.equal(MAX_TOTAL_CHARS, 6000)
})

test('accepts a chat sequence ending with a user line', () => {
  assert.equal(checkMessages([c('開場'), u('您好')], 5, 'chat'), null)
})

test('accepts a complete grade sequence', () => {
  assert.equal(checkMessages(complete(5), 5, 'grade'), null)
})

test('rejects non-array, empty, first line from user, repeated roles, unknown role, blank or non-string text', () => {
  const bad = [
    'x',
    null,
    [],
    [u('a'), c('b')],
    [c('a'), c('b'), u('c')],
    [c('a'), { role: 'bot', text: 'x' }],
    [c('a'), u('   ')],
    [c('a'), { role: 'user', text: 5 }],
  ]
  for (const messages of bad) {
    assert.equal(typeof checkMessages(messages, 5, 'chat'), 'string', JSON.stringify(messages))
  }
})

test('rejects a user line of 201 chars but accepts 200', () => {
  assert.equal(checkMessages([c('a'), u('字'.repeat(200))], 5, 'chat'), null)
  assert.equal(typeof checkMessages([c('a'), u('字'.repeat(201))], 5, 'chat'), 'string')
})

test('rejects a customer line over 600 chars and a total over 6000', () => {
  assert.equal(typeof checkMessages([c('字'.repeat(601)), u('a')], 5, 'chat'), 'string')
  const long = Array.from({ length: 8 }, () => [c('字'.repeat(600)), u('字'.repeat(200))]).flat()
  assert.equal(typeof checkMessages([...long, c('字'.repeat(600)), u('a')], 20, 'chat'), 'string')
})

test('chat: rejects when the last line is the customer, or user lines exceed rounds', () => {
  assert.equal(typeof checkMessages([c('a')], 5, 'chat'), 'string')
  assert.equal(typeof checkMessages([c('a'), u('b'), c('c')], 5, 'chat'), 'string')
  assert.equal(checkMessages([...complete(2), u('三')], 3, 'chat'), null)
  assert.equal(typeof checkMessages([...complete(3), u('四')], 3, 'chat'), 'string')
})

test('grade: rejects when user lines are fewer or more than rounds, or when the last line is the user', () => {
  assert.equal(typeof checkMessages(complete(4), 5, 'grade'), 'string')
  assert.equal(typeof checkMessages(complete(6), 5, 'grade'), 'string')
  assert.equal(typeof checkMessages([...complete(4), u('x')], 5, 'grade'), 'string')
})

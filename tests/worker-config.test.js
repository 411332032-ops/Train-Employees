import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const toml = readFileSync('worker/wrangler.toml', 'utf8')

test('the per-IP rate limit stays well under the Gemini free daily quota (at most 10 requests per 60 s)', () => {
  const limit = Number(toml.match(/^\s*limit\s*=\s*(\d+)/m)?.[1])
  const period = Number(toml.match(/^\s*period\s*=\s*(\d+)/m)?.[1])
  assert.equal(period, 60)
  assert.ok(limit >= 6 && limit <= 10, `limit is ${limit}; one 5-round session needs 6 requests`)
})

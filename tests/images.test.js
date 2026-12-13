import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

test('every image referenced from a page exists and has alt text', () => {
  for (const page of ['index.html', 'about.html', 'play.html', 'result.html']) {
    const html = readFileSync(page, 'utf8')
    for (const tag of html.match(/<img\b[^>]*>/g) ?? []) {
      const src = tag.match(/src="([^"]+)"/)?.[1]
      assert.ok(src && existsSync(src), `${page} 引用了不存在的圖片 ${src}`)
      assert.match(tag, /alt="[^"]+"/, `${page} 的 ${src} 沒有替代文字`)
    }
  }
})

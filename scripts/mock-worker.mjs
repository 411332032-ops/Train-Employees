// A stand-in for the Cloudflare Worker, for trying the AI levels without an API key.
//   npm run mock:worker                 canned replies on http://localhost:8787
//   MOCK_FAIL=busy|network|blocked|server npm run mock:worker   makes /chat fail that way
import http from 'node:http'

const port = Number(process.env.MOCK_PORT) || 8787
const FAIL = process.env.MOCK_FAIL ?? ''
const MOODS = ['worried', 'confused', 'neutral', 'happy', 'happy']
const SOP_FOR = { 'm-ai-complaint': 'complaint-response', 'n-ai-conflict': 'conflict-mediation' }
const STATUS_FOR = { busy: 429, blocked: 422, server: 502 }

function send(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
  })
  res.end(body === undefined ? undefined : JSON.stringify(body))
}

http
  .createServer((req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204)
    let raw = ''
    req.on('data', chunk => (raw += chunk))
    req.on('end', () => {
      let body = {}
      try {
        body = JSON.parse(raw)
      } catch {
        return send(res, 400, { error: 'bad-request' })
      }
      const turns = (body.messages ?? []).filter(m => m.role === 'user').length
      if (req.url === '/chat') {
        if (FAIL === 'network') return req.socket.destroy()
        if (STATUS_FOR[FAIL]) return send(res, STATUS_FOR[FAIL], { error: FAIL })
        return send(res, 200, { reply: `（模擬顧客）收到你的第 ${turns} 句了，好吧。`, mood: MOODS[(turns - 1) % MOODS.length] })
      }
      if (req.url === '/grade') {
        const sop = SOP_FOR[body.scenarioId]
        return send(res, 200, {
          satisfaction: 88, professional: 76, friendly: 82,
          strengths: ['一開始就先道歉', '語氣親切'],
          improvements: ['可以更明確說出下一步與時間'],
          sop: sop ? [sop] : [],
        })
      }
      return send(res, 404, { error: 'not-found' })
    })
  })
  .listen(port, () => console.log(`mock worker on http://localhost:${port}${FAIL ? ` (failing: ${FAIL})` : ''}`))

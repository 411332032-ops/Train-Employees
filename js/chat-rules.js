// Shared by the browser and the Worker: the limits on an AI chat transcript.
export const MAX_MESSAGE_CHARS = 200
export const MAX_CUSTOMER_CHARS = 600
export const MAX_TOTAL_CHARS = 6000

const ROLES = ['customer', 'user']

/**
 * Returns null when the transcript is acceptable, otherwise a short reason.
 * 'chat': ends on a user line, 1..rounds user lines. 'grade': ends on a customer line, exactly rounds user lines.
 */
export function checkMessages(messages, rounds, expect) {
  if (!Array.isArray(messages) || messages.length === 0) return '對話必須是非空陣列'
  let total = 0
  let userLines = 0
  for (const [i, message] of messages.entries()) {
    if (message === null || typeof message !== 'object') return `第 ${i + 1} 句格式錯誤`
    if (!ROLES.includes(message.role)) return `第 ${i + 1} 句的角色不合法`
    if (message.role !== ROLES[i % 2]) return `第 ${i + 1} 句的角色沒有交替`
    if (typeof message.text !== 'string' || message.text.trim() === '') return `第 ${i + 1} 句是空白`
    const limit = message.role === 'user' ? MAX_MESSAGE_CHARS : MAX_CUSTOMER_CHARS
    if (Array.from(message.text).length > limit) return `第 ${i + 1} 句超過 ${limit} 字`
    total += message.text.length
    if (message.role === 'user') userLines += 1
  }
  if (total > MAX_TOTAL_CHARS) return `對話總字數超過 ${MAX_TOTAL_CHARS}`
  const last = messages[messages.length - 1].role
  if (expect === 'chat') {
    if (last !== 'user') return '最後一句必須是使用者'
    if (userLines < 1 || userLines > rounds) return `使用者句數必須介於 1 與 ${rounds}`
    return null
  }
  if (expect === 'grade') {
    if (last !== 'customer') return '最後一句必須是顧客'
    if (userLines !== rounds) return `評分需要剛好 ${rounds} 句使用者回答`
    return null
  }
  return '未知的檢查類型'
}

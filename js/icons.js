// Simple line icons drawn as SVG, so the pages carry no emoji.
const NS = 'http://www.w3.org/2000/svg'

const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

// 24x24 grid, stroke only
const SCENARIO_PATHS = {
  'a-serving': ['M4 11h16a8 8 0 0 1-16 0Z', 'M9 20.5h6', 'M9 7c0-1.5 1.5-1.5 1.5-3', 'M13.5 7c0-1.5 1.5-1.5 1.5-3'],
  'b-allergen': ['M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z', 'M12 8v5', 'M12 16v.01'],
  'c-spice': ['M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-6 1-9z'],
  'd-complaint': ['M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M12 8.5v3', 'M12 14v.01'],
  'e-wrong-order': ['M4 8h13l-3-3', 'M20 16H7l3 3'],
  'f-quality': [circle(11, 11, 6), 'M16 16l4 4'],
  'g-billing': ['M6 3h12v18l-3-2-3 2-3-2-3 2z', 'M9 8h6', 'M9 12h6'],
  'h-crowd': [circle(9, 8, 3), circle(17, 9, 2.5), 'M3 19c0-3.5 2.7-6 6-6s6 2.5 6 6', 'M15 14c3 0 6 1.5 6 5'],
  'i-phone-reservation': ['M6 3h3l2 5-2 1.5a11 11 0 0 0 5.5 5.5L16 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z'],
  'j-meeting': ['M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4 10h16', 'M8 3v4', 'M16 3v4'],
  'k-handoff': [circle(12, 12, 9), 'M7.5 12h8', 'M12.5 8l4 4-4 4'],
  'l-conflict': ['M12 4v16', 'M7 20h10', 'M4 8h16', 'M4 8l-2 6h4z', 'M20 8l-2 6h4z'],
}
SCENARIO_PATHS['m-ai-complaint'] = SCENARIO_PATHS['d-complaint']
SCENARIO_PATHS['n-ai-conflict'] = SCENARIO_PATHS['l-conflict']
const FALLBACK_PATHS = [circle(12, 12, 8), 'M12 8v8', 'M8 12h8']

// 64x64 face: a circle plus mood-specific features
const FACE_FEATURES = {
  happy: ['M21 38Q32 49 43 38'],
  neutral: ['M24 41h16'],
  worried: ['M17 21l10 3', 'M47 21l-10 3', 'M24 44Q32 38 40 44'],
  angry: ['M17 22l11 5', 'M47 22l-11 5', 'M24 44Q32 39 40 44'],
  confused: ['M36 20l10-2', 'M22 42Q27 38 32 42T42 42'],
}
const FACE_EYES = [[23, 29], [41, 29]]

function node(tag, attrs) {
  const n = document.createElementNS(NS, tag)
  for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value)
  return n
}

function svg(viewBox, className) {
  const root = node('svg', { viewBox, class: className, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })
  return root
}

export function scenarioIcon(id) {
  const root = svg('0 0 24 24', 'icon')
  for (const d of SCENARIO_PATHS[id] ?? FALLBACK_PATHS) root.append(node('path', { d }))
  return root
}

export function moodFace(mood) {
  const root = svg('0 0 64 64', 'face')
  root.setAttribute('stroke-width', '2.4')
  root.append(node('circle', { cx: 32, cy: 32, r: 27 }))
  for (const [cx, cy] of FACE_EYES) root.append(node('circle', { cx, cy, r: 2.4, fill: 'currentColor', stroke: 'none' }))
  for (const d of FACE_FEATURES[mood] ?? FACE_FEATURES.neutral) root.append(node('path', { d }))
  return root
}

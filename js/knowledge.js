// Which section of the 關於季風沙丘 knowledge base each scenario is revisited from.
// The anchors match the ids in about.html.
export const KNOWLEDGE = {
  'a-serving': 'kb-menu',
  'c-spice': 'kb-menu',
  'b-allergen': 'kb-allergen',
  'f-quality': 'kb-allergen',
  'd-complaint': 'kb-crowd',
  'h-crowd': 'kb-crowd',
  'e-wrong-order': 'kb-counter',
  'g-billing': 'kb-counter',
  'i-phone-reservation': 'kb-counter',
  'j-meeting': 'kb-team',
  'k-handoff': 'kb-team',
  'l-conflict': 'kb-team',
  'm-ai-complaint': 'kb-crowd',
  'n-ai-conflict': 'kb-team',
}

export const aboutLink = id => (KNOWLEDGE[id] ? `about.html#${KNOWLEDGE[id]}` : 'about.html')

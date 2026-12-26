import { validateScenario } from '../../js/validate.js'

export const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/

const notFound = () => new Error('not-found')

async function fetchText(fetchFn, url) {
  let res
  try {
    res = await fetchFn(url)
  } catch {
    throw notFound()
  }
  if (!res.ok) throw notFound()
  return (await res.text()).replace(/^﻿/, '')
}

/**
 * Reads an ai-chat scenario and its SOP files from the deployed site.
 * Throws Error('not-found') for any bad id, missing file or invalid scenario; a bad id never reaches fetchFn.
 */
export async function loadScenarioBundle(siteOrigin, id, fetchFn = fetch) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw notFound()
  let scenario
  try {
    scenario = JSON.parse(await fetchText(fetchFn, `${siteOrigin}/content/scenarios/${id}.json`))
  } catch {
    throw notFound()
  }
  const sopIds = Array.isArray(scenario?.sop) ? scenario.sop : []
  if (scenario?.type !== 'ai-chat' || scenario.id !== id) throw notFound()
  if (!sopIds.every(sopId => typeof sopId === 'string' && ID_PATTERN.test(sopId))) throw notFound()
  if (validateScenario(scenario, sopIds).length) throw notFound()

  const sopTexts = {}
  for (const sopId of sopIds) sopTexts[sopId] = await fetchText(fetchFn, `${siteOrigin}/content/sop/${sopId}.md`)
  return { scenario, sopTexts }
}

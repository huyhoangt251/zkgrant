import { bandOf } from './format'
import { metricByKey } from './sources'
import type { Campaign, DisclosureMode } from './types'

export const DISCLOSURE_LABEL: Record<DisclosureMode, string> = {
  'eligibility-only': 'Eligibility only',
  'threshold-bands': 'Threshold bands',
  'selected-metrics': 'Selected metrics',
}

export const DISCLOSURE_HELP: Record<DisclosureMode, string> = {
  'eligibility-only': 'The organizer learns a single pass or fail result. No metric values are shared.',
  'threshold-bands': 'The organizer learns the result plus a coarse band for each listed metric, for example "100 to 249", never the exact value.',
  'selected-metrics': 'The organizer learns the result plus the exact value of each listed metric. Nothing else is shared.',
}

export function describeDisclosure(c: Pick<Campaign, 'disclosure' | 'disclosedMetrics'>): string {
  if (c.disclosure === 'eligibility-only' || c.disclosedMetrics.length === 0) return DISCLOSURE_HELP['eligibility-only']
  const names = c.disclosedMetrics.map((k) => metricByKey(k)?.label ?? k).join(', ')
  return c.disclosure === 'threshold-bands' ? `Coarse bands for: ${names}.` : `Exact values for: ${names}.`
}

/** What the organizer is allowed to see for a given set of facts. Used for previews and demo records. */
export function discloseFor(c: Pick<Campaign, 'disclosure' | 'disclosedMetrics'>, facts: Record<string, number | boolean | undefined>) {
  const out: Record<string, number | boolean | string> = {}
  if (c.disclosure === 'eligibility-only') return out
  for (const k of c.disclosedMetrics) {
    const v = facts[k]
    if (v === undefined) continue
    out[k] = c.disclosure === 'threshold-bands' && typeof v === 'number' ? bandOf(v) : v
  }
  return out
}

import { openSourcePolicy, policyHash, validatePolicy } from './policy'
import type { Campaign, Category, DisclosureMode, Policy, VerificationType } from './types'
import { parseUsdc } from '@/onchain-money'

export interface Form {
  id: string
  title: string
  organizer: string
  summary: string
  description: string
  category: Category
  sources: string[]
  policy: Policy
  disclosure: DisclosureMode
  disclosedMetrics: string[]
  selection: Campaign['selection']
  verification: VerificationType
  reward: string
  maxRecipients: string
  deadline: string
  verifier: string
}

export const tomorrowPlus = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

export function blankForm(organizer: string, verifier: string): Form {
  return {
    id: `draft-${Date.now().toString(36)}`,
    title: '',
    organizer,
    summary: '',
    description: '',
    category: 'Open Source',
    sources: ['github'],
    policy: openSourcePolicy(),
    disclosure: 'eligibility-only',
    disclosedMetrics: [],
    selection: 'First-come, first-served',
    verification: 'zkTLS + DVC',
    reward: '25',
    maxRecipients: '40',
    deadline: tomorrowPlus(45),
    verifier,
  }
}

export function mvpTemplate(organizer: string, verifier: string): Form {
  return {
    ...blankForm(organizer, verifier),
    title: 'Open Source Builder Grant',
    summary: 'Fund active open source builders with a verified GitHub history, without exposing their account data.',
    description:
      'Rewards developers who maintain a real, established GitHub presence. Applicants prove an authenticated GitHub account, an account age of at least 365 days and a supported activity threshold. Each person can claim once.',
    disclosure: 'threshold-bands',
    disclosedMetrics: ['github.account_age_days', 'github.contributions_12m'],
  }
}

export const deadlineSeconds = (date: string) => Math.floor(new Date(`${date}T23:59:59Z`).getTime() / 1000)

const REWARD_RE = /^\d+(\.\d{1,6})?$/

export function rewardNumber(s: string): number {
  return REWARD_RE.test(s) ? Number(s) : NaN
}

export function stepErrors(step: number, f: Form): string[] {
  const e: string[] = []
  if (step === 0) {
    if (f.title.trim().length < 4) e.push('Give the grant a title of at least 4 characters.')
    if (!f.organizer.trim()) e.push('Add the organizer name.')
    if (f.summary.trim().length < 10) e.push('Add a one-line summary of at least 10 characters.')
  }
  if (step === 1 && f.sources.length === 0) e.push('Select at least one data source.')
  if (step === 2) e.push(...validatePolicy(f.policy))
  if (step === 3 && f.disclosure !== 'eligibility-only' && f.disclosedMetrics.length === 0) e.push('Choose at least one metric to disclose, or switch to Eligibility only.')
  if (step === 4) {
    const r = rewardNumber(f.reward)
    if (!(r > 0)) e.push('Reward must be a positive USDC amount with up to 6 decimals.')
    const m = Number(f.maxRecipients)
    if (!Number.isInteger(m) || m < 1 || m > 100_000) e.push('Recipient limit must be a whole number between 1 and 100,000.')
    if (!f.deadline || deadlineSeconds(f.deadline) * 1000 <= Date.now()) e.push('Pick a deadline in the future.')
  }
  return e
}

export function formToCampaign(f: Form, status: Campaign['status'], mode: Campaign['mode']): Campaign {
  const reward = rewardNumber(f.reward)
  return {
    id: f.id,
    mode,
    title: f.title.trim(),
    organizer: f.organizer.trim(),
    category: f.category,
    summary: f.summary.trim(),
    description: f.description.trim(),
    sources: f.sources,
    policy: f.policy,
    disclosure: f.disclosure,
    disclosedMetrics: f.disclosure === 'eligibility-only' ? [] : f.disclosedMetrics,
    reward: reward,
    maxRecipients: Number(f.maxRecipients),
    funded: 0,
    paid: 0,
    claimedCount: 0,
    deadline: deadlineSeconds(f.deadline) * 1000,
    status,
    selection: f.selection,
    verification: f.verification,
    createdAt: Date.now(),
    policyHash: policyHash(f.policy),
    verifier: f.verifier || undefined,
  }
}

export function campaignToForm(c: Campaign): Form {
  return {
    id: c.id,
    title: c.title,
    organizer: c.organizer,
    summary: c.summary,
    description: c.description,
    category: c.category,
    sources: c.sources,
    policy: c.policy,
    disclosure: c.disclosure,
    disclosedMetrics: c.disclosedMetrics,
    selection: c.selection,
    verification: c.verification,
    reward: String(c.reward),
    maxRecipients: String(c.maxRecipients),
    deadline: new Date(c.deadline).toISOString().slice(0, 10),
    verifier: c.verifier ?? '',
  }
}

export function rawBudget(f: Form): { reward: bigint; budget: bigint } {
  const reward = parseUsdc(f.reward)
  return { reward, budget: reward * BigInt(Number(f.maxRecipients)) }
}

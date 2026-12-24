import { cond, group, openSourcePolicy, policyHash } from './policy'
import { demoHex } from './format'
import type { Application, Campaign, ProofRecord } from './types'

export const DEMO_ORGANIZER = 'You (Demo organizer)'
const DAY = 86_400_000

export interface DemoProfile {
  id: string
  label: string
  blurb: string
  facts: Record<string, number | boolean>
}

/** Synthetic applicant profiles. None of these are real accounts. */
export const DEMO_PROFILES: DemoProfile[] = [
  {
    id: 'established',
    label: 'demo-maintainer (synthetic)',
    blurb: 'Established account with steady public activity',
    facts: {
      'github.authenticated': true,
      'github.account_age_days': 1480,
      'github.contributions_12m': 212,
      'github.public_repos': 18,
      'github.merged_prs': 41,
      'learning.courses_completed': 6,
      'hackathon.projects_submitted': 3,
    },
  },
  {
    id: 'new',
    label: 'demo-newcomer (synthetic)',
    blurb: 'Recent account with limited activity',
    facts: {
      'github.authenticated': true,
      'github.account_age_days': 120,
      'github.contributions_12m': 14,
      'github.public_repos': 2,
      'github.merged_prs': 1,
      'learning.courses_completed': 1,
      'hackathon.projects_submitted': 0,
    },
  },
]

export function seedCampaigns(now = Date.now()): Campaign[] {
  const oss = openSourcePolicy()
  const base = { mode: 'demo' as const, createdAt: now - 12 * DAY, funded: 0, paid: 0, claimedCount: 0 }
  const list: Campaign[] = [
    {
      ...base,
      id: 'oss-builder',
      title: 'Open Source Builder Grant',
      organizer: DEMO_ORGANIZER,
      category: 'Open Source',
      summary: 'Fund active open source builders with a verified GitHub history, without exposing their account data.',
      description:
        'The Open Source Builder Grant rewards developers who maintain a real, established GitHub presence. Applicants prove an authenticated GitHub account, an account age of at least 365 days and a supported activity threshold using authenticated data. Only the eligibility result and the disclosure bands set by the organizer are shared. Each person can claim once per campaign.',
      sources: ['github'],
      policy: oss,
      disclosure: 'threshold-bands',
      disclosedMetrics: ['github.account_age_days', 'github.contributions_12m'],
      reward: 25,
      maxRecipients: 40,
      funded: 1000,
      paid: 150,
      claimedCount: 6,
      deadline: now + 45 * DAY,
      status: 'Active',
      selection: 'First-come, first-served',
      verification: 'zkTLS + DVC',
      policyHash: policyHash(oss),
      tags: ['GitHub', 'MVP campaign'],
    },
    {
      ...base,
      id: 'learner-pool',
      title: 'Learner Scholarship Pool',
      organizer: 'Demo Org: Lumen Academy',
      category: 'Education',
      summary: 'Small scholarships for learners with verified course completions.',
      description:
        'Rewards learners who have completed multiple verified courses. The learning platform source is a synthetic demo source, so this campaign can only be walked through in Demo Mode.',
      sources: ['learning'],
      policy: { version: 1, root: group('AND', [cond('learning.courses_completed', 'gte', 3)]) },
      disclosure: 'eligibility-only',
      disclosedMetrics: [],
      reward: 10,
      maxRecipients: 50,
      funded: 500,
      paid: 30,
      claimedCount: 3,
      deadline: now + 30 * DAY,
      status: 'Active',
      selection: 'First-come, first-served',
      verification: 'zkTLS + DVC',
      tags: ['Demo-only source'],
    },
    {
      ...base,
      id: 'research-micro',
      title: 'Open Research Micro-Grant',
      organizer: DEMO_ORGANIZER,
      category: 'Research',
      summary: 'Micro-grants for early researchers with a verified publication record.',
      description:
        'Targets early-career researchers. The publication data source is not yet available, so this campaign is shown as a preview of the research category.',
      sources: ['orcid'],
      policy: { version: 1, root: group('AND', [cond('orcid.publications', 'gte', 1)]) },
      disclosure: 'selected-metrics',
      disclosedMetrics: ['orcid.publications'],
      reward: 40,
      maxRecipients: 20,
      funded: 0,
      deadline: now + 60 * DAY,
      status: 'Awaiting funding',
      selection: 'Organizer review',
      verification: 'zkTLS + DVC',
      tags: ['Source coming soon'],
    },
    {
      ...base,
      id: 'community-steward',
      title: 'Community Steward Rewards',
      organizer: DEMO_ORGANIZER,
      category: 'Community',
      summary: 'Recognize long-standing community members with verified membership tenure.',
      description:
        'Rewards members who have stayed active in a community for six months or more. Applications are reviewed by the organizer after eligibility is proven.',
      sources: ['discord'],
      policy: { version: 1, root: group('AND', [cond('discord.member_days', 'gte', 180)]) },
      disclosure: 'threshold-bands',
      disclosedMetrics: ['discord.member_days'],
      reward: 15,
      maxRecipients: 30,
      funded: 450,
      paid: 0,
      claimedCount: 0,
      deadline: now + 20 * DAY,
      status: 'Under review',
      selection: 'Organizer review',
      verification: 'zkTLS only',
      tags: ['Source coming soon'],
    },
    {
      ...base,
      id: 'hack-finalist',
      title: 'Finalist Builder Boost',
      organizer: 'Demo Org: Orbit Labs',
      category: 'Hackathon',
      summary: 'Top-up rewards for hackathon builders with verified project submissions.',
      description: 'A completed demo campaign used to show how closed campaigns appear in the marketplace and transparency views.',
      sources: ['hackathon'],
      policy: { version: 1, root: group('AND', [cond('hackathon.projects_submitted', 'gte', 1)]) },
      disclosure: 'eligibility-only',
      disclosedMetrics: [],
      reward: 20,
      maxRecipients: 10,
      funded: 200,
      paid: 200,
      claimedCount: 10,
      deadline: now - 6 * DAY,
      status: 'Completed',
      selection: 'First-come, first-served',
      verification: 'zkTLS + DVC',
      tags: ['Demo-only source'],
    },
    {
      ...base,
      id: 'ecosystem-early',
      title: 'Early Contributor Incentive',
      organizer: 'Demo Org: Orbit Labs',
      category: 'Ecosystem incentives',
      summary: 'Incentivize early ecosystem contributors with a verified merged-PR history.',
      description: 'Paused while the organizer tunes the policy. Shows how a paused campaign blocks new applications.',
      sources: ['github'],
      policy: {
        version: 2,
        root: group('AND', [cond('github.authenticated', 'eq', true), group('OR', [cond('github.merged_prs', 'gte', 10), cond('github.public_repos', 'gte', 15)])]),
      },
      disclosure: 'selected-metrics',
      disclosedMetrics: ['github.merged_prs'],
      reward: 30,
      maxRecipients: 25,
      funded: 750,
      paid: 60,
      claimedCount: 2,
      deadline: now + 35 * DAY,
      status: 'Paused',
      selection: 'First-come, first-served',
      verification: 'zkTLS + DVC',
      tags: ['GitHub'],
    },
  ]
  return list.map((c) => ({ ...c, policyHash: c.policyHash ?? policyHash(c.policy) }))
}

export function seedApplications(now = Date.now()): Application[] {
  const mk = (n: number, status: Application['status'], eligible: boolean | null, age: number, contrib: number, extra: Partial<Application> = {}): Application => ({
    id: `demo-app-${n}`,
    campaignId: 'oss-builder',
    applicant: `demo-applicant-${n}`,
    applicantLabel: `demo-applicant-${n} (synthetic)`,
    status,
    trust: eligible === null ? 'authenticated' : 'dvc-proven',
    eligible,
    policyVersion: 1,
    disclosed: eligible === null ? {} : { 'github.account_age_days': age, 'github.contributions_12m': contrib },
    proofId: eligible === null ? undefined : `demo-dvc-${demoHex(`app${n}`, 10)}`,
    attestationId: `demo-att-${demoHex(`att${n}`, 10)}`,
    submittedAt: now - n * 3_600_000 * 7,
    synthetic: true,
    ...extra,
  })
  return [
    mk(1, 'Eligible', true, 730, 140),
    mk(2, 'Eligible', true, 1500, 310),
    mk(3, 'Eligible', true, 420, 88),
    mk(4, 'Approved', true, 900, 205, { decidedAt: now - 3_600_000 * 5, decisionReason: 'Meets policy v1.' }),
    mk(5, 'Rejected', true, 500, 120, { decidedAt: now - 3_600_000 * 9, decisionReason: 'Duplicate subject detected by reviewer.' }),
    mk(6, 'Ineligible', false, 120, 14),
    mk(7, 'Proof pending', null, 0, 0),
  ]
}

export function seedProofs(apps: Application[]): ProofRecord[] {
  return apps
    .filter((a) => a.proofId)
    .map((a) => ({
      id: a.proofId as string,
      campaignId: a.campaignId,
      applicationId: a.id,
      program: 'demo-program: eligibility-gte-v1 (synthetic)',
      policyVersion: a.policyVersion,
      attestation: { id: a.attestationId ?? '', status: 'Verified' as const, verifiedAt: a.submittedAt + 60_000 },
      dvc: {
        status: 'Verified' as const,
        verifiedAt: a.submittedAt + 120_000,
        publicOutput: a.eligible ? 'eligible=true' : 'eligible=false',
      },
      createdAt: a.submittedAt,
      synthetic: true,
    }))
}

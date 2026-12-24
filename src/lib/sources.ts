import type { DataSource, MetricDef } from './types'

export const SOURCES: DataSource[] = [
  {
    id: 'github',
    name: 'GitHub',
    support: 'supported',
    description: 'Authenticated GitHub account facts: account age, public activity, repositories.',
  },
  {
    id: 'discord',
    name: 'Discord',
    support: 'coming-soon',
    description: 'Server membership and role tenure. Template not yet available.',
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    support: 'coming-soon',
    description: 'Account age and follower thresholds. Template not yet available.',
  },
  {
    id: 'orcid',
    name: 'ORCID / Scholar',
    support: 'coming-soon',
    description: 'Publication counts for research grants. Template not yet available.',
  },
  {
    id: 'learning',
    name: 'Learning platform',
    support: 'demo-only',
    description: 'Course completion records for education grants. Demo-only synthetic source.',
  },
  {
    id: 'hackathon',
    name: 'Hackathon platform',
    support: 'demo-only',
    description: 'Project submissions and finalist status. Demo-only synthetic source.',
  },
]

export const METRICS: MetricDef[] = [
  { key: 'github.authenticated', sourceId: 'github', label: 'GitHub account authenticated', kind: 'boolean', hint: 'Session proves control of the account' },
  { key: 'github.account_age_days', sourceId: 'github', label: 'Account age', kind: 'number', unit: 'days', hint: 'Days since account creation' },
  { key: 'github.contributions_12m', sourceId: 'github', label: 'Public contributions, last 12 months', kind: 'number', unit: 'contributions', hint: 'Commits, PRs, issues and reviews' },
  { key: 'github.public_repos', sourceId: 'github', label: 'Public repositories', kind: 'number', unit: 'repos', hint: 'Count of public repos owned' },
  { key: 'github.merged_prs', sourceId: 'github', label: 'Merged pull requests', kind: 'number', unit: 'PRs', hint: 'Merged PRs authored' },
  { key: 'discord.member_days', sourceId: 'discord', label: 'Server membership', kind: 'number', unit: 'days', hint: 'Days in the target server' },
  { key: 'x.account_age_days', sourceId: 'x', label: 'Account age', kind: 'number', unit: 'days', hint: 'Days since account creation' },
  { key: 'orcid.publications', sourceId: 'orcid', label: 'Publications', kind: 'number', unit: 'papers', hint: 'Indexed publications' },
  { key: 'learning.courses_completed', sourceId: 'learning', label: 'Courses completed', kind: 'number', unit: 'courses', hint: 'Verified completions' },
  { key: 'hackathon.projects_submitted', sourceId: 'hackathon', label: 'Projects submitted', kind: 'number', unit: 'projects', hint: 'Submitted hackathon projects' },
]

export const metricByKey = (key: string) => METRICS.find((m) => m.key === key)
export const sourceById = (id: string) => SOURCES.find((s) => s.id === id)
export const metricsForSources = (ids: string[]) => METRICS.filter((m) => ids.includes(m.sourceId))

export const SUPPORT_LABEL: Record<DataSource['support'], string> = {
  supported: 'Supported',
  'coming-soon': 'Coming soon',
  'demo-only': 'Demo only',
}

/** Metrics the Live verifier can actually check today: the attested GitHub username plus public GitHub API facts. */
export const LIVE_METRICS = new Set(['github.authenticated', 'github.account_age_days', 'github.public_repos'])
export const isLiveMetric = (key: string) => LIVE_METRICS.has(key)

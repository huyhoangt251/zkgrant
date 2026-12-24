export type Mode = 'demo' | 'live'

export type Category =
  | 'Open Source'
  | 'Education'
  | 'Research'
  | 'Community'
  | 'Hackathon'
  | 'Ecosystem incentives'

export const CATEGORIES: Category[] = [
  'Open Source',
  'Education',
  'Research',
  'Community',
  'Hackathon',
  'Ecosystem incentives',
]

export type CampaignStatus =
  | 'Draft'
  | 'Awaiting funding'
  | 'Active'
  | 'Paused'
  | 'Under review'
  | 'Completed'
  | 'Expired'
  | 'Cancelled'

export const CAMPAIGN_STATUSES: CampaignStatus[] = [
  'Draft',
  'Awaiting funding',
  'Active',
  'Paused',
  'Under review',
  'Completed',
  'Expired',
  'Cancelled',
]

export type SourceSupport = 'supported' | 'coming-soon' | 'demo-only'

export interface DataSource {
  id: string
  name: string
  support: SourceSupport
  description: string
}

export interface MetricDef {
  key: string
  sourceId: string
  label: string
  kind: 'number' | 'boolean'
  unit?: string
  hint: string
}

export type Op = 'gte' | 'lte' | 'eq'
export type Logic = 'AND' | 'OR'

export interface Condition {
  type: 'condition'
  id: string
  metric: string
  op: Op
  value: number | boolean
}

export interface Group {
  type: 'group'
  id: string
  logic: Logic
  items: PolicyNode[]
}

export type PolicyNode = Condition | Group

export interface Policy {
  version: number
  root: Group
}

export type DisclosureMode = 'eligibility-only' | 'threshold-bands' | 'selected-metrics'

export type VerificationType = 'zkTLS + DVC' | 'zkTLS only' | 'Self-reported (demo)'

export interface Campaign {
  id: string
  /** onchain id when the campaign lives in the escrow contract */
  chainId?: number
  mode: Mode
  title: string
  organizer: string
  organizerAddress?: string
  category: Category
  summary: string
  description: string
  sources: string[]
  policy: Policy
  disclosure: DisclosureMode
  disclosedMetrics: string[]
  /** reward per recipient, whole USDC */
  reward: number
  maxRecipients: number
  /** USDC funded into escrow (whole USDC) */
  funded: number
  /** USDC paid out (whole USDC) */
  paid: number
  claimedCount: number
  deadline: number
  status: CampaignStatus
  selection: 'First-come, first-served' | 'Organizer review'
  verification: VerificationType
  createdAt: number
  policyHash?: string
  verifier?: string
  escrowAddress?: string
  txHash?: string
  tags?: string[]
}

export type ApplicationStatus =
  | 'Proof pending'
  | 'Submitted'
  | 'Eligible'
  | 'Ineligible'
  | 'Approved'
  | 'Rejected'
  | 'Claimable'
  | 'Claimed'

export type TrustLevel = 'self-reported' | 'authenticated' | 'attested' | 'dvc-proven'

export interface Application {
  id: string
  campaignId: string
  applicant: string
  applicantLabel: string
  status: ApplicationStatus
  trust: TrustLevel
  eligible: boolean | null
  policyVersion: number
  disclosed: Record<string, number | boolean | string>
  proofId?: string
  attestationId?: string
  submittedAt: number
  decidedAt?: number
  decisionReason?: string
  claimTx?: string
  /** true for synthetic demo records */
  synthetic: boolean
}

export type ProofStatus = 'Pending' | 'Verified' | 'Failed'

export interface ProofRecord {
  id: string
  campaignId: string
  applicationId: string
  program: string
  policyVersion: number
  attestation: { id: string; status: ProofStatus; verifiedAt?: number }
  dvc: { status: ProofStatus; verifiedAt?: number; publicOutput: string }
  createdAt: number
  settlementTx?: string
  synthetic: boolean
}

export interface ConnectedSource {
  sourceId: string
  handle: string
  connectedAt: number
  synthetic: boolean
}

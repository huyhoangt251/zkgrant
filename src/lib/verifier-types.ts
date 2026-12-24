import type { Policy } from './types'

/** Minimal shape of a Primus attestation as documented by Primus ("Attestation Structure"). */
export interface AttestationData {
  recipient: string
  request: { url: string; header: string; method: string; body: string }
  reponseResolve: { keyName: string; parseType: string; parsePath: string }[]
  data: string
  attConditions: string
  timestamp: number
  additionParams: string
  attestors: { attestorAddr: string; url: string }[]
  signatures: string[]
}

export interface VerifyRequest {
  attestation: AttestationData
  /** wallet that requested the attestation */
  recipient: string
  campaign: { chainId: number; policy: Policy }
}

export interface Check {
  id: string
  label: string
  passed: boolean
  detail: string
}

export interface HealthResponse {
  service: 'zkgrant-verifier'
  ok: boolean
  /** names of server environment variables that are not set */
  missing: string[]
  /** DVC proof generation is not integrated */
  dvc: false
}

export interface VerifySuccess {
  ok: true
  checks: Check[]
  attestation: { attestedUsername: string; sourceHost: string; attestedAt: number }
  github: { source: string; login: string; accountAgeDays: number; publicRepos: number; fetchedAt: number }
  policy: { hash: string; version: number; matchesOnchain: boolean }
  campaignStatus: string
  evaluation: {
    method: 'deterministic-local'
    eligible: boolean | null
    unresolvedMetrics: string[]
    conditions: { metric: string; description: string; passed: boolean | null }[]
  }
  levels: {
    verifiedAttestation: true
    locallyEvaluatedEligibility: boolean | null
    dvcProven: false
  }
  notice: string
}

export interface VerifyFailure {
  ok: false
  stage: string
  reason: string
  checks: Check[]
}

export type VerifyResponse = VerifySuccess | VerifyFailure

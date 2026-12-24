import { PRIMUS_APP_ID, PRIMUS_TEMPLATE_ID } from './chain'
import type { AttestationData, HealthResponse, VerifyRequest, VerifyResponse } from './verifier-types'

/**
 * Thin wrapper around the official @primuslabs/zktls-js-sdk (browser). Uses only the documented methods:
 * PrimusZKTLS#init(appId), #generateRequestParams(templateId, userAddress), AttRequest#toJsonString(),
 * #startAttestation(signedRequest). Signing happens on the server because it needs the app secret.
 */

export type AttestPhase = 'initializing' | 'signing' | 'waiting'

export type FailureKind = 'extension-missing' | 'cancelled' | 'timeout' | 'config' | 'in-progress' | 'failed'

export interface PrimusFailure {
  kind: FailureKind
  code?: string
  message: string
}

type Sdk = import('@primuslabs/zktls-js-sdk').PrimusZKTLS
let sdk: Sdk | null = null

export const primusExtensionPresent = () => typeof window !== 'undefined' && Boolean((window as unknown as { primus?: unknown }).primus)

export class AttestError extends Error {
  failure: PrimusFailure
  constructor(failure: PrimusFailure) {
    super(failure.message)
    this.failure = failure
  }
}

export function toFailure(e: unknown): PrimusFailure {
  if (e instanceof AttestError) return e.failure
  const o = (typeof e === 'object' && e !== null ? e : {}) as { code?: unknown; message?: unknown }
  const code = typeof o.code === 'string' ? o.code : undefined
  const message = typeof o.message === 'string' && o.message ? o.message : e instanceof Error ? e.message : 'Attestation failed.'
  const base = code ? code.split(':')[0] : ''
  if (base === '00006') return { kind: 'extension-missing', code, message }
  if (base === '00004') return { kind: 'cancelled', code, message: message || 'Verification was cancelled.' }
  if (base === '00002' || base === '01000' || base === '00014') return { kind: 'timeout', code, message }
  if (base === '00003') return { kind: 'in-progress', code, message }
  if (['00012', '00005', '-1002001', '-1002002', '-1002003', '-1002004', '-1002005'].includes(base)) return { kind: 'config', code, message }
  return { kind: 'failed', code, message: message || 'Attestation failed.' }
}

export function primusConfigMissing(): string[] {
  const m: string[] = []
  if (!PRIMUS_APP_ID) m.push('VITE_PRIMUS_APP_ID')
  if (!PRIMUS_TEMPLATE_ID) m.push('VITE_PRIMUS_TEMPLATE_ID')
  return m
}

async function getSdk(): Promise<Sdk> {
  if (sdk) return sdk
  const { PrimusZKTLS } = await import('@primuslabs/zktls-js-sdk')
  const instance = new PrimusZKTLS()
  // Rejects with { code: '00006' } when the Primus Extension is not installed.
  await instance.init(PRIMUS_APP_ID)
  sdk = instance
  return instance
}

async function postJson<T>(url: string, body: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const type = res.headers.get('content-type') ?? ''
  if (!type.includes('application/json')) throw new Error('The verifier service is not reachable (/api/zkgrant returned a non-JSON response).')
  return { status: res.status, data: (await res.json()) as T }
}

/** Runs the real attestation: init, build the request for the configured template, have the server sign it, then ask the extension. */
export async function requestAttestation(userAddress: string, onPhase: (p: AttestPhase) => void): Promise<AttestationData> {
  const missing = primusConfigMissing()
  if (missing.length) throw new AttestError({ kind: 'config', message: `Missing ${missing.join(' and ')}.` })
  onPhase('initializing')
  let primus: Sdk
  try {
    primus = await getSdk()
  } catch (e) {
    sdk = null
    throw new AttestError(toFailure(e))
  }
  onPhase('signing')
  const request = primus.generateRequestParams(PRIMUS_TEMPLATE_ID, userAddress)
  const signed = await postJson<{ ok: boolean; signedRequest?: string; reason?: string }>('/api/zkgrant/sign', { attRequest: request.toJsonString() })
  if (!signed.data.ok || !signed.data.signedRequest) {
    throw new AttestError({ kind: 'config', message: signed.data.reason ?? 'The verifier could not sign the attestation request.' })
  }
  onPhase('waiting')
  try {
    return await primus.startAttestation(signed.data.signedRequest)
  } catch (e) {
    throw new AttestError(toFailure(e))
  }
}

export async function verifyOnServer(req: VerifyRequest): Promise<VerifyResponse> {
  const { data } = await postJson<VerifyResponse>('/api/zkgrant/verify', req)
  return data
}

export async function fetchHealth(): Promise<HealthResponse | null> {
  try {
    const res = await fetch('/api/zkgrant/health', { headers: { accept: 'application/json' } })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return null
    const body = (await res.json()) as HealthResponse
    return body.service === 'zkgrant-verifier' ? body : null
  } catch {
    return null
  }
}

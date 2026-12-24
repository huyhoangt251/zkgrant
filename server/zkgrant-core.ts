/**
 * ZKGrant verifier core. Runs as a Netlify Function in production and under Bun in the sandbox.
 *
 * Routes (the last path segment selects the action):
 *   GET  .../health  configuration status. Never returns secrets.
 *   POST .../sign    signs a Primus attestation request with the app secret (secret stays server-side).
 *   POST .../verify  verifies a Primus attestation, reads public GitHub facts for the attested username,
 *                    and evaluates the campaign policy deterministically.
 *
 * This is a trusted-verifier service. It does NOT produce DVC proofs.
 */
import { PrimusZKTLS } from '@primuslabs/zktls-js-sdk'
import { createPublicClient, http, isAddress, type Address } from 'viem'
import { arcTestnet } from 'viem/chains'
import { escrowAbi } from '../src/lib/escrow-abi'
import { conditionsOf, describeCondition, evalCondition, evalPolicy, policyHash, validatePolicy, type Facts } from '../src/lib/policy'
import { isLiveMetric } from '../src/lib/sources'
import { getChain } from '../src/onchain-facts'
import type { Policy } from '../src/lib/types'
import type { AttestationData, Check, HealthResponse, VerifyFailure, VerifyRequest, VerifySuccess } from '../src/lib/verifier-types'

const env = (name: string): string => (typeof process !== 'undefined' ? (process.env[name] ?? '') : '')

function config() {
  return {
    appId: env('PRIMUS_APP_ID') || env('VITE_PRIMUS_APP_ID'),
    appSecret: env('PRIMUS_APP_SECRET') || env('PRIMUS_BACKEND_APP_SECRET'),
    templateId: env('PRIMUS_TEMPLATE_ID') || env('VITE_PRIMUS_TEMPLATE_ID'),
    escrow: env('ZKGRANT_ESCROW_ADDRESS') || env('VITE_ZKGRANT_ESCROW_ADDRESS'),
    usernameKey: env('PRIMUS_GITHUB_USERNAME_KEY') || 'currentUserLogin',
    allowedHosts: (env('PRIMUS_ALLOWED_HOSTS') || 'api.github.com,github.com')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
    maxAgeSeconds: Number(env('PRIMUS_MAX_ATTESTATION_AGE_SECONDS')) || 600,
    githubToken: env('GITHUB_TOKEN'),
    rpcUrl: env('ARC_TESTNET_RPC_URL') || getChain(arcTestnet.id)?.rpcUrls[0] || '',
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

function missingConfig(c: ReturnType<typeof config>): string[] {
  const m: string[] = []
  if (!c.appId) m.push('PRIMUS_APP_ID (or VITE_PRIMUS_APP_ID)')
  if (!c.appSecret) m.push('PRIMUS_APP_SECRET (or PRIMUS_BACKEND_APP_SECRET)')
  if (!c.templateId) m.push('PRIMUS_TEMPLATE_ID (or VITE_PRIMUS_TEMPLATE_ID)')
  if (!c.escrow) m.push('ZKGRANT_ESCROW_ADDRESS (or VITE_ZKGRANT_ESCROW_ADDRESS)')
  return m
}

async function readBody(req: Request): Promise<unknown> {
  const text = await req.text()
  if (text.length > 200_000) throw new Error('Request body too large.')
  return JSON.parse(text) as unknown
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

async function newPrimus(c: ReturnType<typeof config>) {
  const p = new PrimusZKTLS()
  await p.init(c.appId, c.appSecret)
  return p
}

// ---- sign ---------------------------------------------------------------------------------------------

async function sign(req: Request): Promise<Response> {
  const c = config()
  const missing = missingConfig(c)
  if (missing.length) return json({ ok: false, reason: `Verifier is not configured. Missing: ${missing.join(', ')}.` }, 503)
  let parsed: Record<string, unknown>
  let raw: string
  try {
    const body = await readBody(req)
    if (!isObj(body) || typeof body.attRequest !== 'string') throw new Error('attRequest must be the string from AttRequest.toJsonString().')
    raw = body.attRequest
    const p = JSON.parse(raw) as unknown
    if (!isObj(p)) throw new Error('attRequest is not a JSON object.')
    parsed = p
  } catch (e) {
    return json({ ok: false, reason: (e as Error).message }, 400)
  }
  if (parsed.appId !== c.appId) return json({ ok: false, reason: 'appId does not match this verifier.' }, 400)
  if (parsed.attTemplateID !== c.templateId) return json({ ok: false, reason: 'attTemplateID does not match the configured template.' }, 400)
  if (typeof parsed.userAddress !== 'string' || !isAddress(parsed.userAddress)) return json({ ok: false, reason: 'userAddress must be a valid EVM address.' }, 400)
  const ts = Number(parsed.timestamp)
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60_000) return json({ ok: false, reason: 'Request timestamp is missing or stale.' }, 400)
  try {
    const primus = await newPrimus(c)
    const signedRequest = await primus.sign(raw)
    return json({ ok: true, signedRequest })
  } catch {
    return json({ ok: false, reason: 'Signing failed. Check that the configured app secret is valid.' }, 500)
  }
}

// ---- verify -------------------------------------------------------------------------------------------

const GH_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/

function attestationShapeOk(a: unknown): a is AttestationData {
  return (
    isObj(a) &&
    typeof a.recipient === 'string' &&
    isObj(a.request) &&
    typeof a.request.url === 'string' &&
    typeof a.data === 'string' &&
    typeof a.timestamp === 'number' &&
    Array.isArray(a.signatures) &&
    a.signatures.length > 0 &&
    typeof a.signatures[0] === 'string' &&
    Array.isArray(a.reponseResolve)
  )
}

function fail(stage: string, reason: string, checks: Check[]): Response {
  const body: VerifyFailure = { ok: false, stage, reason, checks }
  return json(body, stage === 'upstream' ? 502 : 422)
}

async function verify(req: Request): Promise<Response> {
  const c = config()
  const missing = missingConfig(c)
  if (missing.length) return json({ ok: false, stage: 'config', reason: `Verifier is not configured. Missing: ${missing.join(', ')}.`, checks: [] }, 503)

  let body: VerifyRequest
  try {
    const b = await readBody(req)
    if (!isObj(b) || !attestationShapeOk(b.attestation) || typeof b.recipient !== 'string' || !isAddress(b.recipient) || !isObj(b.campaign)) throw new Error('Malformed request.')
    const camp = b.campaign
    if (typeof camp.chainId !== 'number' || !Number.isInteger(camp.chainId) || camp.chainId < 1 || !isObj(camp.policy)) throw new Error('Malformed campaign.')
    body = b as unknown as VerifyRequest
  } catch (e) {
    return json({ ok: false, stage: 'request', reason: (e as Error).message, checks: [] }, 400)
  }
  const att = body.attestation
  const checks: Check[] = []

  // 1. Attestor signature (SDK verifyAttestation checks the signature only, not freshness or meaning).
  let sigOk = false
  try {
    const primus = await newPrimus(c)
    sigOk = primus.verifyAttestation(att) === true
  } catch {
    sigOk = false
  }
  checks.push({ id: 'signature', label: 'Primus attestor signature', passed: sigOk, detail: sigOk ? 'Signature recovers to the Primus attestor address.' : 'Signature did not verify.' })
  if (!sigOk) return fail('signature', 'The attestation signature is not valid.', checks)

  // 2. Recipient binding.
  const recipOk = att.recipient.toLowerCase() === body.recipient.toLowerCase()
  checks.push({ id: 'recipient', label: 'Recipient matches your wallet', passed: recipOk, detail: recipOk ? 'Attestation recipient equals the requesting wallet.' : 'Attestation was issued to a different address.' })
  if (!recipOk) return fail('recipient', 'The attestation was issued to a different wallet.', checks)

  // 3. Freshness (timestamp may be seconds or milliseconds).
  const tsMs = att.timestamp < 1e12 ? att.timestamp * 1000 : att.timestamp
  const ageSec = (Date.now() - tsMs) / 1000
  const fresh = ageSec <= c.maxAgeSeconds && ageSec >= -60
  checks.push({ id: 'fresh', label: 'Attestation is recent', passed: fresh, detail: fresh ? `Created ${Math.max(0, Math.round(ageSec))}s ago.` : `Created ${Math.round(ageSec)}s ago. Maximum allowed is ${c.maxAgeSeconds}s.` })
  if (!fresh) return fail('fresh', 'The attestation is too old. Generate a new one.', checks)

  // 4. Attested source host.
  let host = ''
  try {
    host = new URL(att.request.url).hostname.toLowerCase()
  } catch {
    host = ''
  }
  const hostOk = c.allowedHosts.includes(host)
  checks.push({ id: 'host', label: 'Attested source is GitHub', passed: hostOk, detail: hostOk ? `Request host ${host}.` : `Request host "${host}" is not in the allowed list.` })
  if (!hostOk) return fail('host', 'The attestation is not for an allowed GitHub source.', checks)

  // 5. Attested username.
  let attested: Record<string, unknown> = {}
  try {
    const d = JSON.parse(att.data) as unknown
    if (isObj(d)) attested = d
  } catch {
    attested = {}
  }
  const rawName = attested[c.usernameKey]
  const username = typeof rawName === 'string' ? rawName.trim() : ''
  const nameOk = GH_LOGIN.test(username)
  checks.push({
    id: 'username',
    label: 'Attested GitHub username present',
    passed: nameOk,
    detail: nameOk ? `Read attested field "${c.usernameKey}".` : `No valid username in attested field "${c.usernameKey}". Attested fields: ${Object.keys(attested).join(', ') || 'none'}. Set PRIMUS_GITHUB_USERNAME_KEY to the template's username field name.`,
  })
  if (!nameOk) return fail('username', 'Could not read a GitHub username from the attestation.', checks)

  // 6. Policy commitment: the submitted policy must hash to the onchain commitment.
  const policy = body.campaign.policy as unknown as Policy
  const policyErrs = validatePolicy(policy)
  if (policyErrs.length) return fail('policy', `Policy is invalid: ${policyErrs[0]}`, checks)
  const hash = policyHash(policy)
  let status = 'unknown'
  try {
    const client = createPublicClient({ chain: arcTestnet, transport: http(c.rpcUrl) })
    const id = BigInt(body.campaign.chainId)
    const [onchain, st] = await Promise.all([
      client.readContract({ abi: escrowAbi, address: c.escrow as Address, functionName: 'getCampaign', args: [id] }),
      client.readContract({ abi: escrowAbi, address: c.escrow as Address, functionName: 'status', args: [id] }),
    ])
    status = ['Awaiting funding', 'Active', 'Paused', 'Completed', 'Expired', 'Cancelled'][Number(st)] ?? 'unknown'
    const match = onchain.policyHash.toLowerCase() === hash.toLowerCase()
    checks.push({ id: 'commitment', label: 'Policy matches the onchain commitment', passed: match, detail: match ? 'keccak256 of the policy equals the escrow policy hash.' : 'The policy does not match the hash stored in the escrow.' })
    if (!match) return fail('commitment', 'The submitted policy does not match the campaign commitment.', checks)
  } catch {
    checks.push({ id: 'commitment', label: 'Policy matches the onchain commitment', passed: false, detail: 'Could not read the campaign from the escrow contract.' })
    return fail('upstream', 'Could not read the campaign from Arc Testnet, so the policy commitment could not be checked.', checks)
  }

  // 7. Public GitHub facts for the attested username. These are read from the public API and are NOT attested.
  let gh: { created_at?: string; public_repos?: number; login?: string }
  try {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'zkgrant-verifier',
        ...(c.githubToken ? { authorization: `Bearer ${c.githubToken}` } : {}),
      },
    })
    if (res.status === 404) {
      checks.push({ id: 'github', label: 'GitHub account found', passed: false, detail: `No public GitHub user "${username}".` })
      return fail('github', 'The attested GitHub username does not exist on the public API.', checks)
    }
    if (!res.ok) {
      checks.push({ id: 'github', label: 'GitHub public API reachable', passed: false, detail: `GitHub responded with HTTP ${res.status}${res.status === 403 || res.status === 429 ? ' (rate limited)' : ''}.` })
      return fail('upstream', 'The GitHub public API could not be read right now. Try again later.', checks)
    }
    gh = (await res.json()) as typeof gh
  } catch {
    checks.push({ id: 'github', label: 'GitHub public API reachable', passed: false, detail: 'Network error contacting api.github.com.' })
    return fail('upstream', 'The GitHub public API could not be reached.', checks)
  }
  const created = gh.created_at ? Date.parse(gh.created_at) : NaN
  if (!Number.isFinite(created) || typeof gh.public_repos !== 'number') {
    checks.push({ id: 'github', label: 'GitHub facts readable', passed: false, detail: 'Response was missing created_at or public_repos.' })
    return fail('upstream', 'The GitHub response was not in the expected shape.', checks)
  }
  const ageDays = Math.floor((Date.now() - created) / 86_400_000)
  checks.push({ id: 'github', label: 'Public GitHub facts read', passed: true, detail: 'Account age and public repository count read from the public GitHub API (not attested).' })

  // 8. Deterministic policy evaluation over the facts the verifier can check.
  const facts: Facts = { 'github.authenticated': true, 'github.account_age_days': ageDays, 'github.public_repos': gh.public_repos }
  const conds = conditionsOf(policy.root)
  const unresolved = [...new Set(conds.filter((x) => !isLiveMetric(x.metric)).map((x) => x.metric))]
  const eligible = unresolved.length === 0 ? evalPolicy(policy, facts) : null
  checks.push({
    id: 'evaluation',
    label: 'Policy evaluated',
    passed: eligible !== null,
    detail: eligible === null ? `Cannot evaluate: ${unresolved.join(', ')} cannot be checked by the Live verifier.` : 'Evaluated deterministically by the verifier.',
  })

  const success: VerifySuccess = {
    ok: true,
    checks,
    attestation: { attestedUsername: username, sourceHost: host, attestedAt: tsMs },
    github: { source: 'Public GitHub API (not attested)', login: username, accountAgeDays: ageDays, publicRepos: gh.public_repos, fetchedAt: Date.now() },
    policy: { hash, version: policy.version, matchesOnchain: true },
    campaignStatus: status,
    evaluation: {
      method: 'deterministic-local',
      eligible,
      unresolvedMetrics: unresolved,
      conditions: conds.map((x) => ({ metric: x.metric, description: describeCondition(x), passed: isLiveMetric(x.metric) ? evalCondition(x, facts) : null })),
    },
    levels: { verifiedAttestation: true, locallyEvaluatedEligibility: eligible, dvcProven: false },
    notice:
      'The attestation signature, recipient, freshness and source were verified. Eligibility was evaluated by this verifier from the attested username plus public GitHub data. It is not DVC-proven, and the public GitHub facts are not attested.',
  }
  return json(success)
}

// ---- entry --------------------------------------------------------------------------------------------

export async function handle(req: Request): Promise<Response> {
  const action = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? ''
  try {
    if (action === 'health' && req.method === 'GET') {
      const c = config()
      const missing = missingConfig(c)
      const body: HealthResponse = { service: 'zkgrant-verifier', ok: missing.length === 0, missing, dvc: false }
      return json(body)
    }
    if (action === 'sign' && req.method === 'POST') return await sign(req)
    if (action === 'verify' && req.method === 'POST') return await verify(req)
    return json({ ok: false, reason: 'Not found.' }, 404)
  } catch {
    return json({ ok: false, reason: 'Unexpected verifier error.' }, 500)
  }
}

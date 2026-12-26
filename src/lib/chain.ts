import { createPublicClient, http, parseEventLogs, type Address } from 'viem'
import { arcTestnet } from 'viem/chains'
import { getChain } from '@/onchain-facts'
import { formatUsdc } from '@/onchain-money'
import { escrowAbi } from './escrow-abi'
import { policyHash } from './policy'
import type { Campaign, CampaignStatus, Category, DisclosureMode, Policy } from './types'

export const ARC_CHAIN_ID = arcTestnet.id
const ENV = import.meta.env as Record<string, string | undefined>

export const ESCROW_ADDRESS = (ENV.VITE_ZKGRANT_ESCROW_ADDRESS || '') as Address | ''
export const DEPLOY_BLOCK = ENV.VITE_ZKGRANT_DEPLOY_BLOCK ? BigInt(ENV.VITE_ZKGRANT_DEPLOY_BLOCK) : undefined
export const PRIMUS_APP_ID = ENV.VITE_PRIMUS_APP_ID || ''
export const PRIMUS_TEMPLATE_ID = ENV.VITE_PRIMUS_TEMPLATE_ID || ''

const rpcUrl = getChain(ARC_CHAIN_ID)?.rpcUrls[0]

export const publicClient = createPublicClient({ chain: arcTestnet, transport: http(rpcUrl) })

const STATUS: CampaignStatus[] = ['Awaiting funding', 'Active', 'Paused', 'Completed', 'Expired', 'Cancelled']

/** Off-chain metadata emitted in the CampaignCreated event. The policy hash onchain commits to `policy`. */
export interface ChainMeta {
  v: 1
  title: string
  organizer: string
  category: Category
  summary: string
  description: string
  sources: string[]
  policy: Policy
  disclosure: DisclosureMode
  disclosedMetrics: string[]
  selection: Campaign['selection']
  verification: Campaign['verification']
  tags?: string[]
}

export interface ChainEvent {
  kind: 'Created' | 'Funded' | 'Claimed' | 'Refunded' | 'Cancelled' | 'Paused' | 'Unpaused'
  campaignId: number
  txHash: string
  block: bigint
  amount?: number
  actor?: string
  proofId?: string
  nullifier?: string
}

interface RawArgs {
  id?: bigint
  amount?: bigint
  recipient?: Address
  funder?: Address
  organizer?: Address
  proofId?: `0x${string}`
  nullifier?: `0x${string}`
  metadata?: string
}

interface ParsedLog {
  eventName: string
  transactionHash: `0x${string}`
  blockNumber: bigint
  args: RawArgs
}

const KIND: Record<string, ChainEvent['kind']> = {
  CampaignCreated: 'Created',
  Funded: 'Funded',
  Claimed: 'Claimed',
  Refunded: 'Refunded',
  Cancelled: 'Cancelled',
  Paused: 'Paused',
  Unpaused: 'Unpaused',
}

// Event scan tuning. One unfiltered getLogs request per chunk returns every escrow event, so the scan costs
// one request per chunk instead of one per event name.
const CHUNK_START = 3000n
const CHUNK_MIN = 250n
const RETRIES = 4
const BACKOFF_MS = 600
const PACE_MS = 150

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** One getLogs request with exponential backoff. Rate limits and transient RPC errors are retried. */
async function getLogsWithRetry(from: bigint, to: bigint): Promise<ParsedLog[]> {
  let last: unknown
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    try {
      const logs = await publicClient.getLogs({ address: ESCROW_ADDRESS as Address, fromBlock: from, toBlock: to })
      return parseEventLogs({ abi: escrowAbi, logs }) as unknown as ParsedLog[]
    } catch (err) {
      last = err
      if (attempt < RETRIES - 1) await sleep(BACKOFF_MS * 2 ** attempt + Math.random() * 250)
    }
  }
  throw last
}

interface ScanCache {
  key: string
  logs: ParsedLog[]
  /** highest block whose logs are already in `logs` */
  lastScanned: bigint
}

/** Session cache: a revisit only scans blocks newer than `lastScanned`. Progress survives a failed scan, so a retry resumes. */
let scanCache: ScanCache | null = null
let inflight: Promise<ChainSnapshot> | null = null

async function scanForward(cache: ScanCache, head: bigint): Promise<void> {
  let size = CHUNK_START
  let cursor = cache.lastScanned + 1n
  while (cursor <= head) {
    const end = cursor + size - 1n > head ? head : cursor + size - 1n
    try {
      const logs = await getLogsWithRetry(cursor, end)
      cache.logs.push(...logs)
      cache.lastScanned = end
      cursor = end + 1n
      if (cursor <= head) await sleep(PACE_MS)
    } catch (err) {
      if (size <= CHUNK_MIN) {
        const msg = (err as Error).message?.split('\n')[0]?.slice(0, 160) ?? 'unknown error'
        throw new Error(`The RPC kept rejecting event requests for blocks ${cursor.toString()} to ${end.toString()} after retries (${msg}). Try again shortly.`)
      }
      // Still failing after backoff: halve the range and retry the smaller pieces.
      size = size / 2n < CHUNK_MIN ? CHUNK_MIN : size / 2n
    }
  }
}

export interface ChainSnapshot {
  campaigns: Campaign[]
  events: ChainEvent[]
  head: bigint
  from: bigint
}

export function fetchSnapshot(): Promise<ChainSnapshot> {
  inflight ??= loadSnapshot().finally(() => {
    inflight = null
  })
  return inflight
}

async function loadSnapshot(): Promise<ChainSnapshot> {
  if (!ESCROW_ADDRESS) throw new Error('VITE_ZKGRANT_ESCROW_ADDRESS is not set')
  if (DEPLOY_BLOCK === undefined) throw new Error('VITE_ZKGRANT_DEPLOY_BLOCK is not set (needed to bound the event scan)')
  const head = await publicClient.getBlockNumber()
  // Every event belongs to a campaign, so no campaigns means nothing to scan.
  const count = await publicClient.readContract({ abi: escrowAbi, address: ESCROW_ADDRESS, functionName: 'campaignCount' })
  if (count === 0n) return { campaigns: [], events: [], head, from: DEPLOY_BLOCK }

  const key = `${ESCROW_ADDRESS.toLowerCase()}:${DEPLOY_BLOCK.toString()}`
  if (!scanCache || scanCache.key !== key) scanCache = { key, logs: [], lastScanned: DEPLOY_BLOCK - 1n }
  await scanForward(scanCache, head)

  const logs = scanCache.logs
  const created = logs.filter((l) => l.eventName === 'CampaignCreated')
  const events: ChainEvent[] = []
  for (const log of logs) {
    const kind = KIND[log.eventName]
    if (!kind) continue
    const a = log.args
    events.push({
      kind,
      campaignId: Number(a.id ?? 0n),
      txHash: log.transactionHash,
      block: log.blockNumber,
      amount: a.amount !== undefined ? Number(formatUsdc(a.amount)) : undefined,
      actor: a.recipient ?? a.funder ?? a.organizer,
      proofId: a.proofId,
      nullifier: a.nullifier,
    })
  }
  events.sort((x, y) => (x.block === y.block ? 0 : x.block < y.block ? 1 : -1))

  const campaigns = await Promise.all(
    created.map(async (log): Promise<Campaign> => {
      const id = log.args.id ?? 0n
      const [c, st] = await Promise.all([
        publicClient.readContract({ abi: escrowAbi, address: ESCROW_ADDRESS, functionName: 'getCampaign', args: [id] }),
        publicClient.readContract({ abi: escrowAbi, address: ESCROW_ADDRESS, functionName: 'status', args: [id] }),
      ])
      let meta: ChainMeta | undefined
      try {
        meta = JSON.parse(log.args.metadata ?? '') as ChainMeta
      } catch {
        meta = undefined
      }
      const policy = meta?.policy
      const committed = policy ? policyHash(policy) === (c.policyHash as string) : false
      const tags = [...(meta?.tags ?? [])]
      if (policy && !committed) tags.push('Policy hash mismatch')
      return {
        id: `chain-${id}`,
        chainId: Number(id),
        mode: 'live',
        title: meta?.title ?? `Campaign #${id}`,
        organizer: meta?.organizer ?? 'Unnamed organizer',
        organizerAddress: c.organizer,
        category: meta?.category ?? 'Ecosystem incentives',
        summary: meta?.summary ?? 'No metadata was published for this campaign.',
        description: meta?.description ?? '',
        sources: meta?.sources ?? [],
        policy: policy ?? { version: 1, root: { type: 'group', id: 'root', logic: 'AND', items: [] } },
        disclosure: meta?.disclosure ?? 'eligibility-only',
        disclosedMetrics: meta?.disclosedMetrics ?? [],
        reward: Number(formatUsdc(c.reward)),
        maxRecipients: c.maxRecipients,
        funded: Number(formatUsdc(c.funded)),
        paid: Number(formatUsdc(c.paid)),
        claimedCount: c.claimedCount,
        deadline: Number(c.deadline) * 1000,
        status: STATUS[Number(st)] ?? 'Active',
        selection: meta?.selection ?? 'First-come, first-served',
        verification: meta?.verification ?? 'zkTLS + DVC',
        createdAt: 0,
        policyHash: c.policyHash,
        verifier: c.verifier,
        escrowAddress: ESCROW_ADDRESS,
        txHash: log.transactionHash,
        tags,
      }
    }),
  )
  campaigns.sort((a, b) => (b.chainId ?? 0) - (a.chainId ?? 0))
  return { campaigns, events, head, from: DEPLOY_BLOCK }
}

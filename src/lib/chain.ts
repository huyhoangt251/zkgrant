import { createPublicClient, http, type Address } from 'viem'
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

type Ev = 'CampaignCreated' | 'Funded' | 'Claimed' | 'Refunded' | 'Cancelled' | 'Paused' | 'Unpaused'

interface RawLog {
  transactionHash: `0x${string}`
  blockNumber: bigint
  args: {
    id?: bigint
    amount?: bigint
    recipient?: Address
    funder?: Address
    organizer?: Address
    proofId?: `0x${string}`
    nullifier?: `0x${string}`
    metadata?: string
  }
}

async function eventsChunked(eventName: Ev, from: bigint, to: bigint): Promise<RawLog[]> {
  try {
    return await publicClient.getContractEvents({
      abi: escrowAbi,
      address: ESCROW_ADDRESS as Address,
      eventName,
      fromBlock: from,
      toBlock: to,
    })
  } catch (err) {
    if (to - from < 200n) throw err
    const mid = from + (to - from) / 2n
    const left = await eventsChunked(eventName, from, mid)
    const right = await eventsChunked(eventName, mid + 1n, to)
    return [...left, ...right]
  }
}

export interface ChainSnapshot {
  campaigns: Campaign[]
  events: ChainEvent[]
  head: bigint
  from: bigint
}

export async function fetchSnapshot(): Promise<ChainSnapshot> {
  if (!ESCROW_ADDRESS) throw new Error('VITE_ZKGRANT_ESCROW_ADDRESS is not set')
  if (DEPLOY_BLOCK === undefined) throw new Error('VITE_ZKGRANT_DEPLOY_BLOCK is not set (needed to bound the event scan)')
  const head = await publicClient.getBlockNumber()
  const names: Ev[] = ['CampaignCreated', 'Funded', 'Claimed', 'Refunded', 'Cancelled', 'Paused', 'Unpaused']
  const results = await Promise.all(names.map((n) => eventsChunked(n, DEPLOY_BLOCK, head)))
  const events: ChainEvent[] = []
  const created = results[0]
  names.forEach((name, i) => {
    for (const log of results[i]) {
      const a = log.args
      const kind = name === 'CampaignCreated' ? 'Created' : (name as ChainEvent['kind'])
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
  })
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

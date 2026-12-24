import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { budgetOf } from '@/components/CampaignCard'
import { Badge, EmptyState, ErrorState, PageHeader, Skeleton, Stat } from '@/components/ui'
import { ARC_CHAIN_ID, ESCROW_ADDRESS, type ChainEvent } from '@/lib/chain'
import { dateTime, short, usd } from '@/lib/format'
import { useCampaigns } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import { CAMPAIGN_STATUSES } from '@/lib/types'
import { buildAddressExplorerUrl, buildTxExplorerUrl, getUsdc } from '@/onchain-facts'

const KIND_TONE: Record<ChainEvent['kind'], 'mint' | 'cyan' | 'violet' | 'amber' | 'rose' | 'neutral'> = {
  Created: 'violet',
  Funded: 'cyan',
  Claimed: 'mint',
  Refunded: 'amber',
  Cancelled: 'rose',
  Paused: 'neutral',
  Unpaused: 'neutral',
}

export default function Transparency() {
  const { mode, campaigns, snapshot, loading, error } = useCampaigns()
  const apps = useStore((s) => s.demo.applications)
  const claimed = apps.filter((a) => a.status === 'Claimed')
  const usdc = getUsdc(ARC_CHAIN_ID)

  const funded = campaigns.reduce((s, c) => s + c.funded, 0)
  const paid = campaigns.reduce((s, c) => s + c.paid, 0)
  const budget = campaigns.reduce((s, c) => s + budgetOf(c), 0)
  const claims = campaigns.reduce((s, c) => s + c.claimedCount, 0)

  return (
    <div>
      <PageHeader
        eyebrow="Public transparency"
        title="Funding you can inspect"
        subtitle={mode === 'live' ? 'Every number below is read directly from the escrow contract on Arc Testnet.' : 'These figures come from synthetic demo campaigns. Switch to Live Mode to read the escrow contract.'}
      />
      {mode === 'demo' && <p className="mb-6 rounded-xl border border-amber/30 bg-amber/5 px-4 py-3 text-sm text-amber">Synthetic data. Nothing on this page reflects real funds or real transactions in Demo Mode.</p>}

      {loading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : error ? (
        <ErrorState title="Could not read the escrow contract" body={error} />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Campaigns" value={campaigns.length} />
            <Stat label="Escrow funded" value={usd(funded)} tone="cyan" sub={`of ${usd(budget)} budgeted`} />
            <Stat label="Paid out" value={usd(paid)} tone="mint" />
            <Stat label="Claims settled" value={claims} />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            <section className="card p-6">
              <h2 className="text-base font-semibold">Campaigns by status</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {CAMPAIGN_STATUSES.map((s) => {
                  const n = campaigns.filter((c) => c.status === s).length
                  return <li key={s} className="flex justify-between"><span className="text-mute">{s}</span><span className="num font-medium">{n}</span></li>
                })}
              </ul>
            </section>

            <section className="card p-6">
              <h2 className="text-base font-semibold">Contract and trust model</h2>
              {mode === 'live' ? (
                <dl className="mt-4 space-y-3 text-sm">
                  <div><dt className="label-caps">Escrow contract</dt><dd className="mt-1">{ESCROW_ADDRESS ? <a className="inline-flex items-center gap-1 font-mono text-[13px] text-lav hover:underline" href={buildAddressExplorerUrl(ARC_CHAIN_ID, ESCROW_ADDRESS)} target="_blank" rel="noopener noreferrer">{short(ESCROW_ADDRESS, 10, 8)} <ExternalLink size={12} /></a> : <span className="text-rose">Not configured</span>}</dd></div>
                  <div><dt className="label-caps">Settlement token</dt><dd className="mt-1 font-mono text-[13px]">{usdc ? `USDC ${short(usdc.address, 8, 6)}` : 'Unavailable'}</dd></div>
                  {snapshot && <div><dt className="label-caps">Indexed range</dt><dd className="num mt-1">blocks {snapshot.from.toString()} to {snapshot.head.toString()}</dd></div>}
                </dl>
              ) : (
                <p className="mt-4 text-sm text-mute">Demo Mode has no contract. Settlement references are simulated labels, not transaction hashes.</p>
              )}
              <p className="mt-4 rounded-xl border border-amber/30 bg-amber/5 px-3.5 py-3 text-xs leading-relaxed text-mute">
                <strong className="text-amber">Trusted-verifier model.</strong> Each campaign names a verifier whose signature authorizes a payout. The contract does not verify Primus proofs onchain. <Link to="/docs/trust" className="text-lav underline">Details</Link>
              </p>
            </section>
          </div>

          <section>
            <h2 className="mb-3 text-lg font-semibold">Activity</h2>
            {mode === 'live' ? (
              (snapshot?.events.length ?? 0) === 0 ? (
                <EmptyState title="No onchain activity yet" body="Campaign creation, funding, claims and refunds appear here as they happen." />
              ) : (
                <ul className="space-y-2">
                  {snapshot?.events.slice(0, 40).map((e, i) => (
                    <li key={`${e.txHash}-${i}`} className="card-flat flex flex-wrap items-center gap-3 p-3.5 text-sm">
                      <Badge tone={KIND_TONE[e.kind]}>{e.kind}</Badge>
                      <span className="min-w-0 flex-1 truncate">{campaigns.find((c) => c.chainId === e.campaignId)?.title ?? `Campaign #${e.campaignId}`}</span>
                      {e.amount !== undefined && <span className="num font-medium">{usd(e.amount)}</span>}
                      <a className="inline-flex items-center gap-1 font-mono text-xs text-lav hover:underline" href={buildTxExplorerUrl(ARC_CHAIN_ID, e.txHash)} target="_blank" rel="noopener noreferrer">{short(e.txHash)} <ExternalLink size={12} /></a>
                    </li>
                  ))}
                </ul>
              )
            ) : claimed.length === 0 ? (
              <EmptyState title="No simulated claims yet" body="Claim a demo reward from the applicant dashboard and it will be listed here as a simulated settlement." />
            ) : (
              <ul className="space-y-2">
                {claimed.map((a) => (
                  <li key={a.id} className="card-flat flex flex-wrap items-center gap-3 p-3.5 text-sm">
                    <Badge tone="mint">Claimed (simulated)</Badge>
                    <span className="flex-1">{campaigns.find((c) => c.id === a.campaignId)?.title}</span>
                    <span className="font-mono text-xs text-mute">{a.claimTx}</span>
                    <span className="text-xs text-mute">{a.decidedAt ? dateTime(a.decidedAt) : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

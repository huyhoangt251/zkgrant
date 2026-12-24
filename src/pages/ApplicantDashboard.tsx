import { Link } from 'react-router-dom'
import { nowMs } from '@/lib/format'
import { useAccount } from 'wagmi'
import { ExternalLink, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import { LiveBlocked } from '@/components/LiveGate'
import { trustTitle } from '@/components/TrustLadder'
import { Badge, Button, EmptyState, ErrorState, PageHeader, Skeleton, Stat } from '@/components/ui'
import { ARC_CHAIN_ID } from '@/lib/chain'
import { dateTime, short, usd } from '@/lib/format'
import { useCampaigns } from '@/lib/hooks'
import { sourceById } from '@/lib/sources'
import { actions, useStore } from '@/lib/store'
import type { Application } from '@/lib/types'
import { buildTxExplorerUrl } from '@/onchain-facts'

const TONE: Record<Application['status'], 'neutral' | 'mint' | 'amber' | 'rose' | 'cyan' | 'violet'> = {
  'Proof pending': 'amber',
  Submitted: 'neutral',
  Eligible: 'cyan',
  Ineligible: 'rose',
  Approved: 'mint',
  Rejected: 'rose',
  Claimable: 'mint',
  Claimed: 'violet',
}

function DemoView() {
  const { campaigns } = useCampaigns()
  const apps = useStore((s) => s.demo.applications).filter((a) => a.applicant.startsWith('demo-you-'))
  const proofs = useStore((s) => s.demo.proofs)
  const sources = useStore((s) => s.demo.sources)
  const balance = useStore((s) => s.demo.simulatedBalance)
  const title = (id: string) => campaigns.find((c) => c.id === id)?.title ?? id

  const claim = (a: Application) => {
    const c = campaigns.find((x) => x.id === a.campaignId)
    if (!c) return
    const ref = `demo-settle-${a.id.slice(-6)}`
    actions.updateDemoApplication(a.id, { status: 'Claimed', claimTx: ref, decidedAt: nowMs() })
    actions.updateDemoProof(a.proofId ?? '', { settlementTx: ref })
    actions.updateDemoCampaign(c.id, { paid: c.paid + c.reward, claimedCount: c.claimedCount + 1 })
    actions.addSimulatedBalance(c.reward)
    toast.success('Simulated claim recorded. No transaction was sent.')
  }

  const claimable = apps.filter((a) => a.status === 'Claimable' || a.status === 'Approved')
  const confirmed = apps.filter((a) => a.status === 'Claimed')
  const pending = apps.filter((a) => a.status === 'Proof pending')
  const myProofs = proofs.filter((p) => apps.some((a) => a.id === p.applicationId))

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Applications" value={apps.length} sub="Synthetic, this browser" />
        <Stat label="Pending proofs" value={pending.length} />
        <Stat label="Claimable" value={claimable.length} tone="mint" />
        <Stat label="Simulated balance" value={usd(balance)} sub="Not real USDC" tone="lav" />
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Applications</h2>
        {apps.length === 0 ? (
          <EmptyState title="No applications yet" body="Run the Verification Center on a grant to create your first simulated application." action={<Link to="/verify"><Button variant="primary">Open Verification Center</Button></Link>} />
        ) : (
          <div className="space-y-3">
            {apps.map((a) => {
              const c = campaigns.find((x) => x.id === a.campaignId)
              return (
                <div key={a.id} className="card flex flex-wrap items-center gap-4 p-4">
                  <div className="min-w-0 flex-1">
                    <Link to={`/grants/${a.campaignId}`} className="font-medium hover:text-lav">{title(a.campaignId)}</Link>
                    <p className="mt-1 text-xs text-mute">Submitted {dateTime(a.submittedAt)} · {trustTitle(a.trust)} (simulated) · policy v{a.policyVersion}</p>
                  </div>
                  <Badge tone={TONE[a.status]}>{a.status}</Badge>
                  {(a.status === 'Claimable' || a.status === 'Approved') && c && (
                    <Button variant="primary" size="sm" onClick={() => claim(a)}>Claim {usd(c.reward)} (simulated)</Button>
                  )}
                  {a.status === 'Claimed' && <span className="font-mono text-xs text-mute">ref {a.claimTx}</span>}
                  {a.proofId && <Link to={`/proofs/${a.proofId}`} className="text-sm text-lav hover:underline">Proof</Link>}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-semibold">Connected sources</h2>
          {sources.length === 0 ? (
            <p className="card-flat p-4 text-sm text-mute">No synthetic sources connected yet.</p>
          ) : (
            <ul className="space-y-2">
              {sources.map((s) => (
                <li key={s.sourceId} className="card-flat flex items-center justify-between gap-3 p-3.5">
                  <div>
                    <p className="text-sm font-medium">{sourceById(s.sourceId)?.name} <Badge tone="amber">Synthetic</Badge></p>
                    <p className="text-xs text-mute">{s.handle} · {dateTime(s.connectedAt)}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => actions.disconnectDemoSource(s.sourceId)}><Unplug size={14} /> Disconnect</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="mb-3 text-lg font-semibold">Proof history</h2>
          {myProofs.length === 0 ? (
            <p className="card-flat p-4 text-sm text-mute">No proofs yet.</p>
          ) : (
            <ul className="space-y-2">
              {myProofs.map((p) => (
                <li key={p.id} className="card-flat p-3.5">
                  <Link to={`/proofs/${p.id}`} className="font-mono text-[13px] text-lav hover:underline">{p.id}</Link>
                  <p className="mt-1 text-xs text-mute">{title(p.campaignId)} · {p.dvc.publicOutput} · {dateTime(p.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {confirmed.length > 0 && <p className="text-xs text-mute">{confirmed.length} simulated claim{confirmed.length > 1 ? 's' : ''} recorded. Demo claims never create onchain transactions.</p>}
    </div>
  )
}

function LiveView() {
  const { address, isConnected } = useAccount()
  const { snapshot, loading, error, campaigns } = useCampaigns()
  if (!isConnected || !address) return <EmptyState title="Connect a wallet" body="Your confirmed rewards are read from Arc Testnet using your wallet address." />
  if (loading) return <Skeleton className="h-48 rounded-2xl" />
  if (error) return <ErrorState title="Could not read onchain data" body={error} />
  const mine = (snapshot?.events ?? []).filter((e) => e.kind === 'Claimed' && e.actor?.toLowerCase() === address.toLowerCase())
  const total = mine.reduce((s, e) => s + (e.amount ?? 0), 0)
  return (
    <div className="space-y-8">
      <LiveBlocked gate="gatesSubmit" title="Live applications, proofs and connected sources are unavailable" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Confirmed claims" value={mine.length} sub="Read from Claimed events" />
        <Stat label="Confirmed USDC" value={usd(total)} tone="mint" />
        <Stat label="Pending proofs" value="Unavailable" sub="Stored by the verifier service" />
      </div>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Confirmed rewards</h2>
        {mine.length === 0 ? (
          <EmptyState title="No confirmed rewards for this wallet" body="Claims that settle through the escrow appear here with their transaction." />
        ) : (
          <ul className="space-y-2">
            {mine.map((e) => (
              <li key={e.txHash + e.campaignId} className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <span>{campaigns.find((c) => c.chainId === e.campaignId)?.title ?? `Campaign #${e.campaignId}`}</span>
                <span className="num font-medium text-mint">{usd(e.amount ?? 0)}</span>
                <a className="inline-flex items-center gap-1 font-mono text-xs text-lav hover:underline" href={buildTxExplorerUrl(ARC_CHAIN_ID, e.txHash)} target="_blank" rel="noopener noreferrer">{short(e.txHash)} <ExternalLink size={12} /></a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default function ApplicantDashboard() {
  const mode = useStore((s) => s.mode)
  return (
    <div>
      <PageHeader eyebrow="Applicant dashboard" title="Your applications and rewards" subtitle="Eligibility status, pending proofs, claimable rewards and connected sources in one place." actions={<Link to="/verify"><Button variant="primary">Apply to a grant</Button></Link>} />
      {mode === 'demo' ? <DemoView /> : <LiveView />}
    </div>
  )
}

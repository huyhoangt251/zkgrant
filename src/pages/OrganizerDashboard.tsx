import { Link } from 'react-router-dom'
import { useAccount } from 'wagmi'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'
import { budgetOf } from '@/components/CampaignCard'
import { LiveActions } from '@/components/LiveActions'
import { LiveBlocked } from '@/components/LiveGate'
import { Badge, Button, EmptyState, ErrorState, PageHeader, Skeleton, Stat, StatusBadge } from '@/components/ui'
import { DEMO_ORGANIZER } from '@/lib/demo-data'
import { dateShort, pct, usd } from '@/lib/format'
import { useCampaigns } from '@/lib/hooks'
import { actions, useStore } from '@/lib/store'
import type { Application, Campaign } from '@/lib/types'

const STATUSES: Application['status'][] = ['Proof pending', 'Eligible', 'Approved', 'Claimable', 'Claimed', 'Rejected', 'Ineligible']

function Analytics({ apps }: { apps: Application[] }) {
  const max = Math.max(1, ...STATUSES.map((s) => apps.filter((a) => a.status === s).length))
  return (
    <div className="card p-5">
      <h3 className="text-sm font-semibold">Applications by status</h3>
      <ul className="mt-4 space-y-2.5">
        {STATUSES.map((s) => {
          const n = apps.filter((a) => a.status === s).length
          return (
            <li key={s} className="grid grid-cols-[110px_1fr_28px] items-center gap-3 text-xs">
              <span className="text-mute">{s}</span>
              <span className="h-2 overflow-hidden rounded-full bg-white/5"><span className="block h-full rounded-full bg-violet" style={{ width: `${(n / max) * 100}%` }} /></span>
              <span className="num text-right">{n}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Drafts() {
  const drafts = useStore((s) => s.drafts)
  if (drafts.length === 0) return null
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-lg font-semibold">Drafts</h2>
      <ul className="space-y-2">
        {drafts.map((d) => (
          <li key={d.id} className="card-flat flex flex-wrap items-center justify-between gap-3 p-4">
            <div><p className="font-medium">{d.title}</p><p className="text-xs text-mute">Saved in this browser · {d.mode === 'demo' ? 'Demo' : 'Live'}</p></div>
            <div className="flex gap-2">
              <Badge>Draft</Badge>
              <Link to={`/create?draft=${d.id}`}><Button size="sm">Resume</Button></Link>
              <Button size="sm" variant="ghost" aria-label="Delete draft" onClick={() => actions.removeDraft(d.id)}><Trash2 size={14} /></Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DemoActions({ c }: { c: Campaign }) {
  const budget = budgetOf(c)
  const patch = (p: Partial<Campaign>, msg: string) => { actions.updateDemoCampaign(c.id, p); toast.success(`${msg} (simulated)`) }
  const ended = c.status === 'Cancelled' || c.status === 'Expired' || c.status === 'Completed'
  return (
    <div className="flex flex-wrap gap-2">
      {c.status === 'Awaiting funding' && <Button size="sm" variant="primary" onClick={() => patch({ funded: budget, status: 'Active' }, 'Funded')}>Fund (simulated)</Button>}
      {c.status === 'Active' && <Button size="sm" onClick={() => patch({ status: 'Paused' }, 'Paused')}>Pause</Button>}
      {c.status === 'Paused' && <Button size="sm" onClick={() => patch({ status: 'Active' }, 'Resumed')}>Resume</Button>}
      {!ended && <Button size="sm" variant="danger" onClick={() => patch({ status: 'Cancelled' }, 'Cancelled')}>Cancel</Button>}
      {ended && c.funded - c.paid > 0 && <Button size="sm" onClick={() => patch({ funded: c.paid }, 'Unused funds refunded')}>Refund unused</Button>}
    </div>
  )
}

function CampaignRow({ c, apps, live, account }: { c: Campaign; apps: Application[]; live: boolean; account?: `0x${string}` }) {
  const budget = budgetOf(c)
  const queue = apps.filter((a) => a.campaignId === c.id && a.status === 'Eligible').length
  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/grants/${c.id}`} className="text-base font-semibold hover:text-lav">{c.title}</Link>
          <p className="mt-0.5 text-xs text-mute">{c.category} · deadline {dateShort(c.deadline)}</p>
        </div>
        <StatusBadge status={c.status} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
        <div><dt className="label-caps">Budget</dt><dd className="num mt-1 font-medium">{usd(budget)}</dd></div>
        <div><dt className="label-caps">In escrow</dt><dd className="num mt-1 font-medium">{usd(Math.max(0, c.funded - c.paid))}</dd></div>
        <div><dt className="label-caps">Paid out</dt><dd className="num mt-1 font-medium">{usd(c.paid)}</dd></div>
        <div><dt className="label-caps">Claims</dt><dd className="num mt-1 font-medium">{c.claimedCount}/{c.maxRecipients}</dd></div>
        <div><dt className="label-caps">Review queue</dt><dd className="num mt-1 font-medium">{live ? 'n/a' : queue}</dd></div>
      </dl>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full bg-cyan" style={{ width: `${pct(c.funded, budget)}%` }} /></div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        {live && account ? <LiveActions c={c} account={account} /> : <DemoActions c={c} />}
        {!live && <Link to={`/organizer/review/${c.id}`}><Button size="sm" variant="primary">Review applications{queue > 0 ? ` (${queue})` : ''}</Button></Link>}
      </div>
    </div>
  )
}

export default function OrganizerDashboard() {
  const { mode, campaigns, loading, error } = useCampaigns()
  const { address, isConnected } = useAccount()
  const apps = useStore((s) => s.demo.applications)
  const live = mode === 'live'
  const mine = live
    ? campaigns.filter((c) => address && c.organizerAddress?.toLowerCase() === address.toLowerCase())
    : campaigns.filter((c) => c.organizer === DEMO_ORGANIZER)
  const myApps = apps.filter((a) => mine.some((c) => c.id === a.campaignId))
  const budget = mine.reduce((s, c) => s + budgetOf(c), 0)
  const escrow = mine.reduce((s, c) => s + Math.max(0, c.funded - c.paid), 0)
  const paid = mine.reduce((s, c) => s + c.paid, 0)

  return (
    <div>
      <PageHeader eyebrow="Organizer dashboard" title="Campaigns, escrow and review" subtitle="Budgets, remaining escrow, the review queue and confirmed distribution." actions={<Link to="/create"><Button variant="primary">Create a grant</Button></Link>} />
      {live && !isConnected ? (
        <EmptyState title="Connect a wallet" body="Live campaigns are matched to the wallet that created them." />
      ) : loading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : error ? (
        <ErrorState title="Could not read onchain campaigns" body={error} />
      ) : (
        <>
          {live && <div className="mb-6"><LiveBlocked gate="gatesSubmit" title="Application review is unavailable in Live" /></div>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Campaigns" value={mine.length} />
            <Stat label="Total budget" value={usd(budget)} />
            <Stat label="Remaining escrow" value={usd(escrow)} tone="cyan" />
            <Stat label="Confirmed distribution" value={usd(paid)} tone="mint" />
          </div>
          {!live && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Stat label="Applications" value={myApps.length} sub="Synthetic" />
              <Stat label="Verified eligible" value={myApps.filter((a) => a.eligible).length} sub="Simulated proofs" />
              <Stat label="Review queue" value={myApps.filter((a) => a.status === 'Eligible').length} tone="lav" />
            </div>
          )}
          <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_340px]">
            <section className="space-y-4">
              <h2 className="text-lg font-semibold">Your campaigns</h2>
              {mine.length === 0 ? (
                <EmptyState title="No campaigns yet" body={live ? 'Campaigns you create onchain with this wallet appear here.' : 'Create a demo campaign to see the organizer flow.'} action={<Link to="/create"><Button variant="primary">Create a grant</Button></Link>} />
              ) : (
                mine.map((c) => <CampaignRow key={c.id} c={c} apps={myApps} live={live} account={address} />)
              )}
            </section>
            <div className="space-y-4">
              {!live ? <Analytics apps={myApps} /> : <div className="card p-5 text-sm text-mute"><h3 className="font-semibold text-ink">Analytics</h3><p className="mt-2">Application analytics need the verifier service. Onchain claims and funding are on the Transparency page.</p></div>}
            </div>
          </div>
          <Drafts />
        </>
      )}
    </div>
  )
}

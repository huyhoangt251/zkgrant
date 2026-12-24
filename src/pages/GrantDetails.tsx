import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarClock, ExternalLink, EyeOff, Layers, Users } from 'lucide-react'
import { budgetOf, slotsLeft, SourceBadges } from '@/components/CampaignCard'
import { PolicyView } from '@/components/PolicyView'
import { TrustLadder } from '@/components/TrustLadder'
import { Badge, Button, CopyMono, EmptyState, ErrorState, ProgressBar, Skeleton, StatusBadge } from '@/components/ui'
import { describeDisclosure, DISCLOSURE_LABEL } from '@/lib/disclosure'
import { useCampaign } from '@/lib/hooks'
import { dateShort, pct, timeLeft, usd } from '@/lib/format'
import { buildAddressExplorerUrl, buildTxExplorerUrl } from '@/onchain-facts'
import { ARC_CHAIN_ID } from '@/lib/chain'
import { sourceById, SUPPORT_LABEL } from '@/lib/sources'
import { ClaimPanel } from '@/components/ClaimPanel'

export default function GrantDetails() {
  const { id } = useParams()
  const { campaign: c, loading, error } = useCampaign(id)

  if (loading) return <Skeleton className="h-[480px] rounded-2xl" />
  if (error) return <ErrorState title="Could not load this campaign" body={error} />
  if (!c) {
    return (
      <EmptyState
        title="Campaign not found"
        body="This campaign does not exist in the current mode. Demo and Live campaigns are kept strictly separate."
        action={<Link to="/grants"><Button>Back to marketplace</Button></Link>}
      />
    )
  }

  const budget = budgetOf(c)
  const remaining = Math.max(0, c.funded - c.paid)
  const canApply = c.status === 'Active' || c.status === 'Under review'
  const unsupported = c.sources.map(sourceById).filter((s) => s && s.support !== 'supported')

  return (
    <div>
      <Link to="/grants" className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink">
        <ArrowLeft size={15} /> All grants
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
          <header>
            <p className="label-caps text-lav">{c.category}</p>
            <h1 className="h-display mt-2 text-4xl font-semibold">{c.title}</h1>
            <p className="mt-2 text-mute">
              by {c.organizer}
              {c.organizerAddress && <> · <CopyMono value={c.organizerAddress} label="organizer address" /></>}
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <StatusBadge status={c.status} />
              {c.mode === 'demo' && <Badge tone="amber">Demo campaign (synthetic)</Badge>}
              <SourceBadges ids={c.sources} />
              {c.tags?.map((t) => <Badge key={t} tone={t === 'Policy hash mismatch' ? 'rose' : 'neutral'}>{t}</Badge>)}
            </div>
          </header>

          <section>
            <h2 className="mb-2 text-lg font-semibold">About this grant</h2>
            <p className="max-w-3xl text-pretty leading-relaxed text-mute">{c.description || c.summary}</p>
          </section>

          <section className="card p-6">
            <h2 className="text-lg font-semibold">Eligibility requirements</h2>
            <p className="mb-4 mt-1 text-sm text-mute">All of this is evaluated over authenticated data. You prove the result, not the data.</p>
            {c.policy.root.items.length === 0 ? <p className="text-sm text-mute">No policy was published for this campaign.</p> : <PolicyView policy={c.policy} />}
            <div className="mt-5 grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
              <div>
                <p className="label-caps">Policy commitment</p>
                {c.policyHash ? <CopyMono value={c.policyHash} label="policy hash" /> : <span className="text-mute">Not committed</span>}
              </div>
              <div>
                <p className="label-caps">One claim per person</p>
                <p className="mt-1 text-mute">Enforced by a campaign-scoped nullifier in the escrow contract.</p>
              </div>
            </div>
          </section>

          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><Layers size={18} className="text-cyan" /> Approved data sources</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {c.sources.map((sid) => {
                const s = sourceById(sid)
                return s ? (
                  <li key={sid} className="card-flat p-4">
                    <p className="flex items-center justify-between font-medium">{s.name}<Badge tone={s.support === 'supported' ? 'mint' : s.support === 'demo-only' ? 'amber' : 'neutral'}>{SUPPORT_LABEL[s.support]}</Badge></p>
                    <p className="mt-1.5 text-[13px] text-mute">{s.description}</p>
                  </li>
                ) : null
              })}
            </ul>
            {unsupported.length > 0 && (
              <p className="mt-4 rounded-xl border border-amber/30 bg-amber/5 px-4 py-3 text-sm text-mute">
                One or more sources are labeled Coming soon or Demo only, so applications can only be walked through in Demo Mode.
              </p>
            )}
          </section>

          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><EyeOff size={18} className="text-cyan" /> Disclosure requirements</h2>
            <p className="mt-2 text-sm"><Badge tone="violet">{DISCLOSURE_LABEL[c.disclosure]}</Badge></p>
            <p className="mt-3 text-sm leading-relaxed text-mute">{describeDisclosure(c)}</p>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">How your eligibility is evidenced</h2>
            <TrustLadder compact />
            <p className="mt-3 text-sm text-mute">This campaign uses <strong className="text-ink">{c.verification}</strong>. Only a verified attestation with DVC-proven eligibility is accepted for settlement.</p>
          </section>

          {c.mode === 'live' && <ClaimPanel campaign={c} />}
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="card p-6">
            <p className="label-caps">Reward per recipient</p>
            <p className="num mt-1 text-4xl font-semibold tracking-tight">{usd(c.reward)}</p>
            <div className="mt-5">
              <div className="mb-1.5 flex justify-between text-xs text-mute"><span>Escrow funded</span><span className="num">{usd(c.funded)} of {usd(budget)}</span></div>
              <ProgressBar value={pct(c.funded, budget)} tone="cyan" />
            </div>
            <dl className="mt-5 space-y-3 text-sm">
              {[
                ['Total budget', usd(budget)],
                ['Remaining in escrow', usd(remaining)],
                ['Paid out', usd(c.paid)],
                ['Recipient limit', `${c.maxRecipients}`],
                ['Slots left', `${slotsLeft(c)}`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3"><dt className="text-mute">{k}</dt><dd className="num font-medium">{v}</dd></div>
              ))}
              <div className="flex justify-between gap-3"><dt className="inline-flex items-center gap-1.5 text-mute"><CalendarClock size={14} /> Deadline</dt><dd className="font-medium">{dateShort(c.deadline)} <span className="text-mute">({timeLeft(c.deadline)})</span></dd></div>
              <div className="flex justify-between gap-3"><dt className="inline-flex items-center gap-1.5 text-mute"><Users size={14} /> Selection</dt><dd className="text-right font-medium">{c.selection}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-mute">Verification</dt><dd className="font-medium">{c.verification}</dd></div>
            </dl>
            <Link to={`/verify/${c.id}`} className={canApply ? '' : 'pointer-events-none'}>
              <Button variant="primary" size="lg" className="mt-6 w-full" disabled={!canApply}>Apply now</Button>
            </Link>
            {!canApply && <p className="mt-2 text-center text-xs text-mute">Applications are closed while this campaign is {c.status.toLowerCase()}.</p>}
            {c.mode === 'live' && c.escrowAddress && (
              <div className="mt-5 space-y-1.5 border-t border-line pt-4 text-xs text-mute">
                <p className="label-caps">Escrow</p>
                <a className="inline-flex items-center gap-1 text-lav hover:underline" href={buildAddressExplorerUrl(ARC_CHAIN_ID, c.escrowAddress)} target="_blank" rel="noopener noreferrer">
                  View contract <ExternalLink size={12} />
                </a>
                {c.txHash && (
                  <div>
                    <a className="inline-flex items-center gap-1 text-lav hover:underline" href={buildTxExplorerUrl(ARC_CHAIN_ID, c.txHash)} target="_blank" rel="noopener noreferrer">
                      Creation transaction <ExternalLink size={12} />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}

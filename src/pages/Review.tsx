import { useState } from 'react'
import { nowMs } from '@/lib/format'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, EyeOff, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { LiveBlocked } from '@/components/LiveGate'
import { trustTitle } from '@/components/TrustLadder'
import { Badge, Button, EmptyState, Mono, PageHeader, Skeleton, inputCls } from '@/components/ui'
import { dateTime } from '@/lib/format'
import { useCampaign } from '@/lib/hooks'
import { metricByKey } from '@/lib/sources'
import { actions, useStore } from '@/lib/store'
import type { Application, ProofRecord } from '@/lib/types'

function AppCard({ a, proof, openReview }: { a: Application; proof?: ProofRecord; openReview: boolean }) {
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')
  const proven = proof?.attestation.status === 'Verified' && proof.dvc.status === 'Verified'
  const decidable = a.status === 'Eligible' && proven && a.eligible === true

  const decide = (approve: boolean) => {
    if (!approve && reason.trim().length < 3) return setErr('Add a short reason for rejecting.')
    setErr('')
    actions.updateDemoApplication(a.id, { status: approve ? 'Approved' : 'Rejected', decidedAt: nowMs(), decisionReason: reason.trim() || (approve ? 'Meets policy.' : '') })
    toast.success(approve ? 'Approved. The applicant can now claim.' : 'Rejected with reason recorded.')
  }

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">{a.applicantLabel}</p>
          <p className="text-xs text-mute">Submitted {dateTime(a.submittedAt)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={a.status === 'Approved' || a.status === 'Claimed' || a.status === 'Claimable' ? 'mint' : a.status === 'Rejected' || a.status === 'Ineligible' ? 'rose' : a.status === 'Proof pending' ? 'amber' : 'cyan'}>{a.status}</Badge>
          {a.synthetic && <Badge tone="amber">Synthetic</Badge>}
        </div>
      </div>

      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="label-caps">Eligibility</dt><dd className="mt-1 font-medium">{a.eligible === null ? 'Not proven yet' : a.eligible ? 'Eligible' : 'Not eligible'}</dd></div>
        <div><dt className="label-caps">Policy version</dt><dd className="mt-1 font-medium">v{a.policyVersion}</dd></div>
        <div><dt className="label-caps">Evidence level</dt><dd className="mt-1 font-medium">{trustTitle(a.trust)}</dd></div>
        <div>
          <dt className="label-caps">Proof status</dt>
          <dd className="mt-1">
            {proof ? (
              <Link to={`/proofs/${proof.id}`} className="text-lav hover:underline">
                Attestation {proof.attestation.status.toLowerCase()} · DVC {proof.dvc.status.toLowerCase()}
              </Link>
            ) : <span className="text-amber">No proof yet</span>}
          </dd>
        </div>
      </dl>

      <div className="mt-4 rounded-xl border border-line bg-panel p-4">
        <p className="label-caps mb-2 flex items-center gap-1.5"><EyeOff size={12} /> Disclosed by the applicant (permitted by this campaign)</p>
        {Object.keys(a.disclosed).length === 0 ? (
          <p className="text-sm text-mute">Eligibility only. No metric values are disclosed.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {Object.entries(a.disclosed).map(([k, v]) => (
              <li key={k} className="flex justify-between gap-3"><span className="text-mute">{metricByKey(k)?.label ?? k}</span><Mono>{String(v)}</Mono></li>
            ))}
          </ul>
        )}
      </div>

      {a.decisionReason && <p className="mt-3 text-sm text-mute">Decision note: {a.decisionReason}</p>}

      {openReview && (
        <div className="mt-4 border-t border-line pt-4">
          {decidable ? (
            <>
              <label className="text-sm font-medium" htmlFor={`r-${a.id}`}>Reason (required to reject)</label>
              <input id={`r-${a.id}`} className={`${inputCls} mt-1.5`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Short note recorded with the decision" />
              {err && <p className="mt-1 text-xs text-rose">{err}</p>}
              <div className="mt-3 flex gap-2">
                <Button variant="primary" size="sm" onClick={() => decide(true)}>Approve</Button>
                <Button variant="danger" size="sm" onClick={() => decide(false)}>Reject</Button>
              </div>
            </>
          ) : (
            a.status === 'Eligible' || a.status === 'Proof pending' || a.status === 'Ineligible' ? (
              <p className="text-sm text-mute">Cannot be decided: {a.status === 'Proof pending' ? 'the proof has not been submitted yet.' : a.status === 'Ineligible' ? 'the verified result is not eligible.' : 'a verified attestation and DVC proof are required.'}</p>
            ) : null
          )}
        </div>
      )}
    </article>
  )
}

export default function Review() {
  const { id } = useParams()
  const { campaign: c, loading, mode } = useCampaign(id)
  const apps = useStore((s) => s.demo.applications)
  const proofs = useStore((s) => s.demo.proofs)
  if (loading) return <Skeleton className="h-72 rounded-2xl" />
  if (!c) return <EmptyState title="Campaign not found" body="Open a campaign from the Organizer dashboard." action={<Link to="/organizer"><Button>Back</Button></Link>} />
  const list = apps.filter((a) => a.campaignId === c.id)
  return (
    <div>
      <Link to="/organizer" className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={15} /> Organizer dashboard</Link>
      <PageHeader eyebrow="Application review" title={c.title} subtitle="You see verified results and the disclosures this campaign declared. Raw private inputs are never available to reviewers." />
      <p className="mb-6 flex items-center gap-2 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-mute"><ShieldCheck size={16} className="text-mint" /> Policy version {c.policy.version} · {c.verification} · {c.selection}</p>
      {mode === 'live' ? (
        <LiveBlocked gate="gatesSubmit" title="Live review queue is unavailable">
          <p className="mt-3 text-sm text-mute">Verified applications are produced by the verifier service. Without it there is nothing real to review, and Live Mode will not invent any.</p>
        </LiveBlocked>
      ) : list.length === 0 ? (
        <EmptyState title="No applications yet" body="Applications appear here after applicants submit a verified result." />
      ) : (
        <div className="space-y-4">
          {list.map((a) => <AppCard key={a.id} a={a} proof={proofs.find((p) => p.id === a.proofId)} openReview={c.selection === 'Organizer review' || a.status === 'Eligible'} />)}
        </div>
      )}
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronRight, Circle, Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { clsx } from 'clsx'
import { PolicyView } from './PolicyView'
import { TrustLadder } from './TrustLadder'
import { Badge, Button, Mono, inputCls } from './ui'
import { DEMO_PROFILES } from '@/lib/demo-data'
import { describeDisclosure, discloseFor, DISCLOSURE_LABEL } from '@/lib/disclosure'
import { demoHex, nowMs } from '@/lib/format'
import { conditionsOf, evalPolicy } from '@/lib/policy'
import { metricByKey, sourceById } from '@/lib/sources'
import { actions, useStore } from '@/lib/store'
import type { Application, Campaign, ProofRecord, TrustLevel } from '@/lib/types'

const STEPS = [
  'Review requirements',
  'Review disclosure',
  'Connect data source',
  'Generate Primus attestation',
  'Verify attestation',
  'Generate DVC proof',
  'Verify proof',
  'Submit application',
]

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function SelfEstimate({ c }: { c: Campaign }) {
  const metrics = useMemo(() => [...new Set(conditionsOf(c.policy.root).map((x) => x.metric))], [c.policy])
  const [vals, setVals] = useState<Record<string, string>>({})
  const facts = useMemo(() => {
    const f: Record<string, number | boolean> = {}
    for (const m of metrics) {
      const def = metricByKey(m)
      if (def?.kind === 'boolean') f[m] = vals[m] !== 'no'
      else if (vals[m] !== undefined && vals[m] !== '') f[m] = Number(vals[m])
    }
    return f
  }, [metrics, vals])
  const answered = metrics.every((m) => metricByKey(m)?.kind === 'boolean' || vals[m] !== undefined)
  return (
    <div className="mt-6 rounded-xl border border-line bg-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Quick self-check</p>
        <Badge tone="neutral">Self-reported estimate</Badge>
      </div>
      <p className="mt-1 text-xs text-mute">Type your own numbers to guess whether you qualify. This is never accepted as proof and is not sent anywhere.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {metrics.map((m) => {
          const def = metricByKey(m)
          return def?.kind === 'boolean' ? null : (
            <label key={m} className="text-xs text-mute">
              {def?.label ?? m}
              <input type="number" min={0} className={`${inputCls} num mt-1`} value={vals[m] ?? ''} onChange={(e) => setVals({ ...vals, [m]: e.target.value })} />
            </label>
          )
        })}
      </div>
      {answered && (
        <p className={clsx('mt-3 text-sm font-medium', evalPolicy(c.policy, facts) ? 'text-mint' : 'text-rose')}>
          {evalPolicy(c.policy, facts) ? 'Your estimate would likely meet the policy.' : 'Your estimate would not meet the policy.'} <span className="text-mute">(estimate only)</span>
        </p>
      )}
    </div>
  )
}

export function DemoFlow({ c }: { c: Campaign }) {
  const settings = useStore((s) => s.settings)
  const sources = useStore((s) => s.demo.sources)
  const apps = useStore((s) => s.demo.applications)
  const profile = DEMO_PROFILES.find((p) => p.id === settings.demoProfile) ?? DEMO_PROFILES[0]
  const existing = apps.find((a) => a.campaignId === c.id && a.applicant === `demo-you-${profile.id}`)

  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [consent, setConsent] = useState(false)
  const [att, setAtt] = useState<{ id: string; verified: boolean } | null>(null)
  const [proof, setProof] = useState<{ id: string; eligible: boolean; verified: boolean } | null>(null)
  const [submitted, setSubmitted] = useState<Application | null>(null)
  const alive = useRef(true)
  useEffect(() => () => void (alive.current = false), [])

  const sourceId = c.sources[0]
  const src = sourceById(sourceId)
  const connected = sources.find((s) => s.sourceId === sourceId)
  const facts = profile.facts
  const eligible = evalPolicy(c.policy, facts)

  const level: TrustLevel | undefined = proof?.verified ? 'dvc-proven' : att?.verified ? 'attested' : connected && step >= 3 ? 'authenticated' : undefined
  const maxStep = submitted ? STEPS.length : step

  const run = async (fn: () => void, ms = 900) => {
    setBusy(true)
    await wait(ms)
    if (!alive.current) return
    fn()
    setBusy(false)
  }

  const submit = () => {
    if (!proof || !att) return
    const a: Application = {
      id: `demo-app-${nowMs().toString(36)}`,
      campaignId: c.id,
      applicant: `demo-you-${profile.id}`,
      applicantLabel: `${profile.label}`,
      status: c.selection === 'Organizer review' ? 'Eligible' : 'Claimable',
      trust: 'dvc-proven',
      eligible: proof.eligible,
      policyVersion: c.policy.version,
      disclosed: discloseFor(c, facts),
      proofId: proof.id,
      attestationId: att.id,
      submittedAt: nowMs(),
      synthetic: true,
    }
    const p: ProofRecord = {
      id: proof.id,
      campaignId: c.id,
      applicationId: a.id,
      program: 'demo-program: eligibility-policy-eval (synthetic)',
      policyVersion: c.policy.version,
      attestation: { id: att.id, status: 'Verified', verifiedAt: nowMs() },
      dvc: { status: 'Verified', verifiedAt: nowMs(), publicOutput: `eligible=${proof.eligible}` },
      createdAt: nowMs(),
      synthetic: true,
    }
    actions.addDemoApplication(a, p)
    setSubmitted(a)
    toast.success('Application submitted in Demo Mode.')
  }

  if (existing && !submitted) {
    return (
      <div className="card p-6">
        <Badge tone="amber">Demo</Badge>
        <h2 className="mt-3 text-lg font-semibold">You already applied with this demo profile</h2>
        <p className="mt-1 text-sm text-mute">Status: {existing.status}. Switch demo profile in Settings to try the other path, or reset demo data.</p>
        <div className="mt-4 flex gap-2">
          <Link to="/applicant"><Button variant="primary">Open applicant dashboard</Button></Link>
          <Link to="/settings"><Button>Settings</Button></Link>
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <ol className="card h-fit space-y-1 p-3" aria-label="Verification steps">
        {STEPS.map((s, i) => {
          const done = i < maxStep
          return (
            <li key={s} className={clsx('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm', i === step && !submitted ? 'bg-violet/15 text-lav' : done ? 'text-ink' : 'text-mute')}>
              <span className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px]', done ? 'border-mint/40 bg-mint/15 text-mint' : 'border-line')}>
                {done ? <Check size={13} /> : i > step ? <Lock size={11} /> : i + 1}
              </span>
              {s}
            </li>
          )
        })}
      </ol>

      <div className="space-y-5">
        <div className="card p-6 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <Badge tone="amber">Demo, simulated</Badge>
            <Badge tone="neutral">{profile.label}</Badge>
          </div>

          {step === 0 && !submitted && (
            <div>
              <h2 className="text-lg font-semibold">Review requirements</h2>
              <p className="mb-4 mt-1 text-sm text-mute">To qualify, all of this must be proven for <strong className="text-ink">{c.title}</strong>.</p>
              <PolicyView policy={c.policy} />
              <SelfEstimate c={c} />
              <Button className="mt-6" variant="primary" onClick={() => setStep(1)}>Continue <ChevronRight size={16} /></Button>
            </div>
          )}

          {step === 1 && !submitted && (
            <div>
              <h2 className="text-lg font-semibold">Review disclosure</h2>
              <p className="mt-2"><Badge tone="violet">{DISCLOSURE_LABEL[c.disclosure]}</Badge></p>
              <p className="mt-3 text-sm text-mute">{describeDisclosure(c)}</p>
              <div className="mt-4 rounded-xl border border-line bg-panel p-4">
                <p className="label-caps mb-2">What the organizer would see for this demo profile</p>
                <ul className="space-y-1 text-sm">
                  <li className="flex justify-between"><span className="text-mute">Eligibility result</span><Mono>{eligible ? 'eligible = true' : 'eligible = false'}</Mono></li>
                  {Object.entries(discloseFor(c, facts)).map(([k, v]) => (
                    <li key={k} className="flex justify-between"><span className="text-mute">{metricByKey(k)?.label ?? k}</span><Mono>{String(v)}</Mono></li>
                  ))}
                </ul>
              </div>
              <label className="mt-5 flex min-h-11 cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" className="mt-1 accent-violet" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>I understand that only the items above are shared with the organizer.</span>
              </label>
              <Button className="mt-5" variant="primary" disabled={!consent} onClick={() => setStep(2)}>Continue <ChevronRight size={16} /></Button>
            </div>
          )}

          {step === 2 && !submitted && (
            <div>
              <h2 className="text-lg font-semibold">Connect {src?.name ?? 'data source'}</h2>
              <p className="mt-2 text-sm text-mute">In Live Mode you would sign in at the source inside a zkTLS session. In Demo Mode this connects a synthetic account: <strong className="text-ink">{profile.label}</strong>. {profile.blurb}.</p>
              {src && src.support !== 'supported' && <p className="mt-3 text-sm text-amber">{src.name} is {src.support === 'demo-only' ? 'a demo-only source' : 'not yet available'}. This walkthrough uses synthetic values.</p>}
              <Button
                className="mt-5"
                variant="primary"
                loading={busy}
                onClick={() =>
                  void run(() => {
                    actions.connectDemoSource({ sourceId, handle: profile.label, connectedAt: nowMs(), synthetic: true })
                    setStep(3)
                  }, 700)
                }
              >
                Connect synthetic {src?.name ?? 'source'}
              </Button>
            </div>
          )}

          {step === 3 && !submitted && (
            <div>
              <h2 className="text-lg font-semibold">Generate Primus attestation</h2>
              <p className="mt-2 text-sm text-mute">A real attestation would be produced by Primus zkTLS from your authenticated session. Here a placeholder attestation record is created. It is not cryptographic.</p>
              <Button className="mt-5" variant="primary" loading={busy} onClick={() => void run(() => { setAtt({ id: `demo-att-${demoHex(`${c.id}${profile.id}${nowMs()}`, 12)}`, verified: false }); setStep(4) })}>
                Generate simulated attestation
              </Button>
            </div>
          )}

          {step === 4 && att && !submitted && (
            <div>
              <h2 className="text-lg font-semibold">Verify attestation</h2>
              <p className="mt-2 text-sm text-mute">The verifier would check the attestation signature and that it matches the campaign template.</p>
              <p className="mt-3 text-sm">Attestation ID: <Mono className="text-lav">{att.id}</Mono></p>
              <Button className="mt-5" variant="primary" loading={busy} onClick={() => void run(() => { setAtt({ ...att, verified: true }); setStep(5) })}>
                Verify (simulated)
              </Button>
            </div>
          )}

          {step === 5 && !submitted && (
            <div>
              <h2 className="text-lg font-semibold">Generate DVC proof</h2>
              <p className="mt-2 text-sm text-mute">DVC would evaluate the policy over the attested data and return only the result. Here the policy is evaluated locally on synthetic values. <strong className="text-amber">This is local computation, not DVC-proven.</strong></p>
              <Button
                className="mt-5"
                variant="primary"
                loading={busy}
                onClick={() => void run(() => { setProof({ id: `demo-dvc-${demoHex(`${c.id}${profile.id}${nowMs()}`, 12)}`, eligible, verified: false }); setStep(6) }, 1100)}
              >
                Run simulated proof
              </Button>
            </div>
          )}

          {step === 6 && proof && !submitted && (
            <div>
              <h2 className="text-lg font-semibold">Verify proof</h2>
              <p className="mt-2 text-sm">Proof ID: <Mono className="text-lav">{proof.id}</Mono></p>
              <p className="mt-1 text-sm">Public output: <Mono>eligible = {String(proof.eligible)}</Mono></p>
              <Button className="mt-5" variant="primary" loading={busy} onClick={() => void run(() => { setProof({ ...proof, verified: true }); setStep(7) })}>
                Verify (simulated)
              </Button>
            </div>
          )}

          {step === 7 && proof && !submitted && (
            <div>
              <h2 className="text-lg font-semibold">Submit application</h2>
              {proof.eligible ? (
                <>
                  <p className="mt-2 text-sm text-mute">Your simulated result is eligible. Submitting shares only what you reviewed in the disclosure step.</p>
                  <Button className="mt-5" variant="primary" onClick={submit}>Submit application</Button>
                </>
              ) : (
                <>
                  <p className="mt-2 text-sm text-rose">This synthetic profile does not meet the policy, so the application cannot be submitted.</p>
                  <div className="mt-4"><PolicyView policy={c.policy} facts={facts} /></div>
                  <div className="mt-5 flex gap-2">
                    <Link to="/settings"><Button>Try the other demo profile</Button></Link>
                    <Link to="/grants"><Button variant="ghost">Browse other grants</Button></Link>
                  </div>
                </>
              )}
            </div>
          )}

          {submitted && (
            <div>
              <h2 className="text-lg font-semibold text-mint">Application submitted (Demo)</h2>
              <p className="mt-2 text-sm text-mute">
                {submitted.status === 'Claimable' ? 'This campaign is first-come, first-served, so your simulated reward is claimable from the applicant dashboard.' : 'The organizer will review your verified result.'}
              </p>
              <div className="mt-5 flex gap-2">
                <Link to="/applicant"><Button variant="primary">Open applicant dashboard</Button></Link>
                <Link to={`/proofs/${submitted.proofId}`}><Button>View proof</Button></Link>
              </div>
            </div>
          )}
        </div>

        <div>
          <p className="label-caps mb-3">Evidence level reached</p>
          <TrustLadder reached={level} simulated compact />
        </div>
        {!level && <p className="flex items-center gap-2 text-xs text-mute"><Circle size={10} /> Nothing authenticated yet. Only a self-reported estimate is possible.</p>}
        {busy && <p className="flex items-center gap-2 text-xs text-mute"><Loader2 size={13} className="animate-spin" /> Simulating step…</p>}
      </div>
    </div>
  )
}

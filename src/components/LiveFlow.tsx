import { useState } from 'react'
import { useAccount } from 'wagmi'
import { AlertTriangle, Check, CircleSlash, Loader2, PlugZap, ShieldCheck, X } from 'lucide-react'
import { clsx } from 'clsx'
import { LiveBlocked } from './LiveGate'
import { PolicyView } from './PolicyView'
import { TrustLadder } from './TrustLadder'
import { Badge, Button, Mono } from './ui'
import { describeDisclosure, DISCLOSURE_LABEL } from '@/lib/disclosure'
import { dateTime, short } from '@/lib/format'
import { useCapabilities, useExtensionPresent } from '@/lib/hooks'
import { conditionsOf } from '@/lib/policy'
import { requestAttestation, toFailure, verifyOnServer, type AttestPhase, type PrimusFailure } from '@/lib/primus'
import { isLiveMetric, metricByKey } from '@/lib/sources'
import type { Campaign } from '@/lib/types'
import type { AttestationData, VerifyResponse } from '@/lib/verifier-types'

type Att = { state: 'idle' } | { state: 'working'; phase: AttestPhase } | { state: 'received'; data: AttestationData } | { state: 'failed'; failure: PrimusFailure }
type Ver = { state: 'idle' } | { state: 'verifying' } | { state: 'done'; result: VerifyResponse } | { state: 'error'; message: string }

const PHASE_TEXT: Record<AttestPhase, string> = {
  initializing: 'Attestation requested: initializing the Primus SDK and detecting the extension…',
  signing: 'Attestation requested: the verifier is signing the request with the app secret…',
  waiting: 'Attestation requested: complete the GitHub sign-in in the Primus Extension window. Waiting for the attestation…',
}

const FAILURE_TITLE: Record<PrimusFailure['kind'], string> = {
  'extension-missing': 'Primus Extension not found',
  cancelled: 'Attestation cancelled',
  timeout: 'Attestation timed out',
  config: 'Configuration problem',
  'in-progress': 'An attestation is already running',
  failed: 'Attestation failed',
}

function Section({ n, title, children, locked }: { n: number; title: string; children: React.ReactNode; locked?: boolean }) {
  return (
    <section className={clsx('card p-6', locked && 'opacity-70')}>
      <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold">
        <span className="grid h-7 w-7 place-items-center rounded-full border border-line text-xs">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}

export function LiveFlow({ c }: { c: Campaign }) {
  const { address } = useAccount()
  const extension = useExtensionPresent()
  const { blockers } = useCapabilities()
  const [att, setAtt] = useState<Att>({ state: 'idle' })
  const [ver, setVer] = useState<Ver>({ state: 'idle' })

  const blocked = blockers('gatesApply')
  const metrics = [...new Set(conditionsOf(c.policy.root).map((x) => x.metric))]
  const unverifiable = metrics.filter((m) => !isLiveMetric(m))
  const working = att.state === 'working'

  const start = async () => {
    if (!address) return
    setVer({ state: 'idle' })
    setAtt({ state: 'working', phase: 'initializing' })
    try {
      const data = await requestAttestation(address, (phase) => setAtt({ state: 'working', phase }))
      setAtt({ state: 'received', data })
    } catch (e) {
      setAtt({ state: 'failed', failure: toFailure(e) })
    }
  }

  const verify = async () => {
    if (att.state !== 'received' || !address || c.chainId === undefined) return
    setVer({ state: 'verifying' })
    try {
      const result = await verifyOnServer({ attestation: att.data, recipient: address, campaign: { chainId: c.chainId, policy: c.policy } })
      setVer({ state: 'done', result })
    } catch (e) {
      setVer({ state: 'error', message: (e as Error).message })
    }
  }

  const verified = ver.state === 'done' && ver.result.ok

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="cyan">Live, Arc Testnet</Badge>
        <Badge tone="neutral">Real attestation, nothing simulated</Badge>
      </div>

      <LiveBlocked gate="gatesApply" title="Some Live requirements are not met" />

      <div className="grid gap-5 lg:grid-cols-2">
        <Section n={1} title="Requirements">
          <PolicyView policy={c.policy} />
          {unverifiable.length > 0 && (
            <p className="mt-4 flex gap-2 rounded-xl border border-amber/30 bg-amber/5 px-3.5 py-3 text-xs leading-relaxed text-mute">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber" />
              <span>
                The Live verifier cannot check: {unverifiable.map((m) => metricByKey(m)?.label ?? m).join(', ')}. Eligibility for this campaign will be reported as cannot be evaluated.
              </span>
            </p>
          )}
        </Section>
        <Section n={2} title="Disclosure">
          <Badge tone="violet">{DISCLOSURE_LABEL[c.disclosure]}</Badge>
          <p className="mt-3 text-sm text-mute">{describeDisclosure(c)}</p>
          <p className="mt-3 text-xs text-mute">The verifier sees your attested GitHub username and public profile facts. The campaign organizer only sees what is listed above.</p>
        </Section>
      </div>

      <Section n={3} title="Generate a Primus attestation">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className={clsx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium', extension ? 'border-mint/30 bg-mint/10 text-mint' : 'border-rose/30 bg-rose/10 text-rose')}>
            <PlugZap size={13} /> {extension ? 'Primus Extension detected' : 'Primus Extension not detected'}
          </span>
        </div>
        {!extension && (
          <p className="mb-4 rounded-xl border border-rose/30 bg-rose/5 px-4 py-3 text-sm text-mute">
            Install and enable the Primus Extension in a desktop Chrome-based browser, then reload this page. Live Mode will not simulate an attestation.
          </p>
        )}
        <Button variant="primary" onClick={() => void start()} disabled={blocked.length > 0 || working || !address} loading={working}>
          {att.state === 'received' ? 'Generate a new attestation' : 'Generate GitHub attestation'}
        </Button>
        {blocked.length > 0 && <p className="mt-2 text-xs text-mute">Disabled until the requirements listed above are ready.</p>}
        <div className="mt-4 space-y-3" aria-live="polite">
          {att.state === 'working' && (
            <p className="flex items-center gap-2 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-mute">
              <Loader2 size={15} className="animate-spin" /> {PHASE_TEXT[att.phase]}
            </p>
          )}
          {att.state === 'failed' && (
            <div role="alert" className="rounded-xl border border-rose/30 bg-rose/5 px-4 py-3 text-sm">
              <p className="flex items-center gap-2 font-medium text-rose"><X size={15} /> {FAILURE_TITLE[att.failure.kind]}</p>
              <p className="mt-1 text-mute">{att.failure.message}</p>
              {att.failure.code && <p className="mt-1 font-mono text-xs text-mute">Primus error code {att.failure.code}</p>}
            </div>
          )}
          {att.state === 'received' && (
            <div className="rounded-xl border border-mint/30 bg-mint/5 px-4 py-3 text-sm">
              <p className="flex items-center gap-2 font-medium text-mint"><Check size={15} /> Attestation received. Not verified yet.</p>
              <dl className="mt-2 space-y-1 text-xs text-mute">
                <div className="flex justify-between gap-3"><dt>Recipient</dt><dd><Mono>{short(att.data.recipient, 8, 6)}</Mono></dd></div>
                <div className="flex justify-between gap-3"><dt>Source</dt><dd><Mono>{(() => { try { return new URL(att.data.request.url).hostname } catch { return 'unknown' } })()}</Mono></dd></div>
                <div className="flex justify-between gap-3"><dt>Created</dt><dd>{dateTime(att.data.timestamp < 1e12 ? att.data.timestamp * 1000 : att.data.timestamp)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Attestors</dt><dd><Mono>{att.data.attestors.length}</Mono></dd></div>
              </dl>
            </div>
          )}
        </div>
      </Section>

      <Section n={4} title="Verify on the server" locked={att.state !== 'received'}>
        <p className="mb-4 text-sm text-mute">
          The server checks the attestor signature, that the attestation was issued to your wallet and is recent, that it came from GitHub, and that the policy matches the onchain commitment. It then reads your public GitHub profile for the attested username and evaluates the policy.
        </p>
        <Button variant="primary" onClick={() => void verify()} disabled={att.state !== 'received' || ver.state === 'verifying'} loading={ver.state === 'verifying'}>
          Verify attestation
        </Button>
        <div className="mt-4 space-y-4" aria-live="polite">
          {ver.state === 'error' && <p role="alert" className="rounded-xl border border-rose/30 bg-rose/5 px-4 py-3 text-sm text-rose">{ver.message}</p>}
          {ver.state === 'done' && (
            <>
              <ul className="space-y-1.5">
                {ver.result.checks.map((k) => (
                  <li key={k.id} className="flex items-start gap-2.5 text-sm">
                    <span className={clsx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full', k.passed ? 'bg-mint/15 text-mint' : 'bg-rose/15 text-rose')}>{k.passed ? <Check size={12} /> : <X size={12} />}</span>
                    <span><span className="font-medium">{k.label}.</span> <span className="text-mute">{k.detail}</span></span>
                  </li>
                ))}
              </ul>
              {!ver.result.ok && (
                <p role="alert" className="rounded-xl border border-rose/30 bg-rose/5 px-4 py-3 text-sm text-rose">Not verified: {ver.result.reason}</p>
              )}
            </>
          )}
        </div>
      </Section>

      {ver.state === 'done' && ver.result.ok && (
        <Section n={5} title="Result">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-mint/30 bg-mint/5 p-4">
              <p className="label-caps text-mint">Verified attestation</p>
              <p className="mt-1.5 font-medium">Yes</p>
              <p className="mt-1 text-xs text-mute">GitHub user <Mono>{ver.result.attestation.attestedUsername}</Mono> was attested by Primus.</p>
            </div>
            <div className={clsx('rounded-xl border p-4', ver.result.evaluation.eligible === true ? 'border-violet/40 bg-violet/10' : 'border-line bg-panel')}>
              <p className="label-caps">Locally evaluated eligibility</p>
              <p className="mt-1.5 font-medium">{ver.result.evaluation.eligible === null ? 'Cannot be evaluated' : ver.result.evaluation.eligible ? 'Eligible' : 'Not eligible'}</p>
              <p className="mt-1 text-xs text-mute">Computed by the verifier, deterministic, using public GitHub data that is not attested.</p>
            </div>
            <div className="rounded-xl border border-line bg-panel p-4">
              <p className="label-caps">DVC-proven eligibility</p>
              <p className="mt-1.5 flex items-center gap-1.5 font-medium text-mute"><CircleSlash size={15} /> Unavailable</p>
              <p className="mt-1 text-xs text-mute">DVC proof generation is not integrated.</p>
            </div>
          </div>
          <ul className="mt-5 space-y-1.5 rounded-xl border border-line bg-panel p-4 text-sm">
            <li className="flex justify-between gap-3"><span className="text-mute">Account age</span><Mono>{ver.result.github.accountAgeDays} days</Mono></li>
            <li className="flex justify-between gap-3"><span className="text-mute">Public repositories</span><Mono>{ver.result.github.publicRepos}</Mono></li>
            <li className="flex justify-between gap-3"><span className="text-mute">Policy hash</span><Mono>{short(ver.result.policy.hash, 10, 6)}</Mono></li>
            <li className="flex justify-between gap-3"><span className="text-mute">Campaign status</span><Mono>{ver.result.campaignStatus}</Mono></li>
          </ul>
          <ul className="mt-4 space-y-1 text-sm">
            {ver.result.evaluation.conditions.map((x) => (
              <li key={x.description} className="flex items-center gap-2">
                <span className={clsx('h-2 w-2 rounded-full', x.passed === null ? 'bg-mute' : x.passed ? 'bg-mint' : 'bg-rose')} />
                <span className="text-mute">{x.description}</span>
                <span className="ml-auto text-xs">{x.passed === null ? 'cannot check' : x.passed ? 'met' : 'not met'}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-mute">{ver.result.notice}</p>
        </Section>
      )}

      <Section n={verified ? 6 : 5} title="DVC proof and submission" locked>
        <p className="flex items-start gap-2 text-sm text-mute">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" />
          <span>Unavailable. DVC proof generation is not integrated, and the verifier only issues claim vouchers for DVC-proven eligibility. Submitting an application for settlement stays locked. Nothing is simulated.</span>
        </p>
        <Button className="mt-4" disabled>Submit application</Button>
      </Section>

      <div>
        <p className="label-caps mb-3">Evidence level reached</p>
        <TrustLadder reached={verified ? 'attested' : att.state === 'received' ? 'authenticated' : undefined} compact />
      </div>
    </div>
  )
}

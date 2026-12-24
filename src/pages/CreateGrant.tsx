import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAccount } from 'wagmi'
import { toast } from 'sonner'
import { Check, ChevronLeft, ChevronRight, Save, Sparkles } from 'lucide-react'
import { clsx } from 'clsx'
import { PolicyBuilder } from '@/components/PolicyBuilder'
import { PolicyView } from '@/components/PolicyView'
import { PublishPanel } from '@/components/PublishPanel'
import { Badge, Button, Field, PageHeader, inputCls } from '@/components/ui'
import { blankForm, campaignToForm, formToCampaign, mvpTemplate, stepErrors, rewardNumber, type Form } from '@/lib/draft'
import { DISCLOSURE_HELP, DISCLOSURE_LABEL } from '@/lib/disclosure'
import { policyHash } from '@/lib/policy'
import { METRICS, SOURCES, SUPPORT_LABEL, metricsForSources } from '@/lib/sources'
import { actions, getState, useStore } from '@/lib/store'
import { useMode } from '@/lib/hooks'
import { CAMPAIGN_STATUSES, CATEGORIES, type DisclosureMode } from '@/lib/types'
import { usd, short } from '@/lib/format'

const STEPS = ['Basics', 'Data sources', 'Eligibility policy', 'Disclosure', 'Funding', 'Review', 'Fund and publish']

export default function CreateGrant() {
  const [params] = useSearchParams()
  const { address } = useAccount()
  const settings = useStore((s) => s.settings)
  const drafts = useStore((s) => s.drafts)
  const mode = useMode()

  const [form, setForm] = useState<Form>(() => {
    const draftId = params.get('draft')
    const d = draftId ? getState().drafts.find((x) => x.id === draftId) : undefined
    if (d) return campaignToForm(d)
    return params.get('template') === 'oss' ? mvpTemplate(settings.organizerName, settings.defaultVerifier) : blankForm(settings.organizerName, settings.defaultVerifier)
  })
  const [step, setStep] = useState(0)
  const [showErrors, setShowErrors] = useState(false)

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))
  const errors = useMemo(() => stepErrors(step, form), [step, form])
  const allErrors = useMemo(() => [0, 1, 2, 3, 4].flatMap((s) => stepErrors(s, form)), [form])
  const reward = rewardNumber(form.reward)
  const budget = reward * Number(form.maxRecipients)
  const validBudget = Number.isFinite(budget)

  const next = () => {
    if (errors.length) return setShowErrors(true)
    setShowErrors(false)
    setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }
  const saveDraft = () => {
    if (form.title.trim().length < 1) return toast.error('Add a title before saving a draft.')
    const d = formToCampaign({ ...form, reward: Number.isFinite(reward) ? form.reward : '0', maxRecipients: form.maxRecipients || '1' }, 'Draft', mode)
    actions.saveDraft(d)
    toast.success('Draft saved in this browser.')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Create a grant"
        title="Build a campaign with a verifiable policy"
        subtitle="Define who qualifies, what the organizer may see, and fund the escrow. Applicants prove the result, not the data."
        actions={
          <>
            <Button onClick={() => setForm(mvpTemplate(settings.organizerName, settings.defaultVerifier))}>
              <Sparkles size={15} /> Use Open Source Builder template
            </Button>
            <Button variant="ghost" onClick={saveDraft}>
              <Save size={15} /> Save draft
            </Button>
          </>
        }
      />
      {drafts.length > 0 && !params.get('draft') && <p className="mb-4 text-sm text-mute">You have {drafts.length} saved draft{drafts.length > 1 ? 's' : ''} in the Organizer dashboard.</p>}

      <ol className="mb-8 flex gap-1.5 overflow-x-auto pb-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="min-w-fit">
            <button
              onClick={() => (i <= step ? setStep(i) : undefined)}
              disabled={i > step}
              aria-current={i === step ? 'step' : undefined}
              className={clsx(
                'flex min-h-10 items-center gap-2 rounded-xl border px-3 text-[13px] font-medium transition',
                i === step ? 'border-violet bg-violet/15 text-lav' : i < step ? 'border-line bg-card text-ink' : 'border-line bg-panel text-mute opacity-60',
              )}
            >
              <span className={clsx('grid h-5 w-5 place-items-center rounded-full text-[11px]', i < step ? 'bg-mint/20 text-mint' : 'bg-white/10')}>{i < step ? <Check size={12} /> : i + 1}</span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="card p-6 sm:p-8">
          {step === 0 && (
            <div className="grid gap-5">
              <Field label="Grant title" htmlFor="title">
                <input id="title" className={inputCls} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Open Source Builder Grant" />
              </Field>
              <Field label="Organizer name" htmlFor="org">
                <input id="org" className={inputCls} value={form.organizer} onChange={(e) => set('organizer', e.target.value)} />
              </Field>
              <Field label="One-line summary" htmlFor="sum" hint="Shown on marketplace cards.">
                <input id="sum" className={inputCls} value={form.summary} onChange={(e) => set('summary', e.target.value)} />
              </Field>
              <Field label="Description" htmlFor="desc" hint="Describe the purpose and who it is for. Do not include private information.">
                <textarea id="desc" rows={5} className={`${inputCls} py-3`} value={form.description} onChange={(e) => set('description', e.target.value)} />
              </Field>
              <Field label="Category" htmlFor="cat">
                <select id="cat" className={inputCls} value={form.category} onChange={(e) => set('category', e.target.value as Form['category'])}>
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
            </div>
          )}

          {step === 1 && (
            <div>
              <h2 className="text-lg font-semibold">Approved data sources</h2>
              <p className="mb-5 mt-1 text-sm text-mute">Applicants may only prove eligibility using these sources.</p>
              <ul className="grid gap-3 sm:grid-cols-2">
                {SOURCES.map((s) => {
                  const on = form.sources.includes(s.id)
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => set('sources', on ? form.sources.filter((x) => x !== s.id) : [...form.sources, s.id])}
                        className={clsx('w-full rounded-xl border p-4 text-left transition', on ? 'border-violet bg-violet/10' : 'border-line bg-panel hover:border-violet/50')}
                      >
                        <span className="flex items-center justify-between">
                          <span className="font-medium">{s.name}</span>
                          <Badge tone={s.support === 'supported' ? 'mint' : s.support === 'demo-only' ? 'amber' : 'neutral'}>{SUPPORT_LABEL[s.support]}</Badge>
                        </span>
                        <span className="mt-1.5 block text-[13px] text-mute">{s.description}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <Field label="Verification type" htmlFor="ver">
                  <select id="ver" className={inputCls} value={form.verification} onChange={(e) => set('verification', e.target.value as Form['verification'])}>
                    <option>zkTLS + DVC</option>
                    <option>zkTLS only</option>
                  </select>
                </Field>
                <Field label="Selection mechanism" htmlFor="sel">
                  <select id="sel" className={inputCls} value={form.selection} onChange={(e) => set('selection', e.target.value as Form['selection'])}>
                    <option>First-come, first-served</option>
                    <option>Organizer review</option>
                  </select>
                </Field>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="text-lg font-semibold">Eligibility policy</h2>
              <p className="mb-5 mt-1 text-sm text-mute">Combine conditions with AND / OR. Supported comparisons: gte, lte, eq. A previous claim is blocked by the escrow, not by a condition.</p>
              <PolicyBuilder policy={form.policy} sources={form.sources} onChange={(p) => set('policy', p)} />
              <div className="mt-5 rounded-xl border border-line bg-panel p-4">
                <p className="label-caps mb-2">Policy commitment (v{form.policy.version})</p>
                <p className="break-all font-mono text-xs text-lav">{policyHash(form.policy)}</p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="text-lg font-semibold">Disclosure mode</h2>
              <p className="mb-5 mt-1 text-sm text-mute">Choose what the organizer may see. Applicants see this before they start.</p>
              <div className="grid gap-3">
                {(Object.keys(DISCLOSURE_LABEL) as DisclosureMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={form.disclosure === m}
                    onClick={() => set('disclosure', m)}
                    className={clsx('rounded-xl border p-4 text-left transition', form.disclosure === m ? 'border-violet bg-violet/10' : 'border-line bg-panel hover:border-violet/50')}
                  >
                    <span className="font-medium">{DISCLOSURE_LABEL[m]}</span>
                    <span className="mt-1 block text-[13px] text-mute">{DISCLOSURE_HELP[m]}</span>
                  </button>
                ))}
              </div>
              {form.disclosure !== 'eligibility-only' && (
                <fieldset className="mt-6">
                  <legend className="mb-3 text-sm font-medium">Metrics to disclose</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {metricsForSources(form.sources).filter((m) => m.kind === 'number').map((m) => {
                      const on = form.disclosedMetrics.includes(m.key)
                      return (
                        <label key={m.key} className={clsx('flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 text-sm', on ? 'border-violet bg-violet/10' : 'border-line bg-panel')}>
                          <input type="checkbox" className="accent-violet" checked={on} onChange={() => set('disclosedMetrics', on ? form.disclosedMetrics.filter((k) => k !== m.key) : [...form.disclosedMetrics, m.key])} />
                          {m.label}
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="grid gap-5">
              <div>
                <h2 className="text-lg font-semibold">Funding model</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-violet bg-violet/10 p-4"><p className="font-medium">Fixed reward</p><p className="mt-1 text-[13px] text-mute">Every approved recipient receives the same USDC amount.</p></div>
                  {['Tiered reward', 'Matching pool'].map((n) => (
                    <div key={n} className="rounded-xl border border-line bg-panel p-4 opacity-55"><p className="font-medium">{n}</p><p className="mt-1 text-[13px] text-mute">Not available yet.</p></div>
                  ))}
                </div>
              </div>
              <div className="grid gap-5 sm:grid-cols-3">
                <Field label="Reward per recipient (USDC)" htmlFor="rw"><input id="rw" inputMode="decimal" className={`${inputCls} num`} value={form.reward} onChange={(e) => set('reward', e.target.value)} /></Field>
                <Field label="Max recipients" htmlFor="mr"><input id="mr" inputMode="numeric" className={`${inputCls} num`} value={form.maxRecipients} onChange={(e) => set('maxRecipients', e.target.value)} /></Field>
                <Field label="Deadline" htmlFor="dl"><input id="dl" type="date" className={inputCls} value={form.deadline} onChange={(e) => set('deadline', e.target.value)} /></Field>
              </div>
              <div className="rounded-xl border border-line bg-panel p-4">
                <p className="label-caps">Total budget (escrowed up front)</p>
                <p className="num mt-1 text-3xl font-semibold">{validBudget ? usd(budget, 6) : 'Enter valid amounts'}</p>
                <p className="mt-1 text-xs text-mute">Unused funds can be refunded to the organizer after the deadline or on cancellation.</p>
              </div>
              <Field label="Verifier address" htmlFor="vf" hint={mode === 'live' ? 'The address that signs claim vouchers. Leave empty to use your connected wallet. You are trusting this verifier.' : 'Used in Live Mode only.'}>
                <input id="vf" className={`${inputCls} font-mono`} value={form.verifier} onChange={(e) => set('verifier', e.target.value)} placeholder={address ?? '0x…'} />
              </Field>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold">Review</h2>
              {allErrors.length > 0 && (
                <ul className="list-disc space-y-1 rounded-xl border border-rose/30 bg-rose/5 p-4 pl-8 text-sm text-rose">{allErrors.map((e) => <li key={e}>{e}</li>)}</ul>
              )}
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                {[
                  ['Title', form.title], ['Organizer', form.organizer], ['Category', form.category],
                  ['Sources', form.sources.map((s) => SOURCES.find((x) => x.id === s)?.name).join(', ')],
                  ['Disclosure', DISCLOSURE_LABEL[form.disclosure]], ['Verification', form.verification],
                  ['Selection', form.selection], ['Reward', validBudget ? usd(reward, 6) : '-'],
                  ['Recipients', form.maxRecipients], ['Budget', validBudget ? usd(budget, 6) : '-'], ['Deadline', form.deadline],
                  ['Verifier', form.verifier ? short(form.verifier, 8, 6) : address ? `${short(address, 8, 6)} (connected wallet)` : 'Not set'],
                ].map(([k, v]) => (
                  <div key={k}><dt className="label-caps">{k}</dt><dd className="mt-1">{v || '-'}</dd></div>
                ))}
              </dl>
              <div><p className="label-caps mb-2">Policy</p><PolicyView policy={form.policy} /></div>
              {form.disclosedMetrics.length > 0 && form.disclosure !== 'eligibility-only' && (
                <p className="text-sm text-mute">Disclosed: {form.disclosedMetrics.map((k) => METRICS.find((m) => m.key === k)?.label ?? k).join(', ')}</p>
              )}
            </div>
          )}

          {step === 6 && (allErrors.length > 0 ? (
            <p className="rounded-xl border border-rose/30 bg-rose/5 p-4 text-sm text-rose">Fix the issues in the review step before publishing.</p>
          ) : <PublishPanel form={form} />)}

          {showErrors && errors.length > 0 && (
            <ul role="alert" className="mt-6 list-disc space-y-1 rounded-xl border border-rose/30 bg-rose/5 p-4 pl-8 text-sm text-rose">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
          )}

          <div className="mt-8 flex justify-between border-t border-line pt-5">
            <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}><ChevronLeft size={16} /> Back</Button>
            {step < STEPS.length - 1 && <Button variant="primary" onClick={next}>{step === 5 ? 'Continue to funding' : 'Next'} <ChevronRight size={16} /></Button>}
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          <div className="card p-5">
            <p className="label-caps">Lifecycle</p>
            <ol className="mt-3 space-y-2 text-sm">
              {CAMPAIGN_STATUSES.map((s) => (
                <li key={s} className="flex items-center gap-2 text-mute"><span className="h-1.5 w-1.5 rounded-full bg-lav/70" />{s}</li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-mute">A new campaign starts as Draft, becomes Awaiting funding once created, and Active once the escrow is funded.</p>
          </div>
          <div className="card p-5">
            <p className="label-caps">Live preview</p>
            <p className="mt-2 font-semibold">{form.title || 'Untitled grant'}</p>
            <p className="mt-1 text-sm text-mute">{validBudget ? `${usd(reward, 6)} x ${form.maxRecipients} recipients` : 'Set reward and recipients'}</p>
          </div>
        </aside>
      </div>
    </div>
  )
}

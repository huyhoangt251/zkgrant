import { Check, FileSignature, KeyRound, PenLine, ShieldCheck } from 'lucide-react'
import { clsx } from 'clsx'
import type { TrustLevel } from '@/lib/types'

export const TRUST_META: { id: TrustLevel; title: string; body: string; icon: typeof Check }[] = [
  {
    id: 'self-reported',
    title: 'Self-reported estimate',
    body: 'A number you typed in. Useful for a quick guess, never accepted as proof.',
    icon: PenLine,
  },
  {
    id: 'authenticated',
    title: 'Authenticated data',
    body: 'Data fetched from the source inside a session you control. Not yet checked by anyone else.',
    icon: KeyRound,
  },
  {
    id: 'attested',
    title: 'Verified attestation',
    body: 'A zkTLS attestation that the data came from the real source, checked by the verifier.',
    icon: FileSignature,
  },
  {
    id: 'dvc-proven',
    title: 'DVC-proven eligibility',
    body: 'A verifiable computation proof that the policy ran correctly over attested data. Only the result and permitted disclosures leave the proof.',
    icon: ShieldCheck,
  },
]

export const trustTitle = (t: TrustLevel) => TRUST_META.find((m) => m.id === t)?.title ?? t

export function TrustLadder({ reached, simulated, compact }: { reached?: TrustLevel; simulated?: boolean; compact?: boolean }) {
  const idx = reached ? TRUST_META.findIndex((m) => m.id === reached) : -1
  return (
    <ol className={clsx('grid gap-3', compact ? 'sm:grid-cols-4' : 'md:grid-cols-2 xl:grid-cols-4')}>
      {TRUST_META.map((m, i) => {
        const done = i <= idx
        const Icon = m.icon
        return (
          <li key={m.id} className={clsx('rounded-xl border p-4 transition', done ? 'border-violet/50 bg-violet/10' : 'border-line bg-panel')}>
            <div className="flex items-center justify-between">
              <span className={clsx('grid h-8 w-8 place-items-center rounded-lg', done ? 'bg-violet text-white' : 'bg-white/5 text-mute')}>
                {done ? <Check size={16} /> : <Icon size={16} />}
              </span>
              <span className="label-caps">Level {i + 1}</span>
            </div>
            <p className="mt-3 text-sm font-semibold">{m.title}</p>
            {!compact && <p className="mt-1 text-xs leading-relaxed text-mute">{m.body}</p>}
            {done && simulated && <p className="mt-2 text-[11px] font-medium text-amber">Simulated in Demo Mode</p>}
          </li>
        )
      })}
    </ol>
  )
}

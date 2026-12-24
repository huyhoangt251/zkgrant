import { Check, CircleDashed, X } from 'lucide-react'
import { clsx } from 'clsx'
import { useCapabilities, type Capability } from '@/lib/hooks'
import { actions } from '@/lib/store'
import { Button, Skeleton } from './ui'

function Row({ c }: { c: Capability }) {
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-panel p-3.5">
      <span
        className={clsx(
          'mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full',
          c.state === 'ready' && 'bg-mint/15 text-mint',
          c.state === 'unavailable' && 'bg-rose/15 text-rose',
          c.state === 'checking' && 'bg-white/5 text-mute',
        )}
      >
        {c.state === 'ready' ? <Check size={14} /> : c.state === 'unavailable' ? <X size={14} /> : <CircleDashed size={14} />}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {c.label}
          <span className={clsx('ml-2 text-[11px] font-semibold uppercase tracking-wider', c.state === 'ready' ? 'text-mint' : c.state === 'checking' ? 'text-mute' : 'text-rose')}>
            {c.state === 'ready' ? 'Ready' : c.state === 'checking' ? 'Checking' : 'Unavailable'}
          </span>
        </p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-mute">{c.reason}</p>
      </div>
    </li>
  )
}

export function CapabilityChecklist() {
  const { items, loading, refetch } = useCapabilities()
  return (
    <div>
      <ul className="grid gap-2.5 lg:grid-cols-2">{loading ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[74px]" />) : items.map((c) => <Row key={c.id} c={c} />)}</ul>
      <div className="mt-3">
        <Button size="sm" variant="ghost" onClick={() => void refetch()}>
          Re-check capabilities
        </Button>
      </div>
    </div>
  )
}

/** Shown in Live Mode when a feature cannot run. Lists exact blockers and never falls back to Demo. */
export function LiveBlocked({ gate, title, children }: { gate: 'gatesApply' | 'gatesEscrow' | 'gatesSubmit'; title: string; children?: React.ReactNode }) {
  const { blockers, loading } = useCapabilities()
  const list = blockers(gate)
  if (loading || list.length === 0) return null
  return (
    <section className="rounded-2xl border border-rose/30 bg-rose/5 p-5" aria-live="polite">
      <h2 className="text-base font-semibold text-rose">{title}</h2>
      <p className="mt-1 text-sm text-mute">
        Live Mode never substitutes simulated results. These requirements are not met right now:
      </p>
      <ul className="mt-3 grid gap-2">
        {list.map((c) => (
          <Row key={c.id} c={c} />
        ))}
      </ul>
      {children}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => actions.setMode('demo')}>
          Switch to Demo Mode (synthetic)
        </Button>
      </div>
    </section>
  )
}

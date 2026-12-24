import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AlertTriangle, Check, Copy, Inbox } from 'lucide-react'
import { clsx } from 'clsx'
import type { CampaignStatus } from '@/lib/types'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

export function Button({
  variant = 'secondary',
  size = 'md',
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' && 'min-h-9 px-3 text-[13px]',
        size === 'md' && 'min-h-11 px-4 text-sm',
        size === 'lg' && 'min-h-12 px-6 text-[15px]',
        variant === 'primary' && 'bg-violet text-white shadow-glow hover:bg-violet-600',
        variant === 'secondary' && 'border border-line bg-card text-ink hover:border-violet/60 hover:bg-[#1d2240]',
        variant === 'ghost' && 'text-mute hover:bg-white/5 hover:text-ink',
        variant === 'danger' && 'border border-rose/40 bg-rose/10 text-rose hover:bg-rose/20',
        className,
      )}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />}
      {children}
    </button>
  )
}

type Tone = 'neutral' | 'violet' | 'cyan' | 'mint' | 'amber' | 'rose'
const TONES: Record<Tone, string> = {
  neutral: 'border-line bg-white/[0.03] text-mute',
  violet: 'border-violet/40 bg-violet/10 text-lav',
  cyan: 'border-cyan/30 bg-cyan/10 text-cyan',
  mint: 'border-mint/30 bg-mint/10 text-mint',
  amber: 'border-amber/30 bg-amber/10 text-amber',
  rose: 'border-rose/30 bg-rose/10 text-rose',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium', TONES[tone], className)}>
      {children}
    </span>
  )
}

const STATUS_TONE: Record<CampaignStatus, Tone> = {
  Draft: 'neutral',
  'Awaiting funding': 'amber',
  Active: 'mint',
  Paused: 'amber',
  'Under review': 'cyan',
  Completed: 'violet',
  Expired: 'neutral',
  Cancelled: 'rose',
}

export function StatusBadge({ status }: { status: CampaignStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {status}
    </Badge>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton', className)} aria-hidden />
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-panel text-mute">
        <Inbox size={20} />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="max-w-md text-sm text-mute text-pretty">{body}</p>
      {action}
    </div>
  )
}

export function ErrorState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose/30 bg-rose/5 p-5">
      <div className="flex items-center gap-2 font-medium text-rose">
        <AlertTriangle size={18} /> {title}
      </div>
      <p className="text-sm text-mute text-pretty">{body}</p>
      {action}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="label-caps mb-2 text-lav">{eyebrow}</p>}
        <h1 className="h-display text-3xl font-semibold sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-pretty text-mute">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx('font-mono text-[13px] tracking-tight', className)}>{children}</span>
}

export function CopyMono({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1400)
        })
      }}
      className="group inline-flex max-w-full items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-white/5"
      aria-label={`Copy ${label ?? 'value'}`}
    >
      <Mono className="truncate text-lav">{value}</Mono>
      {done ? <Check size={13} className="shrink-0 text-mint" /> : <Copy size={13} className="shrink-0 text-mute group-hover:text-ink" />}
    </button>
  )
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-mute">{hint}</p>}
      {error && <p className="text-xs text-rose">{error}</p>}
    </div>
  )
}

export const inputCls =
  'min-h-11 w-full rounded-xl border border-line bg-panel px-3.5 text-sm text-ink placeholder:text-mute/60 focus:border-violet focus:outline-none focus:ring-2 focus:ring-violet/30'

export function ProgressBar({ value, tone = 'violet' }: { value: number; tone?: 'violet' | 'mint' | 'cyan' }) {
  const color = tone === 'mint' ? 'bg-mint' : tone === 'cyan' ? 'bg-cyan' : 'bg-violet'
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className={clsx('h-full rounded-full', color)} style={{ width: `${value}%` }} />
    </div>
  )
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: 'mint' | 'cyan' | 'lav' }) {
  return (
    <div className="card-flat p-4">
      <p className="label-caps">{label}</p>
      <p className={clsx('num mt-1.5 text-2xl font-semibold tracking-tight', tone === 'mint' && 'text-mint', tone === 'cyan' && 'text-cyan', tone === 'lav' && 'text-lav')}>{value}</p>
      {sub && <p className="mt-1 text-xs text-mute">{sub}</p>}
    </div>
  )
}

export function Tabs<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="inline-flex gap-1 rounded-xl border border-line bg-panel p-1">
      {items.map((i) => (
        <button
          key={i.id}
          role="tab"
          aria-selected={value === i.id}
          onClick={() => onChange(i.id)}
          className={clsx('min-h-9 rounded-lg px-3.5 text-sm font-medium transition', value === i.id ? 'bg-violet/20 text-lav' : 'text-mute hover:text-ink')}
        >
          {i.label}
        </button>
      ))}
    </div>
  )
}

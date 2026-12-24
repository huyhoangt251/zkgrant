import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, ShieldCheck, Users } from 'lucide-react'
import { Badge, ProgressBar, StatusBadge } from './ui'
import { dateShort, pct, timeLeft, usd } from '@/lib/format'
import { SUPPORT_LABEL, sourceById } from '@/lib/sources'
import type { Campaign } from '@/lib/types'

export const budgetOf = (c: Campaign) => c.reward * c.maxRecipients
export const slotsLeft = (c: Campaign) => Math.max(0, c.maxRecipients - c.claimedCount)

export function SourceBadges({ ids }: { ids: string[] }) {
  return (
    <>
      {ids.map((id) => {
        const s = sourceById(id)
        if (!s) return null
        return (
          <Badge key={id} tone={s.support === 'supported' ? 'cyan' : s.support === 'demo-only' ? 'amber' : 'neutral'}>
            {s.name}
            {s.support !== 'supported' && ` · ${SUPPORT_LABEL[s.support]}`}
          </Badge>
        )
      })}
    </>
  )
}

export function CampaignCard({ c }: { c: Campaign }) {
  const budget = budgetOf(c)
  return (
    <Link
      to={`/grants/${c.id}`}
      className="card group flex flex-col gap-4 p-5 transition hover:-translate-y-0.5 hover:border-violet/60 hover:shadow-glow"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-caps text-lav">{c.category}</p>
          <h3 className="mt-1.5 text-lg font-semibold leading-snug tracking-tight">{c.title}</h3>
          <p className="mt-0.5 truncate text-[13px] text-mute">by {c.organizer}</p>
        </div>
        <ArrowUpRight size={18} className="mt-1 shrink-0 text-mute transition group-hover:text-lav" />
      </div>
      <p className="line-clamp-2 text-sm text-mute text-pretty">{c.summary}</p>
      <div className="flex flex-wrap gap-1.5">
        <StatusBadge status={c.status} />
        {c.mode === 'demo' && <Badge tone="amber">Demo</Badge>}
        <SourceBadges ids={c.sources} />
      </div>
      <dl className="grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
        <div>
          <dt className="label-caps">Reward</dt>
          <dd className="num mt-1 font-semibold">{usd(c.reward)}</dd>
        </div>
        <div>
          <dt className="label-caps">Budget</dt>
          <dd className="num mt-1 font-semibold">{usd(budget)}</dd>
        </div>
        <div>
          <dt className="label-caps">Slots left</dt>
          <dd className="num mt-1 font-semibold">
            {slotsLeft(c)}/{c.maxRecipients}
          </dd>
        </div>
      </dl>
      <div>
        <div className="mb-1.5 flex justify-between text-xs text-mute">
          <span>Escrow funded</span>
          <span className="num">{pct(c.funded, budget)}%</span>
        </div>
        <ProgressBar value={pct(c.funded, budget)} tone="cyan" />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
        <span className="inline-flex items-center gap-1">
          <ShieldCheck size={13} /> {c.verification}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock size={13} /> {dateShort(c.deadline)} · {timeLeft(c.deadline)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Users size={13} /> {c.selection}
        </span>
      </div>
    </Link>
  )
}

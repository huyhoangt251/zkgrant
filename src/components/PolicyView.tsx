import { Check, Minus, X } from 'lucide-react'
import { clsx } from 'clsx'
import { describeCondition, evalCondition, evalNode, type Facts } from '@/lib/policy'
import type { Group, Policy, PolicyNode } from '@/lib/types'

function Node({ n, facts, depth }: { n: PolicyNode; facts?: Facts; depth: number }) {
  if (n.type === 'condition') {
    const res = facts ? evalCondition(n, facts) : undefined
    return (
      <li className="flex items-start gap-2.5 py-1.5 text-sm">
        <span
          className={clsx(
            'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full',
            res === undefined && 'bg-white/5 text-mute',
            res === true && 'bg-mint/15 text-mint',
            res === false && 'bg-rose/15 text-rose',
          )}
          aria-label={res === undefined ? 'Required' : res ? 'Met' : 'Not met'}
        >
          {res === undefined ? <Minus size={12} /> : res ? <Check size={12} /> : <X size={12} />}
        </span>
        <span className="text-ink/90">{describeCondition(n)}</span>
      </li>
    )
  }
  return <GroupView g={n} facts={facts} depth={depth} />
}

function GroupView({ g, facts, depth }: { g: Group; facts?: Facts; depth: number }) {
  const res = facts ? evalNode(g, facts) : undefined
  return (
    <li className={clsx(depth > 0 && 'rounded-xl border border-line bg-bg/40 p-3')}>
      <div className="mb-1 flex items-center gap-2">
        <span className="rounded-md border border-violet/40 bg-violet/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-lav">{g.logic}</span>
        <span className="text-xs text-mute">{g.logic === 'AND' ? 'all of the following' : 'any one of the following'}</span>
        {res !== undefined && depth > 0 && <span className={clsx('ml-auto text-xs font-medium', res ? 'text-mint' : 'text-rose')}>{res ? 'Group met' : 'Group not met'}</span>}
      </div>
      <ul className="border-l border-line pl-3">
        {g.items.map((i) => (
          <Node key={i.id} n={i} facts={facts} depth={depth + 1} />
        ))}
      </ul>
    </li>
  )
}

export function PolicyView({ policy, facts }: { policy: Policy; facts?: Facts }) {
  return (
    <div>
      <ul>
        <GroupView g={policy.root} facts={facts} depth={0} />
      </ul>
      <p className="mt-2 text-xs text-mute">Policy version {policy.version}</p>
    </div>
  )
}

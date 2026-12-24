import { Plus, Trash2 } from 'lucide-react'
import { clsx } from 'clsx'
import { cond, group } from '@/lib/policy'
import { isLiveMetric, metricByKey, metricsForSources } from '@/lib/sources'
import type { Condition, Group, MetricDef, Op, Policy, PolicyNode } from '@/lib/types'
import { Button, inputCls } from './ui'

type Updater = (id: string, fn: (n: PolicyNode) => PolicyNode | null) => void

function mapNode(n: PolicyNode, id: string, fn: (n: PolicyNode) => PolicyNode | null): PolicyNode | null {
  if (n.id === id) return fn(n)
  if (n.type === 'group') {
    return { ...n, items: n.items.map((c) => mapNode(c, id, fn)).filter((c): c is PolicyNode => c !== null) }
  }
  return n
}

function ConditionRow({ c, metrics, update }: { c: Condition; metrics: MetricDef[]; update: Updater }) {
  const m = metricByKey(c.metric)
  const isBool = m?.kind === 'boolean'
  const set = (patch: Partial<Condition>) => update(c.id, (n) => (n.type === 'condition' ? { ...n, ...patch } : n))
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_96px_140px_44px]">
      <select
        aria-label="Metric"
        className={inputCls}
        value={c.metric}
        onChange={(e) => {
          const next = metricByKey(e.target.value)
          if (!next) return
          if (next.kind === 'boolean') set({ metric: next.key, op: 'eq', value: true })
          else set({ metric: next.key, op: c.op, value: typeof c.value === 'number' ? c.value : 1 })
        }}
      >
        {metrics.map((mm) => (
          <option key={mm.key} value={mm.key}>
            {mm.label}
            {isLiveMetric(mm.key) ? '' : ' (not verifiable in Live yet)'}
          </option>
        ))}
        {!metrics.some((mm) => mm.key === c.metric) && <option value={c.metric}>{c.metric}</option>}
      </select>
      <select aria-label="Operator" className={inputCls} value={c.op} disabled={isBool} onChange={(e) => set({ op: e.target.value as Op })}>
        <option value="gte">gte (&gt;=)</option>
        <option value="lte">lte (&lt;=)</option>
        <option value="eq">eq (=)</option>
      </select>
      {isBool ? (
        <select aria-label="Value" className={inputCls} value={String(c.value)} onChange={(e) => set({ value: e.target.value === 'true' })}>
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
      ) : (
        <input
          aria-label="Threshold"
          type="number"
          min={0}
          className={clsx(inputCls, 'num')}
          value={typeof c.value === 'number' ? c.value : 0}
          onChange={(e) => set({ value: Number(e.target.value) })}
        />
      )}
      <button type="button" aria-label="Remove condition" onClick={() => update(c.id, () => null)} className="grid min-h-11 place-items-center rounded-xl text-mute hover:bg-rose/10 hover:text-rose">
        <Trash2 size={16} />
      </button>
    </div>
  )
}

function GroupEditor({ g, depth, metrics, update }: { g: Group; depth: number; metrics: MetricDef[]; update: Updater }) {
  const defaultCond = () => {
    const m = metrics[0]
    return m ? cond(m.key, m.kind === 'boolean' ? 'eq' : 'gte', m.kind === 'boolean' ? true : 1) : null
  }
  return (
    <div className={clsx('rounded-xl border border-line p-3.5', depth === 0 ? 'bg-panel' : 'bg-bg/50')}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Group logic" className="inline-flex rounded-lg border border-line bg-card p-0.5">
          {(['AND', 'OR'] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={g.logic === l}
              onClick={() => update(g.id, (n) => (n.type === 'group' ? { ...n, logic: l } : n))}
              className={clsx('min-h-8 rounded-md px-3 font-mono text-xs font-semibold', g.logic === l ? 'bg-violet text-white' : 'text-mute hover:text-ink')}
            >
              {l}
            </button>
          ))}
        </div>
        <span className="text-xs text-mute">{g.logic === 'AND' ? 'Every item must be met' : 'At least one item must be met'}</span>
        {depth > 0 && (
          <button type="button" aria-label="Remove group" onClick={() => update(g.id, () => null)} className="ml-auto grid min-h-8 min-w-8 place-items-center rounded-lg text-mute hover:bg-rose/10 hover:text-rose">
            <Trash2 size={15} />
          </button>
        )}
      </div>
      <div className="space-y-2.5">
        {g.items.length === 0 && <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-mute">No conditions yet.</p>}
        {g.items.map((i) =>
          i.type === 'group' ? <GroupEditor key={i.id} g={i} depth={depth + 1} metrics={metrics} update={update} /> : <ConditionRow key={i.id} c={i} metrics={metrics} update={update} />,
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={metrics.length === 0}
          onClick={() => {
            const c = defaultCond()
            if (c) update(g.id, (n) => (n.type === 'group' ? { ...n, items: [...n.items, c] } : n))
          }}
        >
          <Plus size={14} /> Condition
        </Button>
        {depth < 1 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={metrics.length === 0}
            onClick={() => {
              const c = defaultCond()
              if (c) update(g.id, (n) => (n.type === 'group' ? { ...n, items: [...n.items, group('OR', [c])] } : n))
            }}
          >
            <Plus size={14} /> Nested group
          </Button>
        )}
      </div>
    </div>
  )
}

export function PolicyBuilder({ policy, sources, onChange }: { policy: Policy; sources: string[]; onChange: (p: Policy) => void }) {
  const metrics = metricsForSources(sources)
  const update: Updater = (id, fn) => {
    const root = mapNode(policy.root, id, fn)
    if (root && root.type === 'group') onChange({ ...policy, root })
  }
  return <GroupEditor g={policy.root} depth={0} metrics={metrics} update={update} />
}

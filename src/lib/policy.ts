import { keccak256, toBytes } from 'viem'
import { metricByKey } from './sources'
import type { Condition, Group, Op, Policy, PolicyNode } from './types'

let seq = 0
export const nid = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`

export const OP_LABEL: Record<Op, string> = { gte: '>=', lte: '<=', eq: '=' }
export const OP_WORDS: Record<Op, string> = { gte: 'at least', lte: 'at most', eq: 'equal to' }

export function emptyPolicy(): Policy {
  return { version: 1, root: { type: 'group', id: nid(), logic: 'AND', items: [] } }
}

export function cond(metric: string, op: Op, value: number | boolean): Condition {
  return { type: 'condition', id: nid(), metric, op, value }
}

export function group(logic: 'AND' | 'OR', items: PolicyNode[]): Group {
  return { type: 'group', id: nid(), logic, items }
}

/** MVP policy for the Open Source Builder Grant. The activity threshold uses public repositories, which the Live verifier can check. "No previous claim" is enforced by the escrow nullifier, not by a data field. */
export function openSourcePolicy(): Policy {
  return {
    version: 1,
    root: group('AND', [
      cond('github.authenticated', 'eq', true),
      cond('github.account_age_days', 'gte', 365),
      cond('github.public_repos', 'gte', 3),
    ]),
  }
}

export type Facts = Record<string, number | boolean | undefined>

export function evalCondition(c: Condition, facts: Facts): boolean {
  const v = facts[c.metric]
  if (v === undefined) return false
  if (typeof c.value === 'boolean') return v === c.value
  if (typeof v !== 'number') return false
  if (c.op === 'gte') return v >= c.value
  if (c.op === 'lte') return v <= c.value
  return v === c.value
}

export function evalNode(n: PolicyNode, facts: Facts): boolean {
  if (n.type === 'condition') return evalCondition(n, facts)
  if (n.items.length === 0) return false
  return n.logic === 'AND' ? n.items.every((i) => evalNode(i, facts)) : n.items.some((i) => evalNode(i, facts))
}

export const evalPolicy = (p: Policy, facts: Facts) => evalNode(p.root, facts)

export function conditionsOf(n: PolicyNode): Condition[] {
  return n.type === 'condition' ? [n] : n.items.flatMap(conditionsOf)
}

export function describeCondition(c: Condition): string {
  const m = metricByKey(c.metric)
  const label = m?.label ?? c.metric
  if (typeof c.value === 'boolean') return `${label}: ${c.value ? 'yes' : 'no'}`
  return `${label} ${OP_LABEL[c.op]} ${c.value.toLocaleString('en-US')}${m?.unit ? ` ${m.unit}` : ''}`
}

export function validatePolicy(p: Policy): string[] {
  const errs: string[] = []
  const walk = (n: PolicyNode) => {
    if (n.type === 'group') {
      if (n.items.length === 0) errs.push('Every group needs at least one condition.')
      n.items.forEach(walk)
    } else {
      if (!n.metric) errs.push('Each condition needs a metric.')
      if (typeof n.value === 'number' && (!Number.isFinite(n.value) || n.value < 0)) errs.push('Thresholds must be non-negative numbers.')
    }
  }
  walk(p.root)
  if (p.root.items.length === 0) errs.push('Add at least one eligibility condition.')
  return [...new Set(errs)]
}

function canonical(n: PolicyNode): unknown {
  if (n.type === 'condition') return [n.metric, n.op, n.value]
  return [n.logic, n.items.map(canonical)]
}

/** keccak256 over a canonical encoding of the policy. This is the policy commitment used by the escrow contract. */
export function policyHash(p: Policy): `0x${string}` {
  return keccak256(toBytes(JSON.stringify({ v: p.version, r: canonical(p.root) })))
}

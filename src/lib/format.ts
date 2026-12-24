export const usd = (n: number, max = 2) =>
  `${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: max })} USDC`

export const num = (n: number) => n.toLocaleString('en-US')

export const short = (s: string, head = 6, tail = 4) =>
  s.length <= head + tail + 3 ? s : `${s.slice(0, head)}…${s.slice(-tail)}`

export const dateShort = (ms: number) =>
  new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export const dateTime = (ms: number) =>
  new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function timeLeft(deadline: number, now = Date.now()): string {
  const diff = deadline - now
  if (diff <= 0) return 'Ended'
  const days = Math.floor(diff / 86_400_000)
  if (days >= 1) return `${days}d left`
  const hours = Math.floor(diff / 3_600_000)
  if (hours >= 1) return `${hours}h left`
  return `${Math.max(1, Math.floor(diff / 60_000))}m left`
}

export function pct(part: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(100, Math.round((part / total) * 100))
}

/** Deterministic pseudo-hex used ONLY for clearly prefixed demo identifiers. Not a cryptographic hash. */
export function demoHex(seed: string, len = 10): string {
  let h = 2166136261
  let out = ''
  for (let i = 0; out.length < len; i++) {
    h ^= seed.charCodeAt(i % seed.length) + i
    h = Math.imul(h, 16777619)
    out += (h >>> 0).toString(16).padStart(8, '0')
  }
  return out.slice(0, len)
}

const BOUNDS = [0, 10, 50, 100, 250, 500, 1000, 2500, 5000]
export function bandOf(n: number): string {
  let lo = 0
  for (const b of BOUNDS) if (n >= b) lo = b
  const idx = BOUNDS.indexOf(lo)
  const hi = BOUNDS[idx + 1]
  return hi === undefined ? `${lo.toLocaleString('en-US')}+` : `${lo.toLocaleString('en-US')} to ${(hi - 1).toLocaleString('en-US')}`
}

/** Wrapper so event handlers can read the clock without tripping render-purity lint. */
export const nowMs = () => Date.now()

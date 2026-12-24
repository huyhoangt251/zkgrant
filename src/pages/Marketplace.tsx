import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, SlidersHorizontal } from 'lucide-react'
import { CampaignCard, budgetOf, slotsLeft } from '@/components/CampaignCard'
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, inputCls } from '@/components/ui'
import { useCampaigns } from '@/lib/hooks'
import { nowMs } from '@/lib/format'
import { CAMPAIGN_STATUSES, CATEGORIES } from '@/lib/types'
import { SOURCES } from '@/lib/sources'

type Sort = 'newest' | 'deadline' | 'reward' | 'budget' | 'slots'

const REWARD_BANDS: Record<string, (r: number) => boolean> = {
  any: () => true,
  small: (r) => r < 20,
  mid: (r) => r >= 20 && r < 50,
  large: (r) => r >= 50,
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label-caps">{label}</span>
      <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  )
}

export default function Marketplace() {
  const { campaigns, loading, error, mode, refetch } = useCampaigns()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('all')
  const [reward, setReward] = useState('any')
  const [source, setSource] = useState('all')
  const [verification, setVerification] = useState('all')
  const [deadline, setDeadline] = useState('any')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState<Sort>('newest')

  const filtered = useMemo(() => {
    const now = nowMs()
    const list = campaigns.filter((c) => {
      const text = `${c.title} ${c.organizer} ${c.summary} ${c.category}`.toLowerCase()
      if (q && !text.includes(q.toLowerCase())) return false
      if (category !== 'all' && c.category !== category) return false
      if (!REWARD_BANDS[reward](c.reward)) return false
      if (source !== 'all' && !c.sources.includes(source)) return false
      if (verification !== 'all' && c.verification !== verification) return false
      if (status !== 'all' && c.status !== status) return false
      if (deadline !== 'any') {
        const days = (c.deadline - now) / 86_400_000
        if (days < 0) return false
        if (deadline === '7' && days > 7) return false
        if (deadline === '30' && days > 30) return false
        if (deadline === '60' && days <= 30) return false
      }
      return true
    })
    const by: Record<Sort, (a: (typeof list)[number], b: (typeof list)[number]) => number> = {
      newest: (a, b) => b.createdAt - a.createdAt || (b.chainId ?? 0) - (a.chainId ?? 0),
      deadline: (a, b) => a.deadline - b.deadline,
      reward: (a, b) => b.reward - a.reward,
      budget: (a, b) => budgetOf(b) - budgetOf(a),
      slots: (a, b) => slotsLeft(b) - slotsLeft(a),
    }
    return [...list].sort(by[sort])
  }, [campaigns, q, category, reward, source, verification, deadline, status, sort])

  const reset = () => {
    setQ('')
    setCategory('all')
    setReward('any')
    setSource('all')
    setVerification('all')
    setDeadline('any')
    setStatus('all')
  }
  const filtering = q || category !== 'all' || reward !== 'any' || source !== 'all' || verification !== 'all' || deadline !== 'any' || status !== 'all'

  return (
    <div>
      <PageHeader
        eyebrow="Grant marketplace"
        title="Find a grant you can prove you qualify for"
        subtitle="Every campaign publishes its eligibility policy, disclosure rules and budget up front."
        actions={
          <Link to="/create">
            <Button variant="primary">Create a grant</Button>
          </Link>
        }
      />

      <div className="card mb-8 p-4 sm:p-5">
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input aria-label="Search grants" className={`${inputCls} pl-10`} placeholder="Search by title, organizer or category" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <Select label="Category" value={category} onChange={setCategory}>
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Reward" value={reward} onChange={setReward}>
            <option value="any">Any reward</option>
            <option value="small">Under 20 USDC</option>
            <option value="mid">20 to 49 USDC</option>
            <option value="large">50 USDC and up</option>
          </Select>
          <Select label="Data source" value={source} onChange={setSource}>
            <option value="all">All sources</option>
            {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Select label="Verification" value={verification} onChange={setVerification}>
            <option value="all">Any</option>
            <option>zkTLS + DVC</option>
            <option>zkTLS only</option>
          </Select>
          <Select label="Deadline" value={deadline} onChange={setDeadline}>
            <option value="any">Any time</option>
            <option value="7">Within 7 days</option>
            <option value="30">Within 30 days</option>
            <option value="60">More than 30 days</option>
          </Select>
          <Select label="Status" value={status} onChange={setStatus}>
            <option value="all">All statuses</option>
            {CAMPAIGN_STATUSES.filter((s) => s !== 'Draft').map((s) => <option key={s}>{s}</option>)}
          </Select>
          <Select label="Sort by" value={sort} onChange={(v) => setSort(v as Sort)}>
            <option value="newest">Newest</option>
            <option value="deadline">Deadline, soonest</option>
            <option value="reward">Highest reward</option>
            <option value="budget">Largest budget</option>
            <option value="slots">Most slots left</option>
          </Select>
        </div>
      </div>

      <p className="mb-4 flex items-center gap-2 text-sm text-mute" aria-live="polite">
        <SlidersHorizontal size={15} />
        {loading ? 'Loading campaigns…' : `${filtered.length} ${filtered.length === 1 ? 'campaign' : 'campaigns'}`}
        {mode === 'demo' && <span className="text-amber">· synthetic demo data</span>}
        {mode === 'live' && <span className="text-cyan">· read from Arc Testnet</span>}
      </p>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-96 rounded-2xl" />)}</div>
      ) : error ? (
        <ErrorState title="Could not read campaigns from Arc Testnet" body={error} action={<Button size="sm" onClick={() => void refetch()}>Retry</Button>} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={filtering ? 'No campaigns match these filters' : mode === 'live' ? 'No campaigns published onchain yet' : 'No campaigns'}
          body={filtering ? 'Try widening the filters or clearing the search.' : 'Create the first campaign and fund its escrow to publish it.'}
          action={filtering ? <Button onClick={reset}>Clear filters</Button> : <Link to="/create"><Button variant="primary">Create a grant</Button></Link>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map((c) => <CampaignCard key={c.id} c={c} />)}</div>
      )}
    </div>
  )
}

import { Link } from 'react-router-dom'
import { ArrowRight, Binary, Database, EyeOff, FileCheck2, Fingerprint, Landmark, Lock, ScanSearch, Send, ShieldCheck, Wallet2 } from 'lucide-react'
import { CampaignCard } from '@/components/CampaignCard'
import { TrustLadder } from '@/components/TrustLadder'
import { Button, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { LogoMark } from '@/components/Logo'
import { useCampaigns } from '@/lib/hooks'

function Hero() {
  return (
    <section className="relative isolate -mt-10 overflow-hidden pb-16 pt-16 sm:pt-24">
      <div className="grid-bg absolute inset-x-0 top-0 -z-10 h-[560px]" aria-hidden />
      <div className="absolute left-1/2 top-0 -z-10 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-violet/20 blur-[120px]" aria-hidden />
      <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="animate-rise">
          <p className="label-caps inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1.5 text-lav">
            <LogoMark size={16} /> Verifiable funding protocol
          </p>
          <h1 className="h-display mt-6 text-[2.6rem] font-semibold leading-[1.02] sm:text-6xl">
            Proof of Potential.
            <br />
            <span className="bg-gradient-to-r from-lav to-cyan bg-clip-text text-transparent">Funding Without Friction.</span>
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-mute">
            Discover grants and prove you qualify using authenticated data, without handing over your accounts or your private details. Approved
            applicants claim USDC from a transparent escrow on Arc Testnet.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/grants">
              <Button variant="primary" size="lg">
                Explore Grants <ArrowRight size={18} />
              </Button>
            </Link>
            <Link to="/create">
              <Button size="lg">Create a Grant</Button>
            </Link>
          </div>
          <p className="mt-6 text-sm text-mute">
            <span className="font-medium text-ink">Verify the data.</span> <span className="font-medium text-ink">Prove eligibility.</span>{' '}
            <span className="font-medium text-ink">Distribute funding transparently.</span>
          </p>
        </div>
        <ProofPreview />
      </div>
    </section>
  )
}

function ProofPreview() {
  return (
    <div className="card relative animate-rise p-5 shadow-glow" style={{ animationDelay: '120ms' }}>
      <div className="flex items-center justify-between">
        <p className="label-caps">Illustrative proof output</p>
        <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-mute">Example only</span>
      </div>
      <div className="mt-4 space-y-2.5 text-sm">
        {['GitHub account authenticated', 'Account age is at least 365 days', 'Activity meets the supported threshold'].map((t) => (
          <div key={t} className="flex items-center gap-2.5 rounded-xl border border-line bg-panel px-3.5 py-2.5">
            <ShieldCheck size={16} className="shrink-0 text-mint" />
            <span>{t}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-violet/40 bg-violet/10 p-4">
        <p className="label-caps text-lav">Public output</p>
        <p className="mt-1 font-mono text-sm">eligible = true</p>
        <p className="mt-3 text-xs text-mute">Shared with the organizer: the result and any disclosure the campaign requires. Your username, repositories and activity log stay with you.</p>
      </div>
      <p className="mt-3 text-[11px] text-mute">This card illustrates the shape of a result. It is not a real proof.</p>
    </div>
  )
}

function Featured() {
  const { campaigns, loading, error, mode } = useCampaigns()
  const list = campaigns.filter((c) => c.status === 'Active' || c.status === 'Under review').slice(0, 3)
  return (
    <section className="py-14">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <p className="label-caps text-lav">Featured campaigns</p>
          <h2 className="h-display mt-2 text-3xl font-semibold">Open now</h2>
        </div>
        <Link to="/grants" className="inline-flex items-center gap-1 text-sm font-medium text-lav hover:text-ink">
          All grants <ArrowRight size={15} />
        </Link>
      </div>
      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>
      ) : error ? (
        <ErrorState title="Could not load Live campaigns" body={error} action={<Link to="/wallet"><Button size="sm">Check Live capabilities</Button></Link>} />
      ) : list.length === 0 ? (
        <EmptyState
          title={mode === 'live' ? 'No active campaigns onchain yet' : 'No active campaigns'}
          body={mode === 'live' ? 'Nothing has been published to the escrow contract yet. Be the first to create and fund a campaign.' : 'There are no active demo campaigns right now.'}
          action={<Link to="/create"><Button variant="primary">Create a grant</Button></Link>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">{list.map((c) => <CampaignCard key={c.id} c={c} />)}</div>
      )}
    </section>
  )
}

const STEPS = [
  { icon: ScanSearch, title: 'Review requirements', body: 'Read the eligibility policy and what the campaign may see about you.' },
  { icon: Database, title: 'Connect a source', body: 'Authenticate with the data source inside a zkTLS session.' },
  { icon: FileCheck2, title: 'Generate attestation', body: 'A Primus attestation shows the data really came from the source.' },
  { icon: Binary, title: 'Prove eligibility', body: 'DVC computes the policy over attested data and returns only the result.' },
  { icon: Wallet2, title: 'Claim USDC', body: 'Once approved, claim your reward from the escrow on Arc Testnet.' },
]

function HowItWorks() {
  return (
    <section className="py-14">
      <p className="label-caps text-lav">How it works</p>
      <h2 className="h-display mt-2 text-3xl font-semibold">From claim to proof to funding</h2>
      <ol className="mt-8 grid gap-4 md:grid-cols-5">
        {STEPS.map((s, i) => (
          <li key={s.title} className="card-flat relative p-5">
            <span className="font-mono text-xs text-lav">0{i + 1}</span>
            <s.icon className="mt-3 text-cyan" size={22} />
            <h3 className="mt-3 text-[15px] font-semibold">{s.title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-mute">{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-10">
        <h3 className="mb-3 text-sm font-semibold">What each level of evidence means</h3>
        <TrustLadder />
      </div>
    </section>
  )
}

function Benefits() {
  const A = [
    'Prove you qualify without exposing your account, history or raw data.',
    'See exactly what will be disclosed before you start.',
    'Claim directly from escrow, no invoices or manual payouts.',
    'Keep a proof history you can reuse across campaigns.',
  ]
  const O = [
    'Write eligibility as a policy with AND/OR logic and clear thresholds.',
    'Fund an escrow up front so applicants can trust the budget exists.',
    'Review verified results only, never raw private inputs.',
    'One claim per person per campaign, enforced by the contract.',
  ]
  return (
    <section className="grid gap-4 py-14 md:grid-cols-2">
      {[['For applicants', A], ['For organizers', O]].map(([title, items]) => (
        <div key={title as string} className="card p-6">
          <h3 className="text-lg font-semibold">{title as string}</h3>
          <ul className="mt-4 space-y-3">
            {(items as string[]).map((i) => (
              <li key={i} className="flex gap-3 text-sm text-mute">
                <ShieldCheck size={17} className="mt-0.5 shrink-0 text-mint" />
                <span className="text-pretty">{i}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

const FLOW = [
  { icon: Database, t: 'Data source', d: 'GitHub session', off: true },
  { icon: Fingerprint, t: 'Primus zkTLS', d: 'Attestation of the response', off: true },
  { icon: ShieldCheck, t: 'Verifier', d: 'Checks attestation + proof', off: true },
  { icon: Binary, t: 'DVC', d: 'Evaluates the policy', off: true },
  { icon: Send, t: 'Signed voucher', d: 'EIP-712 claim authorization', off: true },
  { icon: Landmark, t: 'Escrow', d: 'Arc Testnet, USDC', off: false },
]

function Architecture() {
  return (
    <section className="py-14">
      <p className="label-caps text-lav">Architecture</p>
      <h2 className="h-display mt-2 text-3xl font-semibold">Primus zkTLS and DVC, settled in USDC</h2>
      <p className="mt-3 max-w-2xl text-pretty text-mute">
        zkTLS attestations show where the data came from. DVC verifiable computation shows that the policy was evaluated correctly over that data.
        Today, verification happens off-chain by a verifier the organizer chooses, and the escrow pays only against that verifier&apos;s signed voucher.
      </p>
      <ol className="mt-8 grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        {FLOW.map((f) => (
          <li key={f.t} className="card-flat p-4">
            <f.icon size={20} className={f.off ? 'text-lav' : 'text-cyan'} />
            <p className="mt-3 text-sm font-semibold">{f.t}</p>
            <p className="mt-1 text-xs text-mute">{f.d}</p>
            <p className={`mt-3 text-[10px] font-semibold uppercase tracking-wider ${f.off ? 'text-lav' : 'text-cyan'}`}>{f.off ? 'Off-chain' : 'Onchain'}</p>
          </li>
        ))}
      </ol>
      <p className="mt-5 rounded-xl border border-amber/30 bg-amber/5 px-4 py-3 text-sm text-mute">
        <strong className="text-amber">Trusted-verifier model.</strong> Primus proofs are not verified inside the escrow contract. The verifier is a trusted party for each campaign, and this
        is not trustless. <Link to="/docs/trust" className="text-lav underline underline-offset-2">Read the settlement trust model</Link>.
      </p>
    </section>
  )
}

const PRIVACY = [
  [EyeOff, 'Minimal disclosure', 'Campaigns choose eligibility-only, threshold bands, or selected metrics. Nothing else leaves the proof.'],
  [Lock, 'No raw data for reviewers', 'Review screens show verified results and permitted disclosures, never raw inputs.'],
  [Fingerprint, 'Campaign-scoped identity', 'A per-campaign nullifier prevents repeat claims without linking campaigns together.'],
  [FileCheck2, 'Public settlement, private inputs', 'Payouts and proof metadata are public. Credentials and source data are not.'],
] as const

function Privacy() {
  return (
    <section className="py-14">
      <p className="label-caps text-lav">Privacy principles</p>
      <h2 className="h-display mt-2 text-3xl font-semibold">Prove the claim, keep the data</h2>
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PRIVACY.map(([Icon, t, d]) => (
          <div key={t} className="card p-5">
            <Icon size={20} className="text-cyan" />
            <h3 className="mt-3 font-semibold">{t}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-mute">{d}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

const FAQ = [
  ['Is this a real product with real money?', 'ZKGrant runs on Arc Testnet. Testnet USDC has no monetary value. Demo Mode uses synthetic data and makes no transactions at all.'],
  ['Does ZKGrant verify Primus proofs onchain?', 'No. Attestation and DVC verification happen off-chain by a verifier chosen per campaign. The escrow contract checks that verifier\'s signature. This is a trusted-verifier model, not a trustless one.'],
  ['What is the difference between Demo and Live?', 'Demo is a simulated workflow with clearly labeled synthetic data. Live reads real onchain state and needs real Primus configuration. Live never silently falls back to Demo and lists exactly what is unavailable.'],
  ['Who can see my GitHub data?', 'Nobody on the campaign side. The organizer receives the eligibility result and only the disclosures the campaign declared before you applied.'],
  ['Can I claim twice?', 'No. The escrow records a campaign-scoped nullifier and the claiming address, so a second claim reverts.'],
  ['Is ZKGrant endorsed by Primus, Arc or Circle?', 'No. It is an independent ecosystem project built on public technology.'],
]

function Faq() {
  return (
    <section className="py-14">
      <p className="label-caps text-lav">FAQ</p>
      <h2 className="h-display mt-2 text-3xl font-semibold">Common questions</h2>
      <div className="mt-8 divide-y divide-line rounded-2xl border border-line bg-card">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group px-5 py-4">
            <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium">
              {q}
              <span className="text-lav transition group-open:rotate-45" aria-hidden>+</span>
            </summary>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-mute">{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export default function Home() {
  return (
    <div>
      <Hero />
      <Featured />
      <HowItWorks />
      <Benefits />
      <Architecture />
      <Privacy />
      <Faq />
    </div>
  )
}

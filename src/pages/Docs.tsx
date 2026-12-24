import type { ReactNode } from 'react'
import { Link, NavLink, useParams } from 'react-router-dom'
import { clsx } from 'clsx'
import { PageHeader } from '@/components/ui'

const H = ({ children }: { children: ReactNode }) => <h2 className="mb-3 mt-8 text-xl font-semibold first:mt-0">{children}</h2>
const P = ({ children }: { children: ReactNode }) => <p className="mb-4 max-w-3xl text-pretty leading-relaxed text-mute">{children}</p>
const UL = ({ items }: { items: ReactNode[] }) => (
  <ul className="mb-4 max-w-3xl list-disc space-y-2 pl-5 text-mute marker:text-lav">{items.map((i, n) => <li key={n} className="leading-relaxed">{i}</li>)}</ul>
)
const Code = ({ children }: { children: string }) => <pre className="mb-4 max-w-3xl overflow-x-auto rounded-xl border border-line bg-panel p-4 font-mono text-xs leading-relaxed text-lav">{children}</pre>
const Note = ({ tone = 'amber', children }: { tone?: 'amber' | 'cyan'; children: ReactNode }) => (
  <p className={clsx('mb-4 max-w-3xl rounded-xl border px-4 py-3 text-sm leading-relaxed text-mute', tone === 'amber' ? 'border-amber/30 bg-amber/5' : 'border-cyan/30 bg-cyan/5')}>{children}</p>
)

const SECTIONS: { id: string; title: string; body: ReactNode }[] = [
  {
    id: 'overview',
    title: 'Overview',
    body: (
      <>
        <P>ZKGrant lets grant organizers publish campaigns with eligibility policies. Applicants prove they meet a policy using authenticated Web2 data, without exposing the data itself. Approved applicants claim USDC from an escrow contract on Arc Testnet.</P>
        <UL items={[
          <><strong className="text-ink">Verify the data.</strong> A zkTLS attestation shows data came from the real source.</>,
          <><strong className="text-ink">Prove eligibility.</strong> A verifiable computation shows the policy was evaluated correctly over that data.</>,
          <><strong className="text-ink">Distribute funding transparently.</strong> Budgets, claims and refunds are onchain and public.</>,
        ]} />
        <Note tone="cyan">ZKGrant is an independent ecosystem project. It is not endorsed by, affiliated with, or operated by Primus, Arc or Circle.</Note>
        <H>Demo Mode and Live Mode</H>
        <P>Demo Mode runs a simulated workflow on clearly labeled synthetic data. It never sends transactions and never claims a result is cryptographically verified. Live Mode reads the real escrow on Arc Testnet and only enables features whose requirements are genuinely met. It never falls back to Demo silently, and it lists exactly why a feature is unavailable. The Wallet page shows the current capability checklist.</P>
      </>
    ),
  },
  {
    id: 'primus',
    title: 'Primus integration',
    body: (
      <>
        <P>Primus zkTLS lets a user fetch data from a website over their own authenticated session and obtain an attestation that the response is genuine, without the website cooperating. ZKGrant uses an attestation as the evidence that an applicant&apos;s data came from the source.</P>
        <H>What a real integration needs</H>
        <UL items={[
          'A Primus application with an app ID and an app secret.',
          'An attestation template for each supported data source, for example GitHub account facts.',
          'A server that holds the app secret and signs attestation requests. The secret must never ship to the browser.',
          'A client step that starts the attestation in the applicant\'s browser, then sends the result to the verifier.',
          'A verifier that checks the attestation before anything else happens.',
        ]} />
        <Note>This build does not bundle the Primus SDK or a verifier service. Follow Primus&apos;s own developer documentation for exact SDK calls. Live Mode shows this as an unavailable capability rather than simulating it.</Note>
        <H>Evidence levels</H>
        <UL items={[
          <><strong className="text-ink">Self-reported estimate:</strong> numbers typed by the applicant. Never accepted as proof.</>,
          <><strong className="text-ink">Authenticated data:</strong> data fetched from the source inside a session the applicant controls.</>,
          <><strong className="text-ink">Verified attestation:</strong> the attestation checked by the verifier.</>,
          <><strong className="text-ink">DVC-proven eligibility:</strong> a verifiable computation proof over attested data, also checked by the verifier.</>,
        ]} />
      </>
    ),
  },
  {
    id: 'dvc',
    title: 'DVC architecture',
    body: (
      <>
        <P>DVC is the verifiable computation step. Its job is to take attested data and a campaign policy and produce a result, plus a proof that the computation ran correctly. The public output is small, for example <code className="font-mono text-lav">eligible = true</code>, so the organizer learns the result without seeing the inputs.</P>
        <H>Pipeline</H>
        <Code>{`source session -> Primus attestation -> verifier checks attestation
-> DVC evaluates policy(vN) over attested fields -> proof + public output
-> verifier checks proof -> verifier signs EIP-712 claim voucher
-> applicant calls claim() on the escrow (Arc Testnet)`}</Code>
        <H>Honest labeling</H>
        <P>In Demo Mode the policy is evaluated locally on synthetic values and labeled as simulated. Local computation is never labeled DVC-proven, anywhere in the app.</P>
      </>
    ),
  },
  {
    id: 'policies',
    title: 'Eligibility policies',
    body: (
      <>
        <P>A policy is a tree. Each group combines its items with <code className="font-mono text-lav">AND</code> or <code className="font-mono text-lav">OR</code>. Each condition compares a metric to a threshold with <code className="font-mono text-lav">gte</code>, <code className="font-mono text-lav">lte</code> or <code className="font-mono text-lav">eq</code>.</P>
        <H>Open Source Builder Grant (MVP)</H>
        <Code>{`AND
  github.authenticated   eq   true
  github.account_age_days gte  365
  github.contributions_12m gte 50   (supported activity threshold)
  + no previous claim: enforced by the escrow nullifier, not a data field`}</Code>
        <H>Versioning and commitment</H>
        <P>Every policy has a version. Its canonical encoding is hashed with keccak256 and the hash is stored in the escrow when the campaign is created. The hash is also part of the signed claim voucher, so a payout is bound to the exact policy version that was proven. Changing the policy means a new campaign or version.</P>
        <H>Disclosure modes</H>
        <UL items={['Eligibility only: the organizer sees pass or fail.', 'Threshold bands: pass or fail plus a coarse band for listed metrics.', 'Selected metrics: pass or fail plus exact values for listed metrics.']} />
      </>
    ),
  },
  {
    id: 'privacy',
    title: 'Privacy model',
    body: (
      <>
        <UL items={[
          'Reviewers see verified results, the policy version, proof status and the disclosures the campaign declared. They never see raw inputs.',
          'The applicant sees exactly what will be disclosed before starting, and confirms it.',
          'Duplicate claims are blocked by a campaign-scoped nullifier. It is derived per campaign, so two campaigns cannot be linked through it.',
          'Proof Explorer shows safe metadata only: IDs, statuses, public output, timestamps and the settlement transaction.',
          'Settlement is public. A claim reveals the recipient address, the amount, the nullifier and the proof ID onchain.',
        ]} />
        <Note>Campaign metadata published onchain, including the policy, is public forever. Do not put private information in a campaign description.</Note>
        <H>What the verifier can see</H>
        <P>The verifier receives the attestation and therefore can see the attested data. The privacy of the applicant&apos;s inputs relative to the organizer depends on the verifier not disclosing them. This is part of the trusted-verifier model below.</P>
      </>
    ),
  },
  {
    id: 'trust',
    title: 'Settlement trust model',
    body: (
      <>
        <Note>Trusted-verifier model. ZKGrant does not verify Primus attestations or DVC proofs inside the escrow contract. It is not trustless.</Note>
        <P>Each campaign names a verifier address when it is created. The verifier checks the attestation and proof off-chain and signs an EIP-712 claim voucher bound to the applicant&apos;s wallet, a campaign-scoped nullifier, a proof ID, the policy hash and an expiry. The applicant submits the voucher to the escrow.</P>
        <H>What the contract enforces</H>
        <UL items={[
          "Only the campaign verifier's signature can authorize a payout, and only to the wallet that submits it.",
          'A fixed reward per claim, a recipient limit, a deadline, and available escrow.',
          'One claim per nullifier and one claim per address, per campaign.',
          'The organizer can pause, cancel, replace the verifier, and refund unused funds after the deadline, on cancellation, or once all slots are claimed.',
          'No owner, no admin, no fee, not upgradeable.',
        ]} />
        <H>What you are trusting</H>
        <UL items={[
          'The verifier to check attestations and proofs honestly and derive nullifiers consistently. A malicious verifier can authorize payouts to addresses it chooses, up to the funded budget, and cannot withdraw anything else.',
          'The organizer, who chooses the verifier, can pause or cancel a campaign and reclaim unused funds. An approved but unclaimed voucher is not a guarantee of payment.',
          'Replacing the verifier invalidates vouchers signed by the old one. Reinstalling an old verifier can revive its unused, unexpired vouchers.',
        ]} />
        <H>Path toward less trust</H>
        <P>If onchain verification of the relevant proofs becomes available on Arc, the verifier signature can be replaced by an onchain check. Until then, the model above applies and is stated on every page that shows settlement.</P>
      </>
    ),
  },
  {
    id: 'live',
    title: 'Live configuration',
    body: (
      <>
        <H>Environment</H>
        <Code>{`VITE_ZKGRANT_ESCROW_ADDRESS   escrow contract on Arc Testnet
VITE_ZKGRANT_DEPLOY_BLOCK     block the escrow was deployed at (bounds the event scan)
VITE_PRIMUS_APP_ID            Primus app ID (public)
VITE_PRIMUS_TEMPLATE_ID       attestation template ID (public)
PRIMUS_APP_SECRET             server only. Never prefix with VITE_`}</Code>
        <H>Verifier service contract</H>
        <P>Live Mode probes <code className="font-mono text-lav">GET /api/zkgrant/health</code> and expects JSON identifying the service. A service that implements attestation signing, verification, DVC and voucher issuance can be placed behind that route.</P>
        <Code>{`{ "service": "zkgrant-verifier", "ok": true, "dvc": true }`}</Code>
        <H>Claim voucher</H>
        <Code>{`EIP-712 domain: { name: "ZKGrantEscrow", version: "1",
                  chainId: 5042002, verifyingContract: <escrow> }
Claim(uint256 campaignId, address recipient, bytes32 nullifier,
      bytes32 proofId, bytes32 policyHash, uint64 expiry)

Paste into the claim form:
{ "nullifier": "0x..", "proofId": "0x..", "expiry": "<unix seconds>", "signature": "0x.." }`}</Code>
        <P>The Grant page in Live Mode accepts a voucher and sends the claim from the connected wallet. The wallet that submits it is the recipient.</P>
      </>
    ),
  },
  {
    id: 'limitations',
    title: 'Known limitations',
    body: (
      <UL items={[
        'Live applications, attestations and DVC proofs are unavailable in this build. There is no Primus SDK integration and no verifier service. The Live checklist says so and nothing is simulated.',
        'Settlement is trusted-verifier, not trustless. Proofs are not verified onchain.',
        'Only GitHub is a supported source. Other sources are labeled Coming soon or Demo only.',
        'Only the fixed-reward funding model exists. Tiered and matching models are not available.',
        'Campaign metadata is published in an event and read by scanning logs from the deployment block. It can be slow on busy chains and is not a substitute for a real indexer.',
        'Drafts and Demo data live in this browser only.',
        'Arc Testnet only. USDC on testnet has no monetary value. The contract has had a first-pass automated review and has not been independently audited.',
      ]} />
    ),
  },
]

export default function Docs() {
  const { section } = useParams()
  const current = SECTIONS.find((s) => s.id === (section ?? 'overview')) ?? SECTIONS[0]
  return (
    <div>
      <PageHeader eyebrow="Documentation" title={current.title} subtitle="How ZKGrant works, what it trusts, and where it stops." />
      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Docs sections" className="card h-fit p-2 lg:sticky lg:top-28">
          {SECTIONS.map((s) => (
            <NavLink key={s.id} to={s.id === 'overview' ? '/docs' : `/docs/${s.id}`} end className={() => clsx('block rounded-lg px-3 py-2.5 text-sm font-medium', s.id === current.id ? 'bg-violet/15 text-lav' : 'text-mute hover:text-ink')}>
              {s.title}
            </NavLink>
          ))}
        </nav>
        <article className="min-w-0">
          {current.body}
          <p className="mt-10 text-sm text-mute">Ready to try it? <Link to="/grants" className="text-lav underline">Explore grants</Link> or <Link to="/create" className="text-lav underline">create one</Link>.</p>
        </article>
      </div>
    </div>
  )
}

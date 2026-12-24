import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Search } from 'lucide-react'
import { Badge, Button, CopyMono, EmptyState, ErrorState, PageHeader, Skeleton, inputCls } from '@/components/ui'
import { ARC_CHAIN_ID, type ChainEvent } from '@/lib/chain'
import { dateTime, short, usd } from '@/lib/format'
import { useCampaigns } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import type { ProofRecord, ProofStatus } from '@/lib/types'
import { buildTxExplorerUrl } from '@/onchain-facts'

const tone = (s: ProofStatus) => (s === 'Verified' ? 'mint' : s === 'Failed' ? 'rose' : 'amber')

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-line py-3 last:border-0 sm:grid-cols-[200px_1fr] sm:gap-4">
      <dt className="label-caps pt-0.5">{k}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  )
}

function DemoDetail({ p, title }: { p: ProofRecord; title: string }) {
  return (
    <div className="card p-6">
      <div className="mb-2 flex flex-wrap gap-2"><Badge tone="amber">Demo, synthetic</Badge><Badge tone="neutral">Safe metadata only</Badge></div>
      <dl>
        <Row k="Proof ID"><CopyMono value={p.id} label="proof ID" /></Row>
        <Row k="Campaign"><Link className="text-lav hover:underline" to={`/grants/${p.campaignId}`}>{title}</Link></Row>
        <Row k="Program identity">{p.program}</Row>
        <Row k="Policy version">v{p.policyVersion}</Row>
        <Row k="Attestation"><span className="mr-2 font-mono text-[13px]">{p.attestation.id}</span><Badge tone={tone(p.attestation.status)}>{p.attestation.status}</Badge></Row>
        <Row k="DVC verification"><Badge tone={tone(p.dvc.status)}>{p.dvc.status}</Badge> <span className="text-xs text-mute">simulated, not DVC-proven</span></Row>
        <Row k="Public output"><span className="font-mono">{p.dvc.publicOutput}</span></Row>
        <Row k="Created">{dateTime(p.createdAt)}</Row>
        <Row k="Attestation verified">{p.attestation.verifiedAt ? dateTime(p.attestation.verifiedAt) : 'Pending'}</Row>
        <Row k="Proof verified">{p.dvc.verifiedAt ? dateTime(p.dvc.verifiedAt) : 'Pending'}</Row>
        <Row k="Settlement">{p.settlementTx ? <span className="font-mono">{p.settlementTx} <span className="text-xs text-mute">(simulated reference, no transaction)</span></span> : <span className="text-mute">Not settled</span>}</Row>
      </dl>
      <p className="mt-4 text-xs text-mute">Raw inputs, session data and private attestation contents are never shown here.</p>
    </div>
  )
}

function LiveDetail({ e, title }: { e: ChainEvent; title: string }) {
  return (
    <div className="card p-6">
      <div className="mb-2"><Badge tone="cyan">Live, Arc Testnet</Badge></div>
      <dl>
        <Row k="Proof ID"><CopyMono value={e.proofId ?? ''} label="proof ID" /></Row>
        <Row k="Campaign"><Link className="text-lav hover:underline" to={`/grants/chain-${e.campaignId}`}>{title}</Link></Row>
        <Row k="Nullifier"><CopyMono value={e.nullifier ?? ''} label="nullifier" /></Row>
        <Row k="Recipient"><span className="font-mono text-[13px]">{e.actor}</span></Row>
        <Row k="Settled amount">{usd(e.amount ?? 0)}</Row>
        <Row k="Settlement transaction"><a className="inline-flex items-center gap-1 font-mono text-[13px] text-lav hover:underline" href={buildTxExplorerUrl(ARC_CHAIN_ID, e.txHash)} target="_blank" rel="noopener noreferrer">{short(e.txHash, 10, 8)} <ExternalLink size={12} /></a></Row>
        <Row k="Attestation / DVC status"><span className="text-mute">Not recorded onchain. These are checked off-chain by the campaign verifier (trusted-verifier model).</span></Row>
      </dl>
    </div>
  )
}

export default function ProofExplorer() {
  const { proofId } = useParams()
  const [q, setQ] = useState('')
  const { mode, campaigns, snapshot, loading, error } = useCampaigns()
  const proofs = useStore((s) => s.demo.proofs)
  const title = (cid: string) => campaigns.find((c) => c.id === cid)?.title ?? cid

  if (mode === 'demo') {
    const sel = proofId ? proofs.find((p) => p.id === proofId) : undefined
    const list = proofs.filter((p) => !q || `${p.id} ${title(p.campaignId)}`.toLowerCase().includes(q.toLowerCase()))
    return (
      <div>
        {proofId ? <Link to="/proofs" className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={15} /> All proofs</Link> : null}
        <PageHeader eyebrow="Proof Explorer" title={proofId ? 'Proof detail' : 'Browse proof metadata'} subtitle="Only safe metadata is shown: identifiers, status, public output and timestamps." />
        {proofId ? (
          sel ? <DemoDetail p={sel} title={title(sel.campaignId)} /> : <EmptyState title="Proof not found" body="This proof ID does not exist in Demo Mode." action={<Link to="/proofs"><Button>Back</Button></Link>} />
        ) : (
          <>
            <div className="relative mb-5 max-w-md"><Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" /><input aria-label="Search proofs" className={`${inputCls} pl-10`} placeholder="Search by proof ID or campaign" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {list.length === 0 ? <EmptyState title="No proofs found" body="Apply to a demo grant to generate a simulated proof." /> : (
              <div className="overflow-x-auto rounded-2xl border border-line">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-panel text-mute"><tr>{['Proof ID', 'Campaign', 'Policy', 'Attestation', 'DVC', 'Output', 'Created'].map((h) => <th key={h} className="label-caps px-4 py-3 font-medium">{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line bg-card">
                    {list.map((p) => (
                      <tr key={p.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3"><Link to={`/proofs/${p.id}`} className="font-mono text-[13px] text-lav hover:underline">{p.id}</Link></td>
                        <td className="px-4 py-3">{title(p.campaignId)}</td>
                        <td className="px-4 py-3">v{p.policyVersion}</td>
                        <td className="px-4 py-3"><Badge tone={tone(p.attestation.status)}>{p.attestation.status}</Badge></td>
                        <td className="px-4 py-3"><Badge tone={tone(p.dvc.status)}>{p.dvc.status}</Badge></td>
                        <td className="px-4 py-3 font-mono text-xs">{p.dvc.publicOutput}</td>
                        <td className="px-4 py-3 text-mute">{dateTime(p.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  const claims = (snapshot?.events ?? []).filter((e) => e.kind === 'Claimed')
  const sel = proofId ? claims.find((e) => e.proofId?.toLowerCase() === proofId.toLowerCase()) : undefined
  const ctitle = (id: number) => campaigns.find((c) => c.chainId === id)?.title ?? `Campaign #${id}`
  return (
    <div>
      {proofId ? <Link to="/proofs" className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={15} /> All settled proofs</Link> : null}
      <PageHeader eyebrow="Proof Explorer" title={proofId ? 'Proof detail' : 'Settled proofs on Arc Testnet'} subtitle="Live Mode lists proofs that have settled through the escrow. Proofs still being processed live with the verifier service." />
      {loading ? <Skeleton className="h-48 rounded-2xl" /> : error ? <ErrorState title="Could not read onchain data" body={error} /> : proofId ? (
        sel ? <LiveDetail e={sel} title={ctitle(sel.campaignId)} /> : <EmptyState title="No settled proof with this ID" body="Nothing in the escrow's Claimed events matches it." action={<Link to="/proofs"><Button>Back</Button></Link>} />
      ) : claims.length === 0 ? (
        <EmptyState title="No settled proofs yet" body="When a claim settles, its proof ID, campaign and transaction are listed here." />
      ) : (
        <ul className="space-y-2">
          {claims.filter((e) => !q || `${e.proofId}`.toLowerCase().includes(q.toLowerCase())).map((e) => (
            <li key={e.txHash} className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <Link className="font-mono text-[13px] text-lav hover:underline" to={`/proofs/${e.proofId}`}>{short(e.proofId ?? '', 12, 8)}</Link>
              <span>{ctitle(e.campaignId)}</span>
              <span className="num text-mint">{usd(e.amount ?? 0)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

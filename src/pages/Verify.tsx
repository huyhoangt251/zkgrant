import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { CampaignCard } from '@/components/CampaignCard'
import { DemoFlow } from '@/components/DemoFlow'
import { LiveBlocked } from '@/components/LiveGate'
import { PolicyView } from '@/components/PolicyView'
import { TrustLadder } from '@/components/TrustLadder'
import { Badge, Button, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui'
import { describeDisclosure, DISCLOSURE_LABEL } from '@/lib/disclosure'
import { useCampaign, useCampaigns } from '@/lib/hooks'

function Picker() {
  const { campaigns, loading, error, mode } = useCampaigns()
  const open = campaigns.filter((c) => c.status === 'Active' || c.status === 'Under review')
  return (
    <div>
      <PageHeader
        eyebrow="Eligibility checker and Verification Center"
        title="Prove you qualify, step by step"
        subtitle="Pick a grant. You will review the requirements and disclosure, connect a source, generate and verify an attestation and a proof, then apply."
      />
      <div className="mb-8">
        <TrustLadder />
      </div>
      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>
      ) : error ? (
        <ErrorState title="Could not load campaigns" body={error} />
      ) : open.length === 0 ? (
        <EmptyState title="No open campaigns to apply to" body={mode === 'live' ? 'No active campaigns exist onchain yet.' : 'No demo campaigns are open.'} action={<Link to="/grants"><Button>Browse all grants</Button></Link>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {open.map((c) => (
            <div key={c.id} className="flex flex-col gap-2">
              <CampaignCard c={c} />
              <Link to={`/verify/${c.id}`}><Button className="w-full" variant="primary">Check eligibility</Button></Link>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Verify() {
  const { id } = useParams()
  const { campaign: c, loading, error, mode } = useCampaign(id)
  if (!id) return <Picker />
  if (loading) return <Skeleton className="h-96 rounded-2xl" />
  if (error) return <ErrorState title="Could not load campaign" body={error} />
  if (!c) return <EmptyState title="Campaign not found" body="It may belong to the other mode. Demo and Live campaigns are separate." action={<Link to="/verify"><Button>Choose a grant</Button></Link>} />
  const open = c.status === 'Active' || c.status === 'Under review'

  return (
    <div>
      <Link to={`/grants/${c.id}`} className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={15} /> {c.title}</Link>
      <PageHeader eyebrow="Verification Center" title={`Apply to ${c.title}`} subtitle="Each step shows what is happening and what level of evidence you have reached." />
      {!open ? (
        <ErrorState title={`Applications are closed (${c.status})`} body="This campaign is not accepting new applications right now." />
      ) : mode === 'demo' ? (
        <DemoFlow c={c} />
      ) : (
        <div className="space-y-6">
          <LiveBlocked gate="gatesApply" title="Live verification cannot run yet" />
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-6">
              <h2 className="text-lg font-semibold">Requirements</h2>
              <div className="mt-4"><PolicyView policy={c.policy} /></div>
            </div>
            <div className="card p-6">
              <h2 className="text-lg font-semibold">Disclosure</h2>
              <p className="mt-3"><Badge tone="violet">{DISCLOSURE_LABEL[c.disclosure]}</Badge></p>
              <p className="mt-3 text-sm text-mute">{describeDisclosure(c)}</p>
              <p className="mt-4 text-xs text-mute">Reading requirements and disclosure works in Live Mode. Connecting a source, attestation, and proof steps stay locked until every capability above is ready. Nothing is simulated.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

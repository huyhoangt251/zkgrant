import { useState } from 'react'
import { nowMs } from '@/lib/format'
import { useNavigate } from 'react-router-dom'
import { useAccount } from 'wagmi'
import { erc20Abi, isAddress, parseEventLogs, type Address } from 'viem'
import { toast } from 'sonner'
import { Check, Circle, Loader2 } from 'lucide-react'
import { ARC_CHAIN_ID, ESCROW_ADDRESS, publicClient } from '@/lib/chain'
import { escrowAbi } from '@/lib/escrow-abi'
import { formToCampaign, rawBudget, deadlineSeconds, type Form } from '@/lib/draft'
import { useCapabilities, useMode } from '@/lib/hooks'
import { policyHash } from '@/lib/policy'
import { actions } from '@/lib/store'
import { useTx } from '@/lib/tx'
import { sourceById } from '@/lib/sources'
import { getUsdc } from '@/onchain-facts'
import { formatUsdc } from '@/onchain-money'
import { LiveBlocked } from './LiveGate'
import { TxStatus } from './TxStatus'
import { Button } from './ui'
import { Badge } from './ui'
import type { ChainMeta } from '@/lib/chain'

type Step = 'create' | 'approve' | 'fund'

export function buildMeta(f: Form): ChainMeta {
  return {
    v: 1,
    title: f.title.trim(),
    organizer: f.organizer.trim(),
    category: f.category,
    summary: f.summary.trim(),
    description: f.description.trim(),
    sources: f.sources,
    policy: f.policy,
    disclosure: f.disclosure,
    disclosedMetrics: f.disclosure === 'eligibility-only' ? [] : f.disclosedMetrics,
    selection: f.selection,
    verification: f.verification,
  }
}

function DemoPublish({ form }: { form: Form }) {
  const nav = useNavigate()
  const [stage, setStage] = useState<'idle' | 'funded'>('idle')
  const publish = () => {
    const c = formToCampaign(form, 'Active', 'demo')
    c.id = `demo-${nowMs().toString(36)}`
    c.funded = c.reward * c.maxRecipients
    actions.addDemoCampaign(c)
    actions.removeDraft(form.id)
    setStage('funded')
    toast.success('Published in Demo Mode. No USDC moved.')
    nav(`/grants/${c.id}`)
  }
  return (
    <div className="space-y-3">
      <p className="rounded-xl border border-amber/30 bg-amber/5 px-4 py-3 text-sm text-mute">
        <strong className="text-amber">Simulated.</strong> Funding and publishing in Demo Mode only creates a synthetic campaign in this browser. No wallet is used and no transaction is sent.
      </p>
      <Button variant="primary" size="lg" onClick={publish} disabled={stage === 'funded'}>
        Fund and publish (simulated)
      </Button>
    </div>
  )
}

function LivePublish({ form }: { form: Form }) {
  const nav = useNavigate()
  const { address } = useAccount()
  const { state, exec, write, busy } = useTx()
  const [done, setDone] = useState<Record<Step, boolean>>({ create: false, approve: false, fund: false })
  const [campaignId, setCampaignId] = useState<bigint | null>(null)
  const { escrowReady } = useCapabilities()
  const unsupported = form.sources.map(sourceById).filter((s) => s && s.support !== 'supported')
  const verifier = form.verifier || address || ''
  const verifierOk = isAddress(verifier)
  const metaStr = JSON.stringify(buildMeta(form))
  const metaBytes = new TextEncoder().encode(metaStr).length
  const usdc = getUsdc(ARC_CHAIN_ID)
  const { reward, budget } = rawBudget(form)

  const runCreate = async () => {
    if (!verifierOk) return
    const hash = await exec('Create campaign', () =>
      write({
        abi: escrowAbi,
        address: ESCROW_ADDRESS as Address,
        functionName: 'createCampaign',
        args: [verifier, reward, Number(form.maxRecipients), BigInt(deadlineSeconds(form.deadline)), policyHash(form.policy), metaStr],
      }),
    )
    if (!hash) return
    const receipt = await publicClient.getTransactionReceipt({ hash })
    const logs = parseEventLogs({ abi: escrowAbi, logs: receipt.logs, eventName: 'CampaignCreated' })
    const id = logs[0]?.args.id
    if (id === undefined) return toast.error('Created, but the campaign id could not be read from the receipt.')
    setCampaignId(id)
    setDone((d) => ({ ...d, create: true }))
    actions.removeDraft(form.id)
  }

  const runApprove = async () => {
    if (!usdc || !address) return
    const allowance = await publicClient.readContract({ abi: erc20Abi, address: usdc.address as Address, functionName: 'allowance', args: [address, ESCROW_ADDRESS as Address] })
    if (allowance >= budget) return setDone((d) => ({ ...d, approve: true }))
    const hash = await exec('Approve USDC', () => write({ abi: erc20Abi, address: usdc.address as Address, functionName: 'approve', args: [ESCROW_ADDRESS as Address, budget] }))
    if (hash) setDone((d) => ({ ...d, approve: true }))
  }

  const runFund = async () => {
    if (campaignId === null) return
    const hash = await exec('Fund escrow', () => write({ abi: escrowAbi, address: ESCROW_ADDRESS as Address, functionName: 'fund', args: [campaignId, budget] }))
    if (hash) {
      setDone((d) => ({ ...d, fund: true }))
      toast.success('Campaign funded and active.')
      nav(`/grants/chain-${campaignId}`)
    }
  }

  const steps: { id: Step; label: string; hint: string; run: () => Promise<unknown>; enabled: boolean }[] = [
    { id: 'create', label: '1. Create campaign onchain', hint: 'Publishes the policy commitment, limits, deadline and verifier. Status: Awaiting funding.', run: runCreate, enabled: !done.create && verifierOk },
    { id: 'approve', label: '2. Approve USDC', hint: `Lets the escrow pull ${formatUsdc(budget)} USDC from your wallet.`, run: runApprove, enabled: done.create && !done.approve },
    { id: 'fund', label: '3. Fund escrow', hint: 'Deposits the full budget. Status becomes Active.', run: runFund, enabled: done.approve && !done.fund },
  ]

  return (
    <div className="space-y-4">
      <LiveBlocked gate="gatesEscrow" title="Live publishing is unavailable" />
      {unsupported.length > 0 && (
        <p className="rounded-xl border border-rose/30 bg-rose/5 px-4 py-3 text-sm text-mute">
          <strong className="text-rose">Source not available in Live.</strong> {unsupported.map((s) => s?.name).join(', ')} is not a supported Live data source. You can publish onchain, but nobody will be able to prove eligibility against it yet.
        </p>
      )}
      {!verifierOk && <p className="text-sm text-rose">Enter a valid verifier address, or connect a wallet to use yours.</p>}
      {metaBytes > 8000 && <p className="text-sm text-rose">Campaign details are too large to publish ({metaBytes} bytes). Shorten the description.</p>}
      <p className="rounded-xl border border-amber/30 bg-amber/5 px-4 py-3 text-sm text-mute">
        <strong className="text-amber">Trusted verifier.</strong> Only <span className="font-mono text-ink">{verifierOk ? `${verifier.slice(0, 8)}…${verifier.slice(-4)}` : 'the verifier'}</span> can authorize payouts for this campaign, up to the funded budget. Attestations are not verified onchain.
      </p>
      <ol className="space-y-2.5">
        {steps.map((s) => (
          <li key={s.id} className="card-flat flex flex-wrap items-center gap-3 p-4">
            <span className="grid h-7 w-7 place-items-center rounded-full border border-line">
              {done[s.id] ? <Check size={15} className="text-mint" /> : busy && s.enabled ? <Loader2 size={14} className="animate-spin" /> : <Circle size={12} className="text-mute" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{s.label}</p>
              <p className="text-xs text-mute">{s.hint}</p>
            </div>
            <Button size="sm" variant={s.enabled ? 'primary' : 'secondary'} disabled={!s.enabled || busy || !escrowReady || metaBytes > 8000} onClick={() => void s.run()}>
              {done[s.id] ? 'Done' : 'Run'}
            </Button>
          </li>
        ))}
      </ol>
      <TxStatus state={state} />
      {done.create && !done.fund && (
        <p className="text-xs text-mute">If you stop here, the campaign stays in Awaiting funding. You can fund it later from the Organizer dashboard.</p>
      )}
    </div>
  )
}

export function PublishPanel({ form }: { form: Form }) {
  const mode = useMode()
  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <h3 className="text-base font-semibold">Fund and publish</h3>
        <Badge tone={mode === 'demo' ? 'amber' : 'cyan'}>{mode === 'demo' ? 'Demo, simulated' : 'Live, Arc Testnet'}</Badge>
      </div>
      {mode === 'demo' ? <DemoPublish form={form} /> : <LivePublish form={form} />}
    </div>
  )
}

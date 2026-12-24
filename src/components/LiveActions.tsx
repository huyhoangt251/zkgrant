import { erc20Abi, type Address } from 'viem'
import { toast } from 'sonner'
import { ARC_CHAIN_ID, ESCROW_ADDRESS, publicClient } from '@/lib/chain'
import { escrowAbi } from '@/lib/escrow-abi'
import { useChainSnapshot } from '@/lib/hooks'
import { useTx } from '@/lib/tx'
import type { Campaign } from '@/lib/types'
import { getUsdc } from '@/onchain-facts'
import { parseUsdc } from '@/onchain-money'
import { TxStatus } from './TxStatus'
import { Button } from './ui'

/** Organizer controls that send real transactions to the escrow on Arc Testnet. */
export function LiveActions({ c, account }: { c: Campaign; account: Address }) {
  const { state, exec, write, busy } = useTx()
  const snap = useChainSnapshot(false)
  const id = BigInt(c.chainId as number)
  const call = async (label: string, fn: 'pause' | 'unpause' | 'cancel' | 'refund') => {
    const hash = await exec(label, () => write({ abi: escrowAbi, address: ESCROW_ADDRESS as Address, functionName: fn, args: [id] }))
    if (hash) {
      toast.success(`${label} confirmed.`)
      void snap.refetch()
    }
  }

  const fundRest = async () => {
    const usdc = getUsdc(ARC_CHAIN_ID)
    if (!usdc) return
    const budget = parseUsdc(String(c.reward)) * BigInt(c.maxRecipients)
    const missing = budget - parseUsdc(String(c.funded))
    if (missing <= 0n) return
    const allowance = await publicClient.readContract({ abi: erc20Abi, address: usdc.address as Address, functionName: 'allowance', args: [account, ESCROW_ADDRESS as Address] })
    if (allowance < missing) {
      const ok = await exec('Approve USDC', () => write({ abi: erc20Abi, address: usdc.address as Address, functionName: 'approve', args: [ESCROW_ADDRESS as Address, missing] }))
      if (!ok) return
    }
    const hash = await exec('Fund escrow', () => write({ abi: escrowAbi, address: ESCROW_ADDRESS as Address, functionName: 'fund', args: [id, missing] }))
    if (hash) {
      toast.success('Escrow funded.')
      void snap.refetch()
    }
  }

  const ended = c.status === 'Cancelled' || c.status === 'Expired' || c.status === 'Completed'
  const unused = c.funded - c.paid
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {c.status === 'Awaiting funding' && <Button size="sm" variant="primary" disabled={busy} onClick={() => void fundRest()}>Fund escrow</Button>}
        {c.status === 'Active' && <Button size="sm" disabled={busy} onClick={() => void call('Pause', 'pause')}>Pause</Button>}
        {c.status === 'Paused' && <Button size="sm" disabled={busy} onClick={() => void call('Resume', 'unpause')}>Resume</Button>}
        {!ended && <Button size="sm" variant="danger" disabled={busy} onClick={() => void call('Cancel', 'cancel')}>Cancel</Button>}
        {ended && unused > 0 && <Button size="sm" disabled={busy} onClick={() => void call('Refund', 'refund')}>Refund unused</Button>}
      </div>
      <TxStatus state={state} />
    </div>
  )
}

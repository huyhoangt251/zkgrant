import { useState } from 'react'
import { useAccount } from 'wagmi'
import { useQuery } from '@tanstack/react-query'
import { isHex, type Address } from 'viem'
import { ESCROW_ADDRESS, publicClient } from '@/lib/chain'
import { escrowAbi } from '@/lib/escrow-abi'
import { useTx } from '@/lib/tx'
import type { Campaign } from '@/lib/types'
import { TxStatus } from './TxStatus'
import { Button, inputCls } from './ui'

interface Voucher {
  nullifier: `0x${string}`
  proofId: `0x${string}`
  expiry: string
  signature: `0x${string}`
}

function parseVoucher(text: string): Voucher | string {
  try {
    const v = JSON.parse(text) as Partial<Voucher>
    if (!v.nullifier || !isHex(v.nullifier) || v.nullifier.length !== 66) return 'nullifier must be a 32-byte hex string.'
    if (!v.proofId || !isHex(v.proofId) || v.proofId.length !== 66) return 'proofId must be a 32-byte hex string.'
    if (!v.expiry || !/^\d+$/.test(String(v.expiry))) return 'expiry must be a unix timestamp in seconds.'
    if (!v.signature || !isHex(v.signature)) return 'signature must be a hex string.'
    return { nullifier: v.nullifier, proofId: v.proofId, expiry: String(v.expiry), signature: v.signature }
  } catch {
    return 'Paste the voucher as JSON.'
  }
}

/** Live-mode claim. The voucher must be signed by the campaign verifier after it verified your attestation and DVC proof. */
export function ClaimPanel({ campaign }: { campaign: Campaign }) {
  const { address, isConnected } = useAccount()
  const { state, exec, write, busy } = useTx()
  const [text, setText] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const claimed = useQuery({
    queryKey: ['has-claimed', campaign.chainId, address],
    enabled: Boolean(address && campaign.chainId && ESCROW_ADDRESS),
    queryFn: () =>
      publicClient.readContract({ abi: escrowAbi, address: ESCROW_ADDRESS as Address, functionName: 'hasClaimed', args: [BigInt(campaign.chainId as number), address as Address] }),
  })

  const submit = async () => {
    const v = parseVoucher(text)
    if (typeof v === 'string') return setErr(v)
    setErr(null)
    await exec('Claim', () =>
      write({
        abi: escrowAbi,
        address: ESCROW_ADDRESS as Address,
        functionName: 'claim',
        args: [BigInt(campaign.chainId as number), v.nullifier, v.proofId, BigInt(v.expiry), v.signature],
      }),
    )
    void claimed.refetch()
  }

  return (
    <section className="card p-6">
      <h2 className="text-lg font-semibold">Claim your reward</h2>
      <p className="mt-1 text-sm text-mute text-pretty">
        After the campaign verifier has checked your attestation and proof, it issues a signed claim voucher bound to your wallet. Paste it here to receive the reward from escrow.
        The escrow only checks the verifier&apos;s signature, the nullifier and the campaign limits.
      </p>
      {claimed.data ? (
        <p className="mt-4 rounded-xl border border-mint/30 bg-mint/5 px-4 py-3 text-sm text-mint">This wallet has already claimed from this campaign.</p>
      ) : (
        <div className="mt-4 space-y-3">
          <textarea
            aria-label="Claim voucher JSON"
            rows={6}
            className={`${inputCls} py-3 font-mono text-xs`}
            placeholder={'{\n  "nullifier": "0x…",\n  "proofId": "0x…",\n  "expiry": "1767225600",\n  "signature": "0x…"\n}'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {err && <p className="text-xs text-rose">{err}</p>}
          <Button variant="primary" onClick={() => void submit()} disabled={!isConnected || busy || !text.trim()} loading={busy}>
            {isConnected ? 'Claim reward' : 'Connect a wallet to claim'}
          </Button>
          <TxStatus state={state} />
        </div>
      )}
    </section>
  )
}

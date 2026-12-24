import { useAccount, useReadContract } from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import { ExternalLink } from 'lucide-react'
import { erc20Abi, type Address } from 'viem'
import { TokenUSDC } from '@web3icons/react'
import { CapabilityChecklist } from '@/components/LiveGate'
import { Badge, Button, CopyMono, PageHeader, Skeleton, Stat } from '@/components/ui'
import { ARC_CHAIN_ID, ESCROW_ADDRESS } from '@/lib/chain'
import { usd } from '@/lib/format'
import { useStore } from '@/lib/store'
import { buildAddressExplorerUrl, getUsdc } from '@/onchain-facts'
import { Amount, usdcDecimalsFor } from '@/onchain-money'

function Balance() {
  const { address, isConnected, chainId } = useAccount()
  const usdc = getUsdc(ARC_CHAIN_ID)
  const { data, isLoading, isError } = useReadContract({
    abi: erc20Abi,
    address: usdc?.address as Address,
    functionName: 'balanceOf',
    args: [address as Address],
    chainId: ARC_CHAIN_ID,
    query: { enabled: Boolean(address && usdc) },
  })
  if (!isConnected) {
    return (
      <div className="card flex flex-col items-start gap-4 p-6">
        <p className="text-sm text-mute">Connect a wallet to see your USDC balance on Arc Testnet.</p>
        <ConnectKitButton.Custom>{({ show }) => <Button variant="primary" onClick={show}>Connect wallet</Button>}</ConnectKitButton.Custom>
      </div>
    )
  }
  return (
    <div className="card p-6">
      <div className="flex items-center gap-3"><TokenUSDC variant="branded" size={28} /><p className="label-caps">USDC balance, Arc Testnet</p></div>
      {isLoading ? <Skeleton className="mt-3 h-10 w-48" /> : isError ? <p className="mt-3 text-sm text-rose">Could not read the balance.</p> : (
        <p className="num mt-3 text-4xl font-semibold tracking-tight">{Amount.fromRaw(data ?? 0n, usdcDecimalsFor(ARC_CHAIN_ID)).toFixed(2)} <span className="text-lg text-mute">USDC</span></p>
      )}
      <p className="mt-2 text-xs text-mute">USDC is also the gas token on Arc. This single figure is the same pool you pay gas from, shown once in its 6-decimal ERC-20 view.</p>
      {chainId !== ARC_CHAIN_ID && <p className="mt-3 text-sm text-amber">Your wallet is on another network. Transactions will prompt a switch to Arc Testnet.</p>}
      <p className="mt-4 text-sm text-mute">Need testnet USDC? Use the <strong className="text-ink">Get test USDC</strong> button in the Arc Studio sidebar.</p>
    </div>
  )
}

export default function WalletFunding() {
  const mode = useStore((s) => s.mode)
  const simulated = useStore((s) => s.demo.simulatedBalance)
  const usdc = getUsdc(ARC_CHAIN_ID)
  return (
    <div>
      <PageHeader eyebrow="Wallet and funding" title="Your wallet and Live readiness" subtitle="Check your Arc Testnet balance and exactly which Live features are available." />
      {mode === 'demo' && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <Stat label="Simulated demo balance" value={usd(simulated)} sub="Not real USDC. Increases when you claim a demo reward." tone="lav" />
          <div className="card-flat p-4 text-sm text-mute"><Badge tone="amber">Demo</Badge><p className="mt-2">Demo Mode never touches your wallet. The balance below is your real testnet wallet, shown for reference.</p></div>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Balance />
        <div className="card p-6">
          <h2 className="text-base font-semibold">Contracts</h2>
          <dl className="mt-4 space-y-4 text-sm">
            <div><dt className="label-caps">ZKGrant escrow</dt><dd className="mt-1">{ESCROW_ADDRESS ? <div className="flex flex-wrap items-center gap-2"><CopyMono value={ESCROW_ADDRESS} label="escrow address" /><a className="inline-flex items-center gap-1 text-xs text-lav hover:underline" href={buildAddressExplorerUrl(ARC_CHAIN_ID, ESCROW_ADDRESS)} target="_blank" rel="noopener noreferrer">Explorer <ExternalLink size={12} /></a></div> : <span className="text-rose">VITE_ZKGRANT_ESCROW_ADDRESS is not set</span>}</dd></div>
            <div><dt className="label-caps">USDC (ERC-20 view, 6 decimals)</dt><dd className="mt-1">{usdc ? <CopyMono value={usdc.address} label="USDC address" /> : 'Unavailable'}</dd></div>
          </dl>
        </div>
      </div>
      <section className="mt-10">
        <h2 className="mb-1 text-lg font-semibold">Live capability checklist</h2>
        <p className="mb-4 text-sm text-mute">Live Mode only runs what is genuinely available. Anything unavailable is listed with the exact reason and is never simulated.</p>
        <CapabilityChecklist />
      </section>
    </div>
  )
}

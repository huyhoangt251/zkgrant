import { CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import type { TxState } from '@/lib/tx'
import { ARC_CHAIN_ID } from '@/lib/chain'
import { buildTxExplorerUrl } from '@/onchain-facts'

const COPY: Record<string, string> = {
  switching: 'Switch to Arc Testnet in your wallet…',
  wallet: 'Confirm in your wallet…',
  confirming: 'Waiting for confirmation on Arc Testnet…',
}

export function TxStatus({ state }: { state: TxState }) {
  if (state.phase === 'idle') return null
  const busy = state.phase in COPY
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
        state.phase === 'success' ? 'border-mint/30 bg-mint/5 text-mint' : state.phase === 'error' ? 'border-rose/30 bg-rose/5 text-rose' : 'border-line bg-panel text-mute'
      }`}
    >
      {busy && <Loader2 size={16} className="animate-spin" />}
      {state.phase === 'success' && <CheckCircle2 size={16} />}
      {state.phase === 'error' && <XCircle size={16} />}
      <span>
        {busy ? `${state.label ? state.label + ': ' : ''}${COPY[state.phase]}` : state.phase === 'success' ? `${state.label ?? 'Transaction'} confirmed.` : state.error}
      </span>
      {state.hash && (
        <a className="ml-auto inline-flex items-center gap-1 text-lav hover:underline" href={buildTxExplorerUrl(ARC_CHAIN_ID, state.hash)} target="_blank" rel="noopener noreferrer">
          View on explorer <ExternalLink size={13} />
        </a>
      )}
    </div>
  )
}

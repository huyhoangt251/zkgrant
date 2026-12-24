import { useCallback, useState } from 'react'
import { useAccount, useSwitchChain, useWriteContract } from 'wagmi'
import type { Hash } from 'viem'
import { ARC_CHAIN_ID, publicClient } from './chain'

export type TxPhase = 'idle' | 'switching' | 'wallet' | 'confirming' | 'success' | 'error'

export interface TxState {
  phase: TxPhase
  hash?: Hash
  error?: string
  label?: string
}

export function parseOnchainError(error: unknown): string {
  const e = error as { code?: number; shortMessage?: string; message?: string } | undefined
  const message = (e?.shortMessage ?? e?.message ?? '').toLowerCase()
  if (e?.code === 4001 || message.includes('user rejected') || message.includes('user denied')) return 'Transaction cancelled.'
  if (message.includes('insufficient funds') || message.includes('exceeds balance')) return 'Insufficient balance. Use the Get test USDC button in the Arc Studio sidebar, then try again.'
  const custom = /(CampaignCancelled|CampaignCompleted|CampaignExpired|CampaignNotFound|CampaignNotPaused|CampaignPaused|FundingExceedsBudget|InsufficientEscrow|InvalidSignature|NothingToRefund|NullifierAlreadyUsed|RecipientAlreadyClaimed|RefundNotAvailable|UnauthorizedOrganizer|VoucherExpired|UnexpectedBalanceDelta)/.exec(e?.message ?? '')
  if (custom) return `The escrow rejected this: ${custom[1]}.`
  if (message.includes('reverted')) return 'The escrow rejected this transaction. Check the campaign status and your inputs.'
  if (message.includes('network') || message.includes('timeout') || message.includes('fetch')) return 'Network issue. Check your connection and retry.'
  return 'Something went wrong. Please try again.'
}

/** Wallet transaction lifecycle bound to real wallet and receipt states. Never advances on a timer. */
export function useTx() {
  const { chainId, isConnected } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const [state, setState] = useState<TxState>({ phase: 'idle' })

  const exec = useCallback(
    async (label: string, fn: () => Promise<Hash>): Promise<Hash | undefined> => {
      if (!isConnected) {
        setState({ phase: 'error', error: 'Connect your wallet to continue.', label })
        return undefined
      }
      try {
        if (chainId !== ARC_CHAIN_ID) {
          setState({ phase: 'switching', label })
          await switchChainAsync({ chainId: ARC_CHAIN_ID })
        }
        setState({ phase: 'wallet', label })
        const hash = await fn()
        setState({ phase: 'confirming', hash, label })
        const receipt = await publicClient.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') {
          setState({ phase: 'error', hash, error: 'The transaction was mined but reverted.', label })
          return undefined
        }
        setState({ phase: 'success', hash, label })
        return hash
      } catch (err) {
        const msg = parseOnchainError(err)
        setState(msg === 'Transaction cancelled.' ? { phase: 'idle' } : { phase: 'error', error: msg, label })
        return undefined
      }
    },
    [chainId, isConnected, switchChainAsync],
  )

  return { state, exec, write: writeContractAsync, reset: () => setState({ phase: 'idle' }), busy: ['switching', 'wallet', 'confirming'].includes(state.phase) }
}

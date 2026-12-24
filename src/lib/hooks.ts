import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAccount } from 'wagmi'
import { ARC_CHAIN_ID, ESCROW_ADDRESS, PRIMUS_APP_ID, PRIMUS_TEMPLATE_ID, fetchSnapshot, publicClient } from './chain'
import { useStore } from './store'
import type { Mode } from './types'

export function useMode(): Mode {
  return useStore((s) => s.mode)
}

export function useChainSnapshot(enabled: boolean) {
  return useQuery({
    queryKey: ['zkgrant-snapshot'],
    queryFn: fetchSnapshot,
    enabled,
    refetchInterval: 30_000,
    retry: 1,
  })
}

export function useCampaigns() {
  const mode = useMode()
  const demo = useStore((s) => s.demo.campaigns)
  const q = useChainSnapshot(mode === 'live')
  return useMemo(
    () => ({
      mode,
      campaigns: (mode === 'demo' ? demo : (q.data?.campaigns ?? [])),
      loading: mode === 'live' && q.isLoading,
      error: mode === 'live' && q.error ? (q.error).message : null,
      refetch: q.refetch,
      snapshot: mode === 'live' ? q.data : undefined,
    }),
    [mode, demo, q.data, q.isLoading, q.error, q.refetch],
  )
}

export function useCampaign(id: string | undefined) {
  const r = useCampaigns()
  const campaign = r.campaigns.find((c) => c.id === id)
  return { ...r, campaign }
}

export type CapState = 'ready' | 'unavailable' | 'checking'

export interface Capability {
  id: string
  label: string
  state: CapState
  reason: string
  /** required to apply for grants (attestation + proof) */
  gatesApply: boolean
  /** required to create / fund / manage campaigns */
  gatesEscrow: boolean
}

interface Probe {
  rpc: { ok: boolean; reason: string }
  escrow: { ok: boolean; reason: string }
  verifier: { ok: boolean; dvc: boolean; reason: string }
}

async function probe(): Promise<Probe> {
  const out: Probe = {
    rpc: { ok: false, reason: '' },
    escrow: { ok: false, reason: '' },
    verifier: { ok: false, dvc: false, reason: '' },
  }
  try {
    const block = await publicClient.getBlockNumber()
    out.rpc = { ok: true, reason: `Arc Testnet RPC reachable (head block ${block.toString()}).` }
  } catch (e) {
    out.rpc = { ok: false, reason: `Arc Testnet RPC unreachable: ${(e as Error).message.slice(0, 120)}` }
  }
  if (!ESCROW_ADDRESS) {
    out.escrow = { ok: false, reason: 'VITE_ZKGRANT_ESCROW_ADDRESS is not set, so no escrow contract is configured.' }
  } else if (!out.rpc.ok) {
    out.escrow = { ok: false, reason: 'Cannot check the escrow contract because the RPC is unreachable.' }
  } else {
    try {
      const code = await publicClient.getCode({ address: ESCROW_ADDRESS })
      out.escrow =
        code && code !== '0x'
          ? { ok: true, reason: 'Escrow contract has code at the configured address on Arc Testnet.' }
          : { ok: false, reason: 'No contract code at the configured escrow address on Arc Testnet.' }
    } catch (e) {
      out.escrow = { ok: false, reason: `Escrow lookup failed: ${(e as Error).message.slice(0, 120)}` }
    }
  }
  try {
    const res = await fetch('/api/zkgrant/health', { headers: { accept: 'application/json' } })
    const type = res.headers.get('content-type') ?? ''
    if (res.ok && type.includes('application/json')) {
      const body = (await res.json()) as { service?: string; ok?: boolean; dvc?: boolean }
      if (body.service === 'zkgrant-verifier' && body.ok) {
        out.verifier = { ok: true, dvc: Boolean(body.dvc), reason: 'Verifier service responded.' }
      } else {
        out.verifier = { ok: false, dvc: false, reason: 'Health endpoint responded but did not identify as the ZKGrant verifier.' }
      }
    } else {
      out.verifier = {
        ok: false,
        dvc: false,
        reason:
          'No verifier service is reachable at /api/zkgrant/health. This build ships no backend, and the Primus app secret must be held server-side.',
      }
    }
  } catch {
    out.verifier = { ok: false, dvc: false, reason: 'Verifier service request failed (no backend is running).' }
  }
  return out
}

export function useCapabilities() {
  const { isConnected, chainId } = useAccount()
  const q = useQuery({ queryKey: ['zkgrant-capabilities'], queryFn: probe, staleTime: 15_000, retry: 0 })

  const items = useMemo<Capability[]>(() => {
    const pending = q.isLoading
    const p = q.data
    const st = (ok: boolean | undefined): CapState => (pending ? 'checking' : ok ? 'ready' : 'unavailable')
    const wallet = isConnected && chainId === ARC_CHAIN_ID
    const primusMissing = [!PRIMUS_APP_ID && 'VITE_PRIMUS_APP_ID', !PRIMUS_TEMPLATE_ID && 'VITE_PRIMUS_TEMPLATE_ID'].filter(Boolean)
    const primusOk = primusMissing.length === 0
    return [
      { id: 'rpc', label: 'Arc Testnet RPC', state: st(p?.rpc.ok), reason: p?.rpc.reason ?? 'Checking…', gatesApply: false, gatesEscrow: true },
      { id: 'escrow', label: 'ZKGrant escrow contract', state: st(p?.escrow.ok), reason: p?.escrow.reason ?? 'Checking…', gatesApply: false, gatesEscrow: true },
      {
        id: 'wallet',
        label: 'Wallet on Arc Testnet',
        state: wallet ? 'ready' : 'unavailable',
        reason: wallet ? 'Wallet connected on Arc Testnet.' : isConnected ? 'Connected wallet is on another network. Switch to Arc Testnet.' : 'No wallet connected.',
        gatesApply: true,
        gatesEscrow: true,
      },
      {
        id: 'primus',
        label: 'Primus zkTLS configuration',
        state: primusOk ? 'ready' : 'unavailable',
        reason: primusOk
          ? 'Primus app ID and template ID are set. The app secret is only ever used by a server.'
          : `Missing ${primusMissing.join(' and ')}. A Primus app ID, app secret and attestation template are required for real attestations.`,
        gatesApply: true,
        gatesEscrow: false,
      },
      {
        id: 'sdk',
        label: 'Primus SDK integration in this build',
        state: 'unavailable',
        reason:
          'This build does not bundle the Primus zkTLS SDK or implement the attestation request, attestation verification and DVC proof calls. They are added together with a verifier service (see Docs, Primus integration).',
        gatesApply: true,
        gatesEscrow: false,
      },
      {
        id: 'verifier',
        label: 'Verifier service (signs attestation requests, verifies results, issues claim vouchers)',
        state: st(p?.verifier.ok),
        reason: p?.verifier.reason ?? 'Checking…',
        gatesApply: true,
        gatesEscrow: false,
      },
      {
        id: 'dvc',
        label: 'DVC verifiable computation',
        state: pending ? 'checking' : p?.verifier.ok && p.verifier.dvc ? 'ready' : 'unavailable',
        reason: pending
          ? 'Checking…'
          : p?.verifier.ok && p.verifier.dvc
            ? 'Verifier service reports a DVC program is configured.'
            : 'No DVC program is configured, and DVC proofs are produced and checked by the verifier service, which is not available.',
        gatesApply: true,
        gatesEscrow: false,
      },
    ]
  }, [q.data, q.isLoading, isConnected, chainId])

  const ready = (gate: 'gatesApply' | 'gatesEscrow') => items.filter((i) => i[gate]).every((i) => i.state === 'ready')
  return {
    items,
    loading: q.isLoading,
    applyReady: ready('gatesApply'),
    escrowReady: ready('gatesEscrow'),
    refetch: q.refetch,
    blockers: (gate: 'gatesApply' | 'gatesEscrow') => items.filter((i) => i[gate] && i.state !== 'ready'),
  }
}

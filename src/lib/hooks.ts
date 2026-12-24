import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAccount } from 'wagmi'
import { ARC_CHAIN_ID, ESCROW_ADDRESS, PRIMUS_APP_ID, PRIMUS_TEMPLATE_ID, fetchSnapshot, publicClient } from './chain'
import { fetchHealth, primusExtensionPresent } from './primus'
import type { HealthResponse } from './verifier-types'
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
  /** required to generate and verify an attestation */
  gatesApply: boolean
  /** required to create / fund / manage campaigns */
  gatesEscrow: boolean
  /** required to submit an application for settlement (everything for apply, plus DVC) */
  gatesSubmit: boolean
}

interface Probe {
  rpc: { ok: boolean; reason: string }
  escrow: { ok: boolean; reason: string }
  health: HealthResponse | null
}

async function probe(): Promise<Probe> {
  const out: Probe = { rpc: { ok: false, reason: '' }, escrow: { ok: false, reason: '' }, health: null }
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
  out.health = await fetchHealth()
  return out
}

/** Primus Extension injects window.primus, sometimes after page load, so check for a few seconds. */
export function useExtensionPresent(): boolean {
  const [present, setPresent] = useState(primusExtensionPresent())
  useEffect(() => {
    if (present) return
    let tries = 0
    const t = setInterval(() => {
      tries += 1
      if (primusExtensionPresent()) {
        setPresent(true)
        clearInterval(t)
      } else if (tries >= 8) clearInterval(t)
    }, 750)
    return () => clearInterval(t)
  }, [present])
  return present
}

export function useCapabilities() {
  const { isConnected, chainId } = useAccount()
  const extension = useExtensionPresent()
  const q = useQuery({ queryKey: ['zkgrant-capabilities'], queryFn: probe, staleTime: 15_000, retry: 0 })

  const items = useMemo<Capability[]>(() => {
    const pending = q.isLoading
    const p = q.data
    const h = p?.health ?? null
    const st = (ok: boolean | undefined): CapState => (pending ? 'checking' : ok ? 'ready' : 'unavailable')
    const wallet = isConnected && chainId === ARC_CHAIN_ID
    const primusMissing = [!PRIMUS_APP_ID && 'VITE_PRIMUS_APP_ID', !PRIMUS_TEMPLATE_ID && 'VITE_PRIMUS_TEMPLATE_ID'].filter(Boolean)
    const primusOk = primusMissing.length === 0
    const verifierReason = pending
      ? 'Checking…'
      : !h
        ? 'No verifier service is reachable at /api/zkgrant/health. Deploy the Netlify Function (netlify/functions/zkgrant.mts) or run `bun run server` locally.'
        : h.ok
          ? 'Verifier is configured: it signs attestation requests, verifies attestations, reads public GitHub data and evaluates policies.'
          : `Verifier is reachable but not configured. Missing server environment: ${h.missing.join('; ')}.`
    const mk = (
      id: string,
      label: string,
      state: CapState,
      reason: string,
      g: { apply?: boolean; escrow?: boolean; submit?: boolean },
    ): Capability => ({ id, label, state, reason, gatesApply: Boolean(g.apply), gatesEscrow: Boolean(g.escrow), gatesSubmit: Boolean(g.submit) })
    return [
      mk('rpc', 'Arc Testnet RPC', st(p?.rpc.ok), p?.rpc.reason ?? 'Checking…', { escrow: true }),
      mk('escrow', 'ZKGrant escrow contract', st(p?.escrow.ok), p?.escrow.reason ?? 'Checking…', { escrow: true }),
      mk(
        'wallet',
        'Wallet on Arc Testnet',
        wallet ? 'ready' : 'unavailable',
        wallet ? 'Wallet connected on Arc Testnet.' : isConnected ? 'Connected wallet is on another network. Switch to Arc Testnet.' : 'No wallet connected.',
        { apply: true, escrow: true, submit: true },
      ),
      mk(
        'extension',
        'Primus Extension',
        extension ? 'ready' : 'unavailable',
        extension
          ? 'Primus Extension detected in this browser (window.primus).'
          : 'Primus Extension not detected in this browser. Install and enable it from the Chrome Web Store, then reload this page.',
        { apply: true, submit: true },
      ),
      mk(
        'primus',
        'Primus app and template configuration',
        primusOk ? 'ready' : 'unavailable',
        primusOk
          ? 'VITE_PRIMUS_APP_ID and VITE_PRIMUS_TEMPLATE_ID are set. The app secret is only used by the verifier service.'
          : `Missing ${primusMissing.join(' and ')}. A Primus app ID and attestation template ID are required.`,
        { apply: true, submit: true },
      ),
      mk('sdk', 'Primus zkTLS JS SDK', 'ready', 'The official @primuslabs/zktls-js-sdk is bundled and used for init, request generation and attestation.', {}),
      mk('verifier', 'Verifier service (request signing, attestation verification, GitHub check)', st(h?.ok), verifierReason, { apply: true, submit: true }),
      mk(
        'dvc',
        'DVC proof generation',
        'unavailable',
        'Not integrated. Eligibility is evaluated deterministically by the verifier and is labeled "locally evaluated", never "DVC-proven". Applications cannot be submitted for settlement until DVC proofs are integrated.',
        { submit: true },
      ),
    ]
  }, [q.data, q.isLoading, isConnected, chainId, extension])

  type Gate = 'gatesApply' | 'gatesEscrow' | 'gatesSubmit'
  const ready = (gate: Gate) => items.filter((i) => i[gate]).every((i) => i.state === 'ready')
  return {
    items,
    loading: q.isLoading,
    applyReady: ready('gatesApply'),
    escrowReady: ready('gatesEscrow'),
    refetch: q.refetch,
    blockers: (gate: Gate) => items.filter((i) => i[gate] && i.state !== 'ready'),
  }
}

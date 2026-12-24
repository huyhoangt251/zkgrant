import { useSyncExternalStore } from 'react'
import { seedApplications, seedCampaigns, seedProofs } from './demo-data'
import type { Application, Campaign, ConnectedSource, Mode, ProofRecord } from './types'

export interface Settings {
  organizerName: string
  /** Address the organizer designates to sign claim vouchers by default (Live mode). Empty means "use my wallet". */
  defaultVerifier: string
  demoProfile: string
  reducedMotion: boolean
}

interface State {
  mode: Mode
  settings: Settings
  demo: {
    campaigns: Campaign[]
    applications: Application[]
    proofs: ProofRecord[]
    sources: ConnectedSource[]
    /** simulated balance of the demo applicant wallet, in USDC */
    simulatedBalance: number
  }
  /** Unpublished drafts. Drafts live only in this browser. */
  drafts: Campaign[]
}

const KEY = 'zkgrant.v1'

function fresh(): State {
  const applications = seedApplications()
  return {
    mode: 'demo',
    settings: { organizerName: 'Your organization', defaultVerifier: '', demoProfile: 'established', reducedMotion: false },
    demo: { campaigns: seedCampaigns(), applications, proofs: seedProofs(applications), sources: [], simulatedBalance: 0 },
    drafts: [],
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as State
      if (parsed?.demo?.campaigns && parsed.settings) return parsed
    }
  } catch {
    /* fall through to a fresh state */
  }
  return fresh()
}

let state: State = load()
const listeners = new Set<() => void>()

function commit(next: State) {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* storage unavailable: keep in memory */
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state))
}

export const getState = () => state

export const actions = {
  setMode(mode: Mode) {
    commit({ ...state, mode })
  },
  updateSettings(patch: Partial<Settings>) {
    commit({ ...state, settings: { ...state.settings, ...patch } })
  },
  addDemoCampaign(c: Campaign) {
    commit({ ...state, demo: { ...state.demo, campaigns: [c, ...state.demo.campaigns] } })
  },
  updateDemoCampaign(id: string, patch: Partial<Campaign>) {
    commit({
      ...state,
      demo: { ...state.demo, campaigns: state.demo.campaigns.map((c) => (c.id === id ? { ...c, ...patch } : c)) },
    })
  },
  saveDraft(c: Campaign) {
    const others = state.drafts.filter((d) => d.id !== c.id)
    commit({ ...state, drafts: [c, ...others] })
  },
  removeDraft(id: string) {
    commit({ ...state, drafts: state.drafts.filter((d) => d.id !== id) })
  },
  addDemoApplication(a: Application, p?: ProofRecord) {
    commit({
      ...state,
      demo: {
        ...state.demo,
        applications: [a, ...state.demo.applications],
        proofs: p ? [p, ...state.demo.proofs] : state.demo.proofs,
      },
    })
  },
  updateDemoApplication(id: string, patch: Partial<Application>) {
    commit({
      ...state,
      demo: { ...state.demo, applications: state.demo.applications.map((a) => (a.id === id ? { ...a, ...patch } : a)) },
    })
  },
  updateDemoProof(id: string, patch: Partial<ProofRecord>) {
    commit({ ...state, demo: { ...state.demo, proofs: state.demo.proofs.map((p) => (p.id === id ? { ...p, ...patch } : p)) } })
  },
  connectDemoSource(s: ConnectedSource) {
    commit({ ...state, demo: { ...state.demo, sources: [...state.demo.sources.filter((x) => x.sourceId !== s.sourceId), s] } })
  },
  disconnectDemoSource(sourceId: string) {
    commit({ ...state, demo: { ...state.demo, sources: state.demo.sources.filter((x) => x.sourceId !== sourceId) } })
  },
  addSimulatedBalance(n: number) {
    commit({ ...state, demo: { ...state.demo, simulatedBalance: state.demo.simulatedBalance + n } })
  },
  resetDemo() {
    const f = fresh()
    commit({ ...state, demo: f.demo })
  },
}

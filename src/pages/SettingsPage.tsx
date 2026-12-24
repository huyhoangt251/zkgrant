import { toast } from 'sonner'
import { Badge, Button, Field, PageHeader, inputCls } from '@/components/ui'
import { DEPLOY_BLOCK, ESCROW_ADDRESS, PRIMUS_APP_ID, PRIMUS_TEMPLATE_ID } from '@/lib/chain'
import { DEMO_PROFILES } from '@/lib/demo-data'
import { actions, useStore } from '@/lib/store'
import { isAddress } from 'viem'

export default function SettingsPage() {
  const s = useStore((x) => x.settings)
  const mode = useStore((x) => x.mode)
  const verifierBad = s.defaultVerifier !== '' && !isAddress(s.defaultVerifier)
  const flag = (ok: boolean) => <Badge tone={ok ? 'mint' : 'rose'}>{ok ? 'Set' : 'Not set'}</Badge>
  return (
    <div>
      <PageHeader eyebrow="Settings" title="Preferences" subtitle="Stored in this browser only." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-5 p-6">
          <h2 className="text-base font-semibold">Organizer defaults</h2>
          <Field label="Organizer name" htmlFor="on"><input id="on" className={inputCls} value={s.organizerName} onChange={(e) => actions.updateSettings({ organizerName: e.target.value })} /></Field>
          <Field label="Default verifier address" htmlFor="dv" error={verifierBad ? 'Enter a valid 0x address.' : undefined} hint="Pre-fills new Live campaigns. Whoever controls this key can authorize payouts for them.">
            <input id="dv" className={`${inputCls} font-mono`} value={s.defaultVerifier} placeholder="0x…" onChange={(e) => actions.updateSettings({ defaultVerifier: e.target.value.trim() })} />
          </Field>
        </section>

        <section className="card space-y-5 p-6">
          <h2 className="text-base font-semibold">Demo Mode</h2>
          <Field label="Synthetic applicant profile" htmlFor="dp" hint="Choose which synthetic profile the Verification Center uses.">
            <select id="dp" className={inputCls} value={s.demoProfile} onChange={(e) => actions.updateSettings({ demoProfile: e.target.value })}>
              {DEMO_PROFILES.map((p) => <option key={p.id} value={p.id}>{p.label}: {p.blurb}</option>)}
            </select>
          </Field>
          <Button variant="danger" onClick={() => { actions.resetDemo(); toast.success('Demo data reset.') }}>Reset demo data</Button>
          <p className="text-xs text-mute">Currently in {mode === 'demo' ? 'Demo' : 'Live'} Mode. Reset only affects synthetic demo records.</p>
        </section>

        <section className="card p-6 lg:col-span-2">
          <h2 className="text-base font-semibold">Live configuration (read-only)</h2>
          <ul className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <li className="flex items-center justify-between rounded-xl border border-line bg-panel px-4 py-3">VITE_ZKGRANT_ESCROW_ADDRESS {flag(Boolean(ESCROW_ADDRESS))}</li>
            <li className="flex items-center justify-between rounded-xl border border-line bg-panel px-4 py-3">VITE_ZKGRANT_DEPLOY_BLOCK {flag(DEPLOY_BLOCK !== undefined)}</li>
            <li className="flex items-center justify-between rounded-xl border border-line bg-panel px-4 py-3">VITE_PRIMUS_APP_ID {flag(Boolean(PRIMUS_APP_ID))}</li>
            <li className="flex items-center justify-between rounded-xl border border-line bg-panel px-4 py-3">VITE_PRIMUS_TEMPLATE_ID {flag(Boolean(PRIMUS_TEMPLATE_ID))}</li>
          </ul>
          <p className="mt-3 text-xs text-mute">Values are never displayed. Secrets such as the Primus app secret belong on a server and are not read by this app.</p>
        </section>
      </div>
    </div>
  )
}

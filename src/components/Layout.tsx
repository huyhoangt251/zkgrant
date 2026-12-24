import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ConnectKitButton } from 'connectkit'
import { FlaskConical, Menu, Radio, Settings, Wallet, X } from 'lucide-react'
import { clsx } from 'clsx'
import { Wordmark } from './Logo'
import { actions } from '@/lib/store'
import { useMode } from '@/lib/hooks'
import { short } from '@/lib/format'

const NAV = [
  { to: '/grants', label: 'Grants' },
  { to: '/create', label: 'Create' },
  { to: '/verify', label: 'Verify' },
  { to: '/applicant', label: 'Applicant' },
  { to: '/organizer', label: 'Organizer' },
  { to: '/proofs', label: 'Proofs' },
  { to: '/transparency', label: 'Transparency' },
  { to: '/docs', label: 'Docs' },
]

function ModeSwitch() {
  const mode = useMode()
  return (
    <div role="group" aria-label="Data mode" className="inline-flex rounded-xl border border-line bg-panel p-0.5 text-[13px] font-medium">
      <button
        onClick={() => actions.setMode('demo')}
        aria-pressed={mode === 'demo'}
        className={clsx('inline-flex min-h-9 items-center gap-1.5 rounded-[10px] px-3 transition', mode === 'demo' ? 'bg-amber/15 text-amber' : 'text-mute hover:text-ink')}
      >
        <FlaskConical size={14} /> Demo
      </button>
      <button
        onClick={() => actions.setMode('live')}
        aria-pressed={mode === 'live'}
        className={clsx('inline-flex min-h-9 items-center gap-1.5 rounded-[10px] px-3 transition', mode === 'live' ? 'bg-cyan/15 text-cyan' : 'text-mute hover:text-ink')}
      >
        <Radio size={14} /> Live
      </button>
    </div>
  )
}

export function ModeBanner() {
  const mode = useMode()
  return mode === 'demo' ? (
    <div className="border-b border-amber/25 bg-amber/10 px-4 py-1.5 text-center text-xs text-amber" role="status">
      <strong className="font-semibold tracking-wide">DEMO MODE</strong>
      <span className="text-amber/80"> · Synthetic data and a simulated workflow. No real attestations, proofs or transactions.</span>
    </div>
  ) : (
    <div className="border-b border-cyan/25 bg-cyan/10 px-4 py-1.5 text-center text-xs text-cyan" role="status">
      <strong className="font-semibold tracking-wide">LIVE MODE</strong>
      <span className="text-cyan/80"> · Arc Testnet. Only real onchain data is shown. Unavailable features are listed, never simulated.</span>
    </div>
  )
}

function WalletButton({ compact }: { compact?: boolean }) {
  return (
    <ConnectKitButton.Custom>
      {({ isConnected, show, address }) => (
        <button
          onClick={show}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-card px-3 text-[13px] font-medium text-ink transition hover:border-violet/60"
        >
          <Wallet size={15} className="text-lav" />
          {isConnected && address ? <span className="font-mono">{short(address)}</span> : compact ? 'Connect' : 'Connect wallet'}
        </button>
      )}
    </ConnectKitButton.Custom>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-violet focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-xl">
        <ModeBanner />
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="ZKGrant home">
            <Wordmark />
          </Link>
          <nav className="ml-4 hidden items-center gap-0.5 xl:flex" aria-label="Primary">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  clsx('rounded-lg px-3 py-2 text-[13.5px] font-medium transition', isActive ? 'bg-violet/15 text-lav' : 'text-mute hover:text-ink')
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <ModeSwitch />
            </div>
            <div className="hidden sm:block">
              <WalletButton />
            </div>
            <Link to="/settings" aria-label="Settings" className="hidden min-h-10 min-w-10 place-items-center rounded-xl text-mute hover:bg-white/5 hover:text-ink sm:grid">
              <Settings size={18} />
            </Link>
            <button
              className="grid min-h-10 min-w-10 place-items-center rounded-xl border border-line text-ink xl:hidden"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {open && (
          <div className="border-t border-line bg-bg px-4 pb-5 pt-3 xl:hidden">
            <div className="mb-3 flex items-center gap-2 sm:hidden">
              <ModeSwitch />
              <WalletButton compact />
            </div>
            <nav className="grid grid-cols-2 gap-1" aria-label="Mobile" onClick={() => setOpen(false)}>
              {[...NAV, { to: '/wallet', label: 'Wallet & Funding' }, { to: '/settings', label: 'Settings' }].map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  className={({ isActive }) => clsx('rounded-lg px-3 py-3 text-sm font-medium', isActive ? 'bg-violet/15 text-lav' : 'text-mute')}
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
          </div>
        )}
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
        {children}
      </main>
      <Footer />
    </div>
  )
}

function Footer() {
  return (
    <footer className="border-t border-line bg-panel/60">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Wordmark />
          <p className="mt-3 text-sm font-medium text-lav">Verify. Qualify. Fund.</p>
          <p className="mt-3 max-w-sm text-xs leading-relaxed text-mute">
            ZKGrant is an independent ecosystem project. It uses Primus Labs technology concepts and settles in USDC on Arc Testnet, but it is not
            endorsed by, affiliated with, or operated by Primus, Arc or Circle.
          </p>
        </div>
        <FooterCol title="Product" links={[['/grants', 'Marketplace'], ['/create', 'Create a grant'], ['/verify', 'Verification Center'], ['/transparency', 'Transparency']]} />
        <FooterCol title="Dashboards" links={[['/applicant', 'Applicant'], ['/organizer', 'Organizer'], ['/proofs', 'Proof Explorer'], ['/wallet', 'Wallet & Funding']]} />
        <FooterCol title="Learn" links={[['/docs', 'Docs'], ['/docs/privacy', 'Privacy model'], ['/docs/trust', 'Settlement trust model'], ['/docs/limitations', 'Known limitations']]} />
      </div>
      <div className="border-t border-line px-4 py-4 text-center text-xs text-mute">
        Testnet software. Testnet USDC has no monetary value. Not financial or legal advice.
      </div>
    </footer>
  )
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="label-caps mb-3">{title}</p>
      <ul className="space-y-2 text-sm">
        {links.map(([to, label]) => (
          <li key={to}>
            <Link to={to} className="text-mute hover:text-ink">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

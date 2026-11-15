import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Icon } from './components/Icon'
import { ToastProvider } from './components/Toast'
import { StatusPill } from './components/ui'
import { useApi } from './hooks/useApi'
import { classNames } from './lib/format'
import ActiveDirectory from './pages/ActiveDirectory'
import AuditLog from './pages/AuditLog'
import Dashboard from './pages/Dashboard'
import HostDetail from './pages/HostDetail'
import Hosts from './pages/Hosts'
import Scripts from './pages/Scripts'
import SettingsPage from './pages/SettingsPage'
import type { HostSummary, Settings, SystemInfo } from './types'

type Route = 'dashboard' | 'hosts' | 'scripts' | 'ad' | 'audit' | 'settings'

const ROUTES: Route[] = ['dashboard', 'hosts', 'scripts', 'ad', 'audit', 'settings']

const TITLES: Record<Route, { title: string; subtitle: string }> = {
  dashboard: { title: 'Översikt', subtitle: 'Hälsa, larm och kapacitet för hela datorparken' },
  hosts: { title: 'Datorer', subtitle: 'Inventarium, status och fjärråtkomst' },
  scripts: { title: 'Skript', subtitle: 'Kör PowerShell mot en eller flera datorer' },
  ad: { title: 'Active Directory', subtitle: 'Användare, grupper och datorobjekt' },
  audit: { title: 'Logg', subtitle: 'Spårbarhet för alla åtgärder i verktyget' },
  settings: { title: 'Inställningar', subtitle: 'Läge, tröskelvärden och systeminformation' },
}

function currentRoute(): Route {
  const value = window.location.hash.replace(/^#\/?/, '')
  return (ROUTES as string[]).includes(value) ? (value as Route) : 'dashboard'
}

function initials(value: string): string {
  const parts = value.split(/[._\s-]+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
}

function AppInner() {
  const [route, setRoute] = useState<Route>(currentRoute)
  const [hostId, setHostId] = useState<string | null>(null)
  const [scriptTargets, setScriptTargets] = useState<string[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [query, setQuery] = useState('')

  const system = useApi<SystemInfo>('/system')
  const settingsState = useApi<{ settings: Settings }>('/settings', { interval: 60_000 })
  const hostIndex = useApi<{ hosts: HostSummary[] }>('/hosts', { interval: 60_000 })
  const refreshMs = Math.max(5, settingsState.data?.settings.refreshSeconds ?? 20) * 1000

  useEffect(() => {
    const onHashChange = () => {
      setRoute(currentRoute())
      setSidebarOpen(false)
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = (next: Route) => {
    setRoute(next)
    setSidebarOpen(false)
    if (currentRoute() !== next) {
      window.location.hash = `#/${next}`
    }
  }

  const openHost = (id: string) => {
    setHostId(id)
    setQuery('')
  }

  const runOnHost = (id: string) => {
    setScriptTargets([id])
    setHostId(null)
    navigate('scripts')
  }

  const searchResults = useMemo(() => {
    const value = query.trim().toLowerCase()
    if (!value) return []
    return (hostIndex.data?.hosts ?? [])
      .filter(
        (host) =>
          host.hostname.toLowerCase().includes(value) ||
          host.fqdn.toLowerCase().includes(value) ||
          host.ip.includes(value) ||
          host.site.toLowerCase().includes(value),
      )
      .slice(0, 7)
  }, [query, hostIndex.data])

  const mode = system.data?.mode ?? 'demo'
  const problemHosts = (hostIndex.data?.hosts ?? []).filter((host) => host.status !== 'online').length
  const title = TITLES[route]

  const pages: Record<Route, ReactNode> = {
    dashboard: (
      <Dashboard
        onOpenHost={openHost}
        onNavigate={navigate}
        onRunScript={() => navigate('scripts')}
        refreshMs={refreshMs}
      />
    ),
    hosts: <Hosts onOpenHost={openHost} onRunScript={runOnHost} refreshMs={refreshMs} />,
    scripts: <Scripts targets={scriptTargets} setTargets={setScriptTargets} />,
    ad: <ActiveDirectory />,
    audit: <AuditLog />,
    settings: (
      <SettingsPage
        onChanged={() => {
          system.reload()
          settingsState.reload()
        }}
      />
    ),
  }

  return (
    <div className="app-shell">
      <aside className={classNames('sidebar', sidebarOpen && 'open')}>
        <div className="brand">
          <div className="brand-mark">
            <Icon name="terminal" size={19} />
          </div>
          <div className="brand-text">
            <div className="brand-name">ClientOps</div>
            <div className="brand-sub">Config Manager</div>
          </div>
        </div>

        <nav className="nav">
          <div className="nav-label">Drift</div>
          <button
            type="button"
            className={classNames('nav-item', route === 'dashboard' && 'active')}
            onClick={() => navigate('dashboard')}
          >
            <Icon name="dashboard" />
            <span>Översikt</span>
          </button>
          <button
            type="button"
            className={classNames('nav-item', route === 'hosts' && 'active')}
            onClick={() => navigate('hosts')}
          >
            <Icon name="monitor" />
            <span>Datorer</span>
            {problemHosts > 0 && <em className="nav-badge">{problemHosts}</em>}
          </button>
          <button
            type="button"
            className={classNames('nav-item', route === 'scripts' && 'active')}
            onClick={() => navigate('scripts')}
          >
            <Icon name="terminal" />
            <span>Skript</span>
          </button>

          <div className="nav-label">Katalog</div>
          <button
            type="button"
            className={classNames('nav-item', route === 'ad' && 'active')}
            onClick={() => navigate('ad')}
          >
            <Icon name="users" />
            <span>Active Directory</span>
          </button>
          <button
            type="button"
            className={classNames('nav-item', route === 'audit' && 'active')}
            onClick={() => navigate('audit')}
          >
            <Icon name="log" />
            <span>Logg</span>
          </button>

          <div className="nav-label">System</div>
          <button
            type="button"
            className={classNames('nav-item', route === 'settings' && 'active')}
            onClick={() => navigate('settings')}
          >
            <Icon name="settings" />
            <span>Inställningar</span>
          </button>
        </nav>

        <div className="sidebar-foot">
          <div className="mode-card">
            <div className="mode-card-top">
              <span>Läge</span>
              <span className={classNames('pill', mode === 'live' ? 'pill-online' : 'pill-info')}>
                <span className="pill-dot" />
                {mode === 'live' ? 'Live' : 'Demo'}
              </span>
            </div>
            <strong>{mode === 'live' ? 'WinRM + Active Directory' : 'Demodata'}</strong>
            <p>
              {mode === 'live'
                ? 'Hämtar data från riktiga datorer. Kräver WinRM och rätt behörigheter.'
                : 'Fejkad men realistisk data så du kan utforska verktyget utan domän.'}
            </p>
          </div>
          <div className="user-chip">
            <div className="avatar">{initials(system.data?.user ?? '?')}</div>
            <div className="user-meta">
              <strong>{system.data?.user ?? '—'}</strong>
              <span>{system.data?.host ?? 'laddar…'}</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label="Meny"
            onClick={() => setSidebarOpen((value) => !value)}
          >
            <Icon name="dashboard" size={19} />
          </button>

          <div className="page-title">
            <h1>{title.title}</h1>
            <p>{title.subtitle}</p>
          </div>

          <div className="topbar-right">
            <div className="global-search">
              <div className="search-field">
                <Icon name="search" size={15} />
                <input
                  className="input"
                  type="search"
                  placeholder="Sök dator eller IP…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setQuery('')
                  }}
                  aria-label="Sök dator"
                />
              </div>
              {query.trim() && (
                <div className="search-results">
                  {searchResults.length === 0 && <div className="search-empty">Inga datorer matchade.</div>}
                  {searchResults.map((host) => (
                    <button
                      key={host.hostId}
                      type="button"
                      className="search-result"
                      onClick={() => openHost(host.hostId)}
                    >
                      <Icon name={host.role === 'server' ? 'server' : host.role === 'laptop' ? 'laptop' : 'monitor'} size={15} />
                      <span>{host.hostname}</span>
                      <StatusPill status={host.status} />
                      <span className="meta">{host.ip || '—'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span className={classNames('mode-pill', mode === 'live' && 'live')}>
              <span className="dot" />
              {mode === 'live' ? 'Live' : 'Demo'}
            </span>
          </div>
        </header>

        <div className="content">{pages[route]}</div>
      </div>

      <HostDetail
        hostId={hostId}
        onClose={() => setHostId(null)}
        onRunScript={(id) => runOnHost(id)}
      />
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AppInner />
    </ToastProvider>
  )
}

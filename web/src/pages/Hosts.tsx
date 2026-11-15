import { useMemo, useState } from 'react'
import { apiPost } from '../api'
import { MeterBar } from '../components/Charts'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Card, EmptyState, Field, Modal, Spinner, StatusPill } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { formatUptime, percent, roleLabel, timeAgo } from '../lib/format'
import type { HostRole, HostSummary } from '../types'

interface Props {
  onOpenHost: (id: string) => void
  onRunScript: (id: string) => void
  refreshMs?: number
}

type RoleFilter = 'all' | HostRole
type StatusFilter = 'all' | 'problem' | 'online' | 'offline'

const STATUS_RANK: Record<string, number> = { offline: 0, warning: 1, online: 2 }

export default function Hosts({ onOpenHost, onRunScript, refreshMs = 20_000 }: Props) {
  const { data, error, loading, reload } = useApi<{ hosts: HostSummary[] }>('/hosts', { interval: refreshMs })
  const toast = useToast()

  const [query, setQuery] = useState('')
  const [role, setRole] = useState<RoleFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [addOpen, setAddOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [discovering, setDiscovering] = useState(false)
  const [form, setForm] = useState({
    hostname: '',
    role: 'workstation' as HostRole,
    site: 'Stockholm',
    department: '',
  })

  const hosts = data?.hosts ?? []

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase()
    return hosts
      .filter((host) => {
        if (role !== 'all' && host.role !== role) return false
        if (status === 'problem' && host.status === 'online') return false
        if (status === 'online' && host.status !== 'online') return false
        if (status === 'offline' && host.status !== 'offline') return false
        if (!value) return true
        return (
          host.hostname.toLowerCase().includes(value) ||
          host.fqdn.toLowerCase().includes(value) ||
          host.ip.includes(value) ||
          host.site.toLowerCase().includes(value) ||
          (host.department ?? '').toLowerCase().includes(value) ||
          host.os.toLowerCase().includes(value)
        )
      })
      .sort((a, b) => {
        const rank = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9)
        return rank !== 0 ? rank : a.hostname.localeCompare(b.hostname, 'sv')
      })
  }, [hosts, query, role, status])

  const online = hosts.filter((host) => host.status !== 'offline').length
  const problems = hosts.filter((host) => host.status !== 'online').length

  const discover = async () => {
    setDiscovering(true)
    try {
      const result = await apiPost<{ added: Array<{ hostname: string }>; skipped: number }>('/hosts/discover')
      toast.push(
        result.added.length ? 'success' : 'info',
        result.added.length
          ? `La till ${result.added.length} dator(er): ${result.added.map((host) => host.hostname).join(', ')}`
          : 'Inga nya datorer hittades.',
      )
      reload()
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Kunde inte upptäcka datorer.')
    } finally {
      setDiscovering(false)
    }
  }

  const submit = async () => {
    if (!form.hostname.trim()) {
      toast.push('error', 'Ange ett datornamn.')
      return
    }
    setSaving(true)
    try {
      await apiPost('/hosts', form)
      toast.push('success', `${form.hostname.toUpperCase()} lades till i inventariet.`)
      setAddOpen(false)
      setForm({ hostname: '', role: 'workstation', site: 'Stockholm', department: '' })
      reload()
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Kunde inte lägga till datorn.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Datorer</h1>
          <p>
            {hosts.length} datorer · {online} online · {problems} med larm
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={discover} disabled={discovering}>
            <Icon name="search" size={15} />
            {discovering ? 'Söker…' : 'Upptäck från AD'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Icon name="plus" size={15} />
            Lägg till dator
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          <div className="search-field">
            <Icon name="search" size={15} />
            <input
              className="input"
              type="search"
              placeholder="Filtrera på namn, IP, plats…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="chips">
            <button type="button" className={`chip ${role === 'all' ? 'active' : ''}`} onClick={() => setRole('all')}>
              Alla roller
            </button>
            <button
              type="button"
              className={`chip ${role === 'server' ? 'active' : ''}`}
              onClick={() => setRole('server')}
            >
              Servrar
            </button>
            <button
              type="button"
              className={`chip ${role === 'workstation' ? 'active' : ''}`}
              onClick={() => setRole('workstation')}
            >
              Arbetsstationer
            </button>
            <button
              type="button"
              className={`chip ${role === 'laptop' ? 'active' : ''}`}
              onClick={() => setRole('laptop')}
            >
              Bärbara
            </button>
          </div>
          <div className="chips">
            <button
              type="button"
              className={`chip ${status === 'all' ? 'active' : ''}`}
              onClick={() => setStatus('all')}
            >
              Alla
            </button>
            <button
              type="button"
              className={`chip ${status === 'problem' ? 'active' : ''}`}
              onClick={() => setStatus('problem')}
            >
              Problem
            </button>
            <button
              type="button"
              className={`chip ${status === 'online' ? 'active' : ''}`}
              onClick={() => setStatus('online')}
            >
              Online
            </button>
            <button
              type="button"
              className={`chip ${status === 'offline' ? 'active' : ''}`}
              onClick={() => setStatus('offline')}
            >
              Offline
            </button>
          </div>
        </div>
        <div className="toolbar-right">
          <button type="button" className="icon-btn" onClick={reload} aria-label="Uppdatera" disabled={loading}>
            <Icon name="refresh" size={17} className={loading ? 'spin' : undefined} />
          </button>
        </div>
      </div>

      <Card padded={false}>
        {error && !data ? (
          <div className="error-box" style={{ margin: 18 }}>
            {error}
          </div>
        ) : !data ? (
          <div className="loading-row">
            <Spinner label="Hämtar datorer…" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="monitor"
            title="Inga datorer matchar"
            description="Justera filtren eller lägg till en dator i inventariet."
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAddOpen(true)}>
                <Icon name="plus" size={14} />
                Lägg till dator
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Dator</th>
                  <th>Status</th>
                  <th>Roll</th>
                  <th>Plats</th>
                  <th>IP</th>
                  <th>Operativsystem</th>
                  <th style={{ width: 96 }}>CPU</th>
                  <th style={{ width: 96 }}>RAM</th>
                  <th style={{ width: 118 }}>Disk</th>
                  <th>Uptime</th>
                  <th>Senast</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((host) => {
                  const maxDisk = host.disks.reduce((max, disk) => Math.max(max, disk.usedPct), 0)
                  return (
                    <tr key={host.hostId} className="clickable" onClick={() => onOpenHost(host.hostId)}>
                      <td>
                        <div className="cell-host">
                          <strong>{host.hostname}</strong>
                          <span>{host.fqdn}</span>
                        </div>
                      </td>
                      <td>
                        <StatusPill status={host.status} />
                      </td>
                      <td className="muted">{roleLabel(host.role)}</td>
                      <td>{host.site}</td>
                      <td className="mono" style={{ fontSize: 11.5 }}>
                        {host.ip || '—'}
                      </td>
                      <td>
                        <span>{host.os}</span>
                        <span className="cell-sub">{host.model}</span>
                      </td>
                      <td>
                        <MeterBar value={host.cpu.loadPct} label={percent(host.cpu.loadPct)} compact />
                      </td>
                      <td>
                        <MeterBar value={host.ram.usedPct} label={percent(host.ram.usedPct)} compact />
                      </td>
                      <td>
                        {host.disks.length ? (
                          <MeterBar value={maxDisk} label={percent(maxDisk)} compact />
                        ) : (
                          <span className="dim">—</span>
                        )}
                      </td>
                      <td className="dim">{formatUptime(host.uptimeSeconds)}</td>
                      <td className="dim" style={{ whiteSpace: 'nowrap' }}>
                        {timeAgo(host.lastSeen)}
                      </td>
                      <td>
                        <div className="row" style={{ gap: 2, justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="icon-btn subtle"
                            title="Kör skript"
                            onClick={(event) => {
                              event.stopPropagation()
                              onRunScript(host.hostId)
                            }}
                          >
                            <Icon name="play" size={14} />
                          </button>
                          <Icon name="chevronRight" size={15} className="dim" />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Lägg till dator"
        subtitle="Lägg till en dator manuellt i inventariet."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)}>
              Avbryt
            </button>
            <button type="button" className="btn btn-primary" onClick={submit} disabled={saving}>
              {saving ? 'Sparar…' : 'Lägg till'}
            </button>
          </>
        }
      >
        <Field label="Datornamn" hint="Samma namn som i Active Directory eller DNS, t.ex. WS-1009.">
          <input
            className="input"
            value={form.hostname}
            onChange={(event) => setForm({ ...form, hostname: event.target.value })}
            placeholder="WS-1009"
            autoFocus
          />
        </Field>
        <div className="form-grid">
          <Field label="Roll">
            <select
              className="select"
              value={form.role}
              onChange={(event) => setForm({ ...form, role: event.target.value as HostRole })}
            >
              <option value="workstation">Arbetsstation</option>
              <option value="laptop">Bärbar</option>
              <option value="server">Server</option>
            </select>
          </Field>
          <Field label="Plats">
            <input
              className="input"
              value={form.site}
              onChange={(event) => setForm({ ...form, site: event.target.value })}
              placeholder="Stockholm"
            />
          </Field>
        </div>
        <Field label="Avdelning (valfritt)">
          <input
            className="input"
            value={form.department}
            onChange={(event) => setForm({ ...form, department: event.target.value })}
            placeholder="Ekonomi"
          />
        </Field>
      </Modal>
    </div>
  )
}

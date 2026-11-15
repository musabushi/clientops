import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icon'
import { Card, EmptyState, ResultPill, Spinner } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { actionLabel, formatDate, timeAgo } from '../lib/format'
import type { AuditEntry } from '../types'

const ACTIONS = [
  'script.run',
  'script.save',
  'script.delete',
  'host.add',
  'host.remove',
  'host.discover',
  'ad.member.add',
  'ad.member.remove',
  'settings.update',
]

const RESULTS = [
  { value: 'success', label: 'Lyckades' },
  { value: 'failed', label: 'Misslyckades' },
  { value: 'running', label: 'Pågår' },
  { value: 'info', label: 'Info' },
  { value: 'denied', label: 'Nekad' },
]

function csvCell(value: string | number | undefined): string {
  const text = value === undefined || value === null ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

function toCsv(entries: AuditEntry[]): string {
  const header = ['Tid', 'Användare', 'Åtgärd', 'Mål', 'Detalj', 'Resultat', 'Varaktighet (ms)']
  const rows = entries.map((entry) => [
    formatDate(entry.ts),
    entry.actor,
    actionLabel(entry.action),
    entry.target,
    entry.detail,
    entry.result,
    entry.durationMs ?? '',
  ])
  return [header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')
}

export default function AuditLog() {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [result, setResult] = useState('')
  const [action, setAction] = useState('')

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  const params = new URLSearchParams({ limit: '250' })
  if (debounced) params.set('q', debounced)
  if (result) params.set('result', result)
  if (action) params.set('action', action)

  const { data, error, loading, reload } = useApi<{ entries: AuditEntry[]; total: number }>(
    `/audit?${params.toString()}`,
    { interval: 30_000 },
  )

  const entries = data?.entries ?? []
  const stats = useMemo(() => {
    const success = entries.filter((entry) => entry.result === 'success').length
    const failed = entries.filter((entry) => entry.result === 'failed').length
    return { success, failed }
  }, [entries])

  const exportCsv = () => {
    if (!entries.length) return
    const blob = new Blob([`\uFEFF${toCsv(entries)}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `clientops-logg-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const hasFilters = Boolean(debounced || result || action)

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Revisionslogg</h1>
          <p>
            {data ? `${data.total} händelser` : 'Laddar…'} · alla åtgärder sparas med användare och tidpunkt
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={15} className={loading ? 'spin' : undefined} />
            Uppdatera
          </button>
          <button type="button" className="btn btn-ghost" onClick={exportCsv} disabled={!entries.length}>
            <Icon name="download" size={15} />
            Exportera CSV
          </button>
        </div>
      </div>

      <div className="grid grid-kpi">
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Händelser</span>
            <span className="kpi-icon">
              <Icon name="log" size={15} />
            </span>
          </div>
          <div className="kpi-value">{data ? data.total : '–'}</div>
          <div className="kpi-sub">
            <span>i urvalet</span>
          </div>
        </div>
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Lyckade</span>
            <span className="kpi-icon blue">
              <Icon name="check" size={15} />
            </span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--green)' }}>
            {stats.success}
          </div>
          <div className="kpi-sub">
            <span>av {entries.length} visade</span>
          </div>
        </div>
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Misslyckade</span>
            <span className="kpi-icon amber">
              <Icon name="alert" size={15} />
            </span>
          </div>
          <div className="kpi-value" style={{ color: stats.failed ? 'var(--red)' : undefined }}>
            {stats.failed}
          </div>
          <div className="kpi-sub">
            <span>kräver uppföljning</span>
          </div>
        </div>
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Senaste händelse</span>
            <span className="kpi-icon violet">
              <Icon name="clock" size={15} />
            </span>
          </div>
          <div className="kpi-value" style={{ fontSize: 18 }}>
            {entries[0] ? timeAgo(entries[0].ts) : '–'}
          </div>
          <div className="kpi-sub">
            <span>{entries[0] ? actionLabel(entries[0].action) : 'ingen aktivitet'}</span>
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          <div className="search-field">
            <Icon name="search" size={15} />
            <input
              className="input"
              type="search"
              placeholder="Sök mål, detalj eller användare…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <select className="select" value={action} onChange={(event) => setAction(event.target.value)} style={{ width: 190 }}>
            <option value="">Alla åtgärder</option>
            {ACTIONS.map((value) => (
              <option key={value} value={value}>
                {actionLabel(value)}
              </option>
            ))}
          </select>
          <select className="select" value={result} onChange={(event) => setResult(event.target.value)} style={{ width: 160 }}>
            <option value="">Alla resultat</option>
            {RESULTS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          {hasFilters && (
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={() => {
                setQuery('')
                setAction('')
                setResult('')
              }}
            >
              <Icon name="x" size={13} />
              Rensa filter
            </button>
          )}
        </div>
      </div>

      <Card padded={false}>
        {error && !data ? (
          <div className="error-box" style={{ margin: 18 }}>
            {error}
          </div>
        ) : !data ? (
          <div className="loading-row">
            <Spinner label="Hämtar logg…" />
          </div>
        ) : entries.length === 0 ? (
          <EmptyState
            icon="log"
            title="Inga händelser matchade"
            description={hasFilters ? 'Prova att ta bort ett filter.' : 'Inga åtgärder har loggats än.'}
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Tid</th>
                  <th>Användare</th>
                  <th>Åtgärd</th>
                  <th>Mål</th>
                  <th>Detalj</th>
                  <th>Resultat</th>
                  <th className="num">Varaktighet</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="dim" style={{ whiteSpace: 'nowrap' }}>
                      {formatDate(entry.ts)}
                    </td>
                    <td>
                      <strong>{entry.actor}</strong>
                    </td>
                    <td className="muted">{actionLabel(entry.action)}</td>
                    <td className="mono" style={{ fontSize: 11.5 }}>
                      {entry.target}
                    </td>
                    <td className="dim">{entry.detail || '—'}</td>
                    <td>
                      <ResultPill result={entry.result} />
                    </td>
                    <td className="num dim">
                      {entry.durationMs !== undefined ? `${(entry.durationMs / 1000).toFixed(1)} s` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

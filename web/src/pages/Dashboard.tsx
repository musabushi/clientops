import { useState } from 'react'
import { MeterBar, Sparkline, TrendChart } from '../components/Charts'
import { Icon } from '../components/Icon'
import { Card, EmptyState, Spinner } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { actionLabel, formatTime, num, percent, timeAgo } from '../lib/format'
import type { DashboardData } from '../types'

interface Props {
  onOpenHost: (id: string) => void
  onNavigate: (route: 'hosts' | 'scripts' | 'ad' | 'audit') => void
  onRunScript: () => void
  refreshMs?: number
}

const SERIES_META = [
  { key: 'cpu' as const, label: 'CPU', color: '#35e0c2' },
  { key: 'ram' as const, label: 'RAM', color: '#5aa9ff' },
  { key: 'disk' as const, label: 'Disk', color: '#a78bfa' },
]

export default function Dashboard({ onOpenHost, onNavigate, onRunScript, refreshMs = 20_000 }: Props) {
  const { data, error, loading, reload } = useApi<DashboardData>('/dashboard', { interval: refreshMs })
  const [visible, setVisible] = useState<Record<'cpu' | 'ram' | 'disk', boolean>>({
    cpu: true,
    ram: true,
    disk: true,
  })

  if (!data) {
    return (
      <div className="loading-row">
        {error ? (
          <div className="error-box">
            {error}{' '}
            <button type="button" className="btn btn-ghost btn-sm" onClick={reload} style={{ marginLeft: 10 }}>
              Försök igen
            </button>
          </div>
        ) : (
          <Spinner label="Hämtar status från datorparken…" />
        )}
      </div>
    )
  }

  const k = data.kpis
  const series = SERIES_META.filter((meta) => visible[meta.key]).map((meta) => ({
    label: meta.label,
    values: data.fleet[meta.key],
    color: meta.color,
  }))

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Översikt</h1>
          <p>
            {k.total} datorer i inventariet · senast uppdaterad {formatTime(data.generatedAt)} · uppdateras var{' '}
            {Math.round(refreshMs / 1000)}:e sekund
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={15} className={loading ? 'spin' : undefined} />
            Uppdatera
          </button>
          <button type="button" className="btn btn-primary" onClick={onRunScript}>
            <Icon name="play" size={14} />
            Kör skript
          </button>
        </div>
      </div>

      <div className="grid grid-kpi">
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Datorer online</span>
            <span className="kpi-icon">
              <Icon name="monitor" size={15} />
            </span>
          </div>
          <div className="kpi-value">
            {k.online + k.warning}
            <small>/ {k.total}</small>
          </div>
          <div className="kpi-sub">
            <span style={{ color: 'var(--amber)' }}>{k.warning} varningar</span>
            <span className="dim">·</span>
            <span style={{ color: k.offline ? 'var(--red)' : 'var(--dim)' }}>{k.offline} offline</span>
          </div>
          <div className="kpi-spark">
            <Sparkline values={data.fleet.cpu} height={46} />
          </div>
        </div>

        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Aktiva larm</span>
            <span className="kpi-icon amber">
              <Icon name="alert" size={15} />
            </span>
          </div>
          <div className="kpi-value" style={{ color: k.alerts ? 'var(--amber)' : undefined }}>
            {k.alerts}
          </div>
          <div className="kpi-sub">
            <span style={{ color: k.criticalAlerts ? 'var(--red)' : 'var(--dim)' }}>
              {k.criticalAlerts} kritiska
            </span>
            <span className="dim">·</span>
            <span>behöver åtgärd</span>
          </div>
          <div className="kpi-spark">
            <Sparkline values={data.fleet.ram} height={46} color="var(--amber)" />
          </div>
        </div>

        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Diskanvändning</span>
            <span className="kpi-icon blue">
              <Icon name="disk" size={15} />
            </span>
          </div>
          <div className="kpi-value">{percent(k.avgDisk)}</div>
          <div className="kpi-sub">
            <span>snitt över alla volymer</span>
          </div>
          <div style={{ marginTop: 10 }}>
            <MeterBar value={k.avgDisk} compact />
          </div>
        </div>

        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Patchstatus</span>
            <span className="kpi-icon violet">
              <Icon name="shield" size={15} />
            </span>
          </div>
          <div className="kpi-value">{percent(k.patchCompliance)}</div>
          <div className="kpi-sub">
            <span>uppdaterade senaste 45 dagarna</span>
          </div>
          <div style={{ marginTop: 10 }}>
            <MeterBar value={k.patchCompliance} warn={101} critical={101} compact />
          </div>
        </div>
      </div>

      <div className="dash-grid">
        <div className="stack">
          <Card
            title="Belastning över tid"
            subtitle="Genomsnitt för alla datorer, senaste 24 minuterna"
            actions={
              <div className="chips">
                {SERIES_META.map((meta) => (
                  <button
                    key={meta.key}
                    type="button"
                    className={`chip ${visible[meta.key] ? 'active' : ''}`}
                    onClick={() => setVisible((current) => ({ ...current, [meta.key]: !current[meta.key] }))}
                  >
                    <span
                      style={{
                        display: 'inline-block',
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: meta.color,
                        marginRight: 6,
                        verticalAlign: 'middle',
                      }}
                    />
                    {meta.label}
                  </button>
                ))}
              </div>
            }
          >
            {series.length === 0 ? (
              <EmptyState icon="activity" title="Inga serier valda" description="Välj CPU, RAM eller disk ovan." />
            ) : (
              <TrendChart series={series} height={232} />
            )}
          </Card>

          <Card
            title="Topp diskutrymme"
            subtitle="Volymer med högst fyllnadsgrad"
            actions={
              <button type="button" className="btn btn-subtle btn-sm" onClick={() => onNavigate('hosts')}>
                Alla datorer
                <Icon name="chevronRight" size={13} />
              </button>
            }
            padded={false}
          >
            {data.disks.length === 0 ? (
              <EmptyState icon="disk" title="Inga volymer hittades" />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Dator</th>
                      <th>Volym</th>
                      <th style={{ width: '32%' }}>Fyllnad</th>
                      <th className="num">Ledigt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.disks.map((disk) => (
                      <tr
                        key={`${disk.hostId}-${disk.device}`}
                        className="clickable"
                        onClick={() => onOpenHost(disk.hostId)}
                      >
                        <td>
                          <div className="cell-host">
                            <strong>{disk.hostname}</strong>
                            <span>{disk.label || 'Volym'}</span>
                          </div>
                        </td>
                        <td className="mono">{disk.device}</td>
                        <td>
                          <MeterBar value={disk.usedPct} label={percent(disk.usedPct)} compact />
                        </td>
                        <td className="num">{num(disk.freeGB)} GB</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card
            title="Senaste skriptkörningar"
            subtitle="Resultat från de senaste jobben"
            actions={
              <button type="button" className="btn btn-subtle btn-sm" onClick={onRunScript}>
                Kör skript
                <Icon name="chevronRight" size={13} />
              </button>
            }
          >
            {data.recentJobs.length === 0 ? (
              <EmptyState
                icon="terminal"
                title="Inga körningar än"
                description="Kör ett skript mot en dator så visas resultatet här."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Dator</th>
                      <th>Skript</th>
                      <th>Status</th>
                      <th className="num">Tid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentJobs.map((job) => (
                      <tr key={job.id} className="clickable" onClick={onRunScript}>
                        <td>
                          <strong>{job.hostname}</strong>
                        </td>
                        <td className="muted">{job.scriptName}</td>
                        <td>
                          <span className={`pill pill-${job.status}`}>
                            <span className="pill-dot" />
                            {job.status === 'success'
                              ? 'Lyckades'
                              : job.status === 'failed'
                                ? 'Misslyckades'
                                : job.status === 'running'
                                  ? 'Kör'
                                  : 'Avbruten'}
                          </span>
                        </td>
                        <td className="num dim">{timeAgo(job.startedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="stack">
          <Card
            title="Larm"
            subtitle={`${k.alerts} aktiva larm`}
            actions={
              <button type="button" className="btn btn-subtle btn-sm" onClick={() => onNavigate('hosts')}>
                Hantera
              </button>
            }
            padded={false}
          >
            {data.alerts.length === 0 ? (
              <EmptyState icon="check" title="Inga larm" description="Alla datorer mår bra just nu." />
            ) : (
              <div style={{ padding: '4px 20px 12px' }}>
                <div className="alert-list">
                  {data.alerts.map((alert) => (
                    <div className="alert-item" key={`${alert.hostId}-${alert.code}`}>
                      <span className={`alert-icon ${alert.severity}`}>
                        <Icon name={alert.severity === 'info' ? 'spark' : 'alert'} size={14} />
                      </span>
                      <div className="alert-body">
                        <p className="alert-msg">{alert.message}</p>
                        <p className="alert-meta">
                          <button type="button" onClick={() => onOpenHost(alert.hostId)}>
                            {alert.hostname}
                          </button>
                          <span>·</span>
                          <span>{alert.severity === 'critical' ? 'Kritisk' : alert.severity === 'warning' ? 'Varning' : 'Info'}</span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card title="Platser" subtitle="Datorer och larm per kontor" padded={false}>
            <div style={{ padding: '6px 20px 14px' }}>
              {data.sites.map((site) => (
                <div className="site-row" key={site.site}>
                  <div className="site-name">
                    <Icon name="folder" size={14} />
                    <span>{site.site}</span>
                  </div>
                  <div className="row" style={{ gap: 12 }}>
                    <span className="dim small">
                      {site.online}/{site.hosts} online
                    </span>
                    {site.alerts > 0 ? (
                      <span className="badge badge-amber">{site.alerts} larm</span>
                    ) : (
                      <span className="badge">OK</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card
            title="Aktivitetslogg"
            subtitle="Senaste åtgärderna i verktyget"
            actions={
              <button type="button" className="btn btn-subtle btn-sm" onClick={() => onNavigate('audit')}>
                Visa logg
              </button>
            }
          >
            {data.activity.length === 0 ? (
              <EmptyState icon="log" title="Ingen aktivitet än" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {data.activity.map((entry) => (
                  <div className="activity-item" key={entry.id}>
                    <span
                      className={`activity-dot ${
                        entry.result === 'failed' ? 'failed' : entry.result === 'success' ? '' : 'info'
                      }`}
                    />
                    <div className="activity-body">
                      <p>
                        <strong>{entry.actor}</strong> · {actionLabel(entry.action)}
                      </p>
                      <span>
                        {entry.target} · {timeAgo(entry.ts)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { apiPost } from '../api'
import { HealthRing, MeterBar, Sparkline } from '../components/Charts'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Badge, Drawer, Spinner, StatusPill } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { formatDate, formatUptime, num, percent, timeAgo } from '../lib/format'
import type { HostSnapshot, InventoryHost } from '../types'

interface Props {
  hostId: string | null
  onClose: () => void
  onRunScript: (id: string) => void
}

export default function HostDetail({ hostId, onClose, onRunScript }: Props) {
  const { data, error, loading, reload } = useApi<{ host: InventoryHost; snapshot: HostSnapshot }>(
    hostId ? `/hosts/${hostId}` : null,
  )
  const toast = useToast()
  const [refreshing, setRefreshing] = useState(false)

  if (!hostId) return null

  const snapshot = data?.snapshot

  const refresh = async () => {
    setRefreshing(true)
    try {
      await apiPost(`/hosts/${hostId}/refresh`)
      reload()
      toast.push('success', 'Status uppdaterad.')
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Kunde inte uppdatera datorn.')
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <Drawer
      open={Boolean(hostId)}
      onClose={onClose}
      title={
        <>
          {snapshot?.hostname ?? 'Dator'}
          {snapshot && <StatusPill status={snapshot.status} />}
        </>
      }
      subtitle={snapshot?.fqdn ?? 'Hämtar information…'}
      headerExtra={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={refresh} disabled={refreshing || !snapshot}>
            <Icon name="refresh" size={14} className={refreshing ? 'spin' : undefined} />
            Uppdatera
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onRunScript(hostId)}
            disabled={!snapshot}
          >
            <Icon name="play" size={13} />
            Kör skript
          </button>
        </>
      }
    >
      {error && !data ? (
        <div className="error-box">{error}</div>
      ) : loading && !snapshot ? (
        <div className="loading-row">
          <Spinner label="Hämtar systeminformation…" />
        </div>
      ) : !snapshot ? (
        <div className="error-box">Datorn kunde inte hittas.</div>
      ) : (
        <>
          <div className="detail-hero">
            <HealthRing score={snapshot.healthScore} size={74} stroke={6} />
            <div className="detail-hero-main">
              <h3>
                {snapshot.os}
                {snapshot.pendingReboot && <Badge tone="amber">Omstart krävs</Badge>}
              </h3>
              <p>
                {snapshot.manufacturer} {snapshot.model} · {snapshot.site}
                {snapshot.department ? ` · ${snapshot.department}` : ''}
              </p>
              <div className="row" style={{ marginTop: 8, gap: 6, flexWrap: 'wrap' }}>
                <Badge tone="accent">{snapshot.ip || 'ingen IP'}</Badge>
                <Badge>{snapshot.domainJoined ? 'Domänansluten' : 'Ej domän'}</Badge>
                <Badge tone={snapshot.bitlocker === 'On' ? 'accent' : 'muted'}>
                  BitLocker: {snapshot.bitlocker === 'On' ? 'på' : snapshot.bitlocker === 'Off' ? 'av' : 'okänt'}
                </Badge>
                <Badge tone={snapshot.defender.status === 'ok' ? 'accent' : 'amber'}>
                  Defender: {snapshot.defender.status === 'ok' ? 'aktiv' : snapshot.defender.status === 'atRisk' ? 'signaturer gamla' : 'avstängt'}
                </Badge>
              </div>
            </div>
            <div className="detail-hero-stats">
              <div>
                <strong>{formatUptime(snapshot.uptimeSeconds)}</strong>
                <span>Uptime</span>
              </div>
              <div>
                <strong style={{ color: snapshot.warnings.some((warning) => warning.severity !== 'info') ? 'var(--amber)' : undefined }}>
                  {snapshot.warnings.length}
                </strong>
                <span>Larm</span>
              </div>
            </div>
          </div>

          {snapshot.warnings.length > 0 && (
            <>
              <div className="section-title">Aktiva larm</div>
              <div className="warning-list">
                {snapshot.warnings.map((warning) => (
                  <div className={`warning-item ${warning.severity}`} key={warning.code}>
                    <Icon name={warning.severity === 'info' ? 'spark' : 'alert'} size={15} />
                    <span>{warning.message}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="section-title">Resurser</div>
          <div className="grid grid-2" style={{ gap: 16 }}>
            <div>
              <div className="disk-head">
                <span className="name">
                  CPU <small>{snapshot.cpu.cores} kärnor</small>
                </span>
                <span className="size">{percent(snapshot.cpu.loadPct)}</span>
              </div>
              <MeterBar value={snapshot.cpu.loadPct} />
              <Sparkline values={snapshot.metricSeries.cpu} height={46} />
              <p className="dim small" style={{ marginTop: 4, lineHeight: 1.4 }}>
                {snapshot.cpu.model}
              </p>
            </div>
            <div>
              <div className="disk-head">
                <span className="name">
                  Minne <small>{num(snapshot.ram.totalGB, 0)} GB</small>
                </span>
                <span className="size">
                  {num(snapshot.ram.usedGB)} / {num(snapshot.ram.totalGB, 0)} GB
                </span>
              </div>
              <MeterBar value={snapshot.ram.usedPct} />
              <Sparkline values={snapshot.metricSeries.ram} height={46} color="var(--blue)" />
              <p className="dim small" style={{ marginTop: 4 }}>
                {percent(snapshot.ram.usedPct)} använt
              </p>
            </div>
          </div>

          <div className="section-title">Diskar</div>
          <div className="disk-list">
            {snapshot.disks.length === 0 && <p className="dim small">Inga volymer rapporterades.</p>}
            {snapshot.disks.map((disk) => (
              <div key={disk.device}>
                <div className="disk-head">
                  <span className="name">
                    {disk.device}{' '}
                    <small>
                      {disk.label || 'Volym'} · {disk.fs}
                    </small>
                  </span>
                  <span className="size">
                    {num(disk.freeGB)} GB ledigt av {num(disk.totalGB, 0)} GB
                  </span>
                </div>
                <MeterBar value={disk.usedPct} label={percent(disk.usedPct)} />
              </div>
            ))}
          </div>

          <div className="section-title">Nätverk</div>
          <div className="detail-list">
            <div className="detail-row">
              <span className="label">IP-adress</span>
              <span className="value">
                {snapshot.ip || '—'}
                {snapshot.network.prefix ? `/${snapshot.network.prefix}` : ''}
              </span>
            </div>
            <div className="detail-row">
              <span className="label">Standardgateway</span>
              <span className="value">{snapshot.network.gateway || '—'}</span>
            </div>
            <div className="detail-row">
              <span className="label">DNS-servrar</span>
              <span className="value">{snapshot.network.dns.join(', ') || '—'}</span>
            </div>
            <div className="detail-row">
              <span className="label">MAC-adress</span>
              <span className="value">{snapshot.mac || '—'}</span>
            </div>
            <div className="detail-row">
              <span className="label">Adapter</span>
              <span className="value">{snapshot.network.adapter || '—'}</span>
            </div>
            <div className="detail-row">
              <span className="label">DHCP</span>
              <span className="value">{snapshot.network.dhcp ? 'Ja' : 'Nej (statisk)'}</span>
            </div>
          </div>

          <div className="section-title">System</div>
          <div className="detail-list">
            <div className="detail-row">
              <span className="label">Version</span>
              <span className="value">
                {snapshot.osVersion} (build {snapshot.build})
              </span>
            </div>
            <div className="detail-row">
              <span className="label">Serienummer</span>
              <span className="value">{snapshot.serial || '—'}</span>
            </div>
            <div className="detail-row">
              <span className="label">Inloggad användare</span>
              <span className="value">{snapshot.loggedOnUser ?? 'ingen'}</span>
            </div>
            <div className="detail-row">
              <span className="label">Senast startad</span>
              <span className="value">{formatDate(snapshot.bootTime)}</span>
            </div>
            <div className="detail-row">
              <span className="label">Senast sedd</span>
              <span className="value">{timeAgo(snapshot.lastSeen)}</span>
            </div>
            <div className="detail-row">
              <span className="label">Defender-signaturer</span>
              <span className="value">
                {snapshot.defender.status === 'disabled'
                  ? 'avstängt'
                  : `${snapshot.defender.signatureAgeDays} dagar`}
              </span>
            </div>
          </div>

          <div className="section-title">Tjänster</div>
          {snapshot.services.length === 0 ? (
            <p className="dim small">Inga tjänstedata.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tjänst</th>
                    <th>Start</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.services.map((service) => (
                    <tr key={service.name}>
                      <td>
                        <div className="cell-host">
                          <strong style={{ fontSize: 12 }}>{service.displayName}</strong>
                          <span>{service.name}</span>
                        </div>
                      </td>
                      <td className="muted">{service.startup}</td>
                      <td>
                        <span
                          className={`pill ${
                            service.status === 'Running'
                              ? 'pill-online'
                              : service.status === 'Stopped'
                                ? 'pill-offline'
                                : 'pill-warning'
                          }`}
                        >
                          <span className="pill-dot" />
                          {service.status === 'Running'
                            ? 'Körs'
                            : service.status === 'Stopped'
                              ? 'Stoppad'
                              : 'Pausad'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="section-title">Topprocesser</div>
          {snapshot.processes.length === 0 ? (
            <p className="dim small">Ingen processdata.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Process</th>
                    <th className="num">PID</th>
                    <th className="num">Minne</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.processes.map((process) => (
                    <tr key={`${process.name}-${process.pid}`}>
                      <td>{process.name}</td>
                      <td className="num dim">{process.pid}</td>
                      <td className="num">{num(process.memMB, 0)} MB</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="section-title">Senaste uppdateringar</div>
          {snapshot.hotfixes.length === 0 ? (
            <p className="dim small">Inga uppdateringar rapporterade.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>KB</th>
                    <th>Beskrivning</th>
                    <th className="num">Installerad</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.hotfixes.map((hotfix) => (
                    <tr key={hotfix.id}>
                      <td className="mono">{hotfix.id}</td>
                      <td className="muted">{hotfix.description}</td>
                      <td className="num dim">{hotfix.installedOn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="section-title">AD-grupper</div>
          <div className="chip-list">
            {snapshot.adGroups.length === 0 ? (
              <span className="dim small">Inga grupper hittades.</span>
            ) : (
              snapshot.adGroups.map((group) => <Badge key={group}>{group}</Badge>)
            )}
          </div>

          {snapshot.tags.length > 0 && (
            <>
              <div className="section-title">Taggar</div>
              <div className="chip-list">
                {snapshot.tags.map((tag) => (
                  <Badge tone="violet" key={tag}>
                    {tag}
                  </Badge>
                ))}
              </div>
            </>
          )}

          {snapshot.notes && (
            <>
              <div className="section-title">Anteckningar</div>
              <p className="small muted">{snapshot.notes}</p>
            </>
          )}
        </>
      )}
    </Drawer>
  )
}

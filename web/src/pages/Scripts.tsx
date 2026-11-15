import { useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, apiDelete, apiPost } from '../api'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Badge, Card, EmptyState, Field, Modal, Spinner, Switch } from '../components/ui'
import { useApi, useJobStream } from '../hooks/useApi'
import { formatTime, timeAgo } from '../lib/format'
import type { HostSummary, Job, JobStatus, SavedScript } from '../types'

interface Props {
  targets: string[]
  setTargets: (ids: string[]) => void
}

const CATEGORIES = ['Rapport', 'Felsökning', 'Underhåll', 'AD', 'Eget']

const TEMPLATE = `# Skriv PowerShell som körs på måldatorn
Get-CimInstance Win32_OperatingSystem |
    Select-Object Caption, Version, LastBootUpTime |
    Format-Table -AutoSize
`

const STATUS_TEXT: Record<JobStatus, string> = {
  running: 'Kör',
  success: 'Lyckades',
  failed: 'Misslyckades',
  cancelled: 'Avbruten',
}

export default function Scripts({ targets, setTargets }: Props) {
  const toast = useToast()
  const scriptsState = useApi<{ scripts: SavedScript[] }>('/scripts')
  const hostsState = useApi<{ hosts: HostSummary[] }>('/hosts', { interval: 60_000 })
  const jobsState = useApi<{ jobs: Job[] }>('/jobs', { interval: 4_000 })

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [builtIn, setBuiltIn] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('Rapport')
  const [destructive, setDestructive] = useState(false)
  const [code, setCode] = useState(TEMPLATE)
  const [saving, setSaving] = useState(false)

  const [createdJobs, setCreatedJobs] = useState<Job[]>([])
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [matches, setMatches] = useState<string[]>([])
  const [deleteOpen, setDeleteOpen] = useState(false)

  const [pickerOpen, setPickerOpen] = useState(false)
  const [hostQuery, setHostQuery] = useState('')

  const consoleRef = useRef<HTMLDivElement | null>(null)
  const initialized = useRef(false)

  const scripts = scriptsState.data?.scripts ?? []
  const hosts = hostsState.data?.hosts ?? []
  const hostById = useMemo(() => new Map(hosts.map((host) => [host.hostId, host])), [hosts])

  const jobs = jobsState.data?.jobs?.length ? jobsState.data.jobs : createdJobs
  const activeJob = jobs.find((job) => job.id === activeJobId) ?? null
  const stream = useJobStream(activeJobId)

  function applyScript(script: SavedScript) {
    setSelectedId(script.id)
    setBuiltIn(Boolean(script.builtIn))
    setName(script.name)
    setDescription(script.description)
    setCategory(script.category || 'Eget')
    setDestructive(script.destructive)
    setCode(script.code)
  }

  useEffect(() => {
    if (initialized.current || scripts.length === 0) return
    initialized.current = true
    applyScript(scripts[0]!)
  }, [scripts])

  useEffect(() => {
    const element = consoleRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [stream.events.length, activeJobId])

  const newScript = () => {
    setSelectedId(null)
    setBuiltIn(false)
    setName('')
    setDescription('')
    setCategory('Eget')
    setDestructive(false)
    setCode(TEMPLATE)
  }

  const filteredHosts = useMemo(() => {
    const value = hostQuery.trim().toLowerCase()
    return hosts
      .filter((host) => {
        if (!value) return true
        return (
          host.hostname.toLowerCase().includes(value) ||
          host.ip.includes(value) ||
          host.site.toLowerCase().includes(value)
        )
      })
      .slice(0, 60)
  }, [hosts, hostQuery])

  const toggleTarget = (id: string) => {
    setTargets(targets.includes(id) ? targets.filter((value) => value !== id) : [...targets, id])
    setPickerOpen(false)
    setHostQuery('')
  }

  const run = async (confirmed = false) => {
    if (!targets.length) {
      toast.push('error', 'Välj minst en dator att köra mot.')
      return
    }
    if (!code.trim()) {
      toast.push('error', 'Skriptet är tomt.')
      return
    }
    setRunning(true)
    try {
      const result = await apiPost<{ jobs: Job[] }>('/jobs/run', {
        hostIds: targets,
        code,
        scriptName: name.trim() || 'Ad hoc-skript',
        confirmed,
      })
      setCreatedJobs((current) => [...result.jobs, ...current])
      setActiveJobId(result.jobs[0]?.id ?? null)
      setConfirmOpen(false)
      jobsState.reload()
      toast.push('success', `Startade ${result.jobs.length} körning(ar).`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.payload?.requiresConfirmation) {
        setMatches(error.payload.matches ?? [])
        setConfirmOpen(true)
      } else {
        toast.push('error', error instanceof Error ? error.message : 'Kunde inte starta körningen.')
      }
    } finally {
      setRunning(false)
    }
  }

  const save = async () => {
    if (!name.trim()) {
      toast.push('error', 'Ange ett namn på skriptet.')
      return
    }
    if (!code.trim()) {
      toast.push('error', 'Skriptet är tomt.')
      return
    }
    setSaving(true)
    try {
      const result = await apiPost<{ script: SavedScript }>('/scripts', {
        name,
        description,
        category,
        code,
        destructive,
      })
      scriptsState.reload()
      applyScript(result.script)
      setBuiltIn(false)
      toast.push('success', `Skriptet "${result.script.name}" sparades.`)
    } catch (error) {
      toast.push('error', error instanceof Error ? error.message : 'Kunde inte spara skriptet.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!selectedId) return
    try {
      await apiDelete(`/scripts/${selectedId}`)
      setDeleteOpen(false)
      scriptsState.reload()
      newScript()
      toast.push('success', 'Skriptet togs bort.')
    } catch (error) {
      toast.push('error', error instanceof Error ? error.message : 'Kunde inte ta bort skriptet.')
    }
  }

  const cancel = async (id: string) => {
    try {
      await apiPost(`/jobs/${id}/cancel`)
      jobsState.reload()
    } catch (error) {
      toast.push('error', error instanceof Error ? error.message : 'Kunde inte avbryta körningen.')
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Skript</h1>
          <p>Kör PowerShell mot en eller flera datorer via WinRM · {targets.length} valda mål</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={newScript}>
            <Icon name="plus" size={15} />
            Nytt skript
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void run()} disabled={running}>
            <Icon name="play" size={14} />
            {running ? 'Startar…' : 'Kör skript'}
          </button>
        </div>
      </div>

      <div className="script-layout">
        <Card
          title="Skriptbibliotek"
          subtitle={`${scripts.length} skript`}
          actions={
            <button type="button" className="icon-btn" onClick={scriptsState.reload} aria-label="Uppdatera">
              <Icon name="refresh" size={16} className={scriptsState.loading ? 'spin' : undefined} />
            </button>
          }
          padded={false}
        >
          <div style={{ padding: '10px 14px 14px' }}>
            {!scriptsState.data ? (
              <div className="loading-row">
                <Spinner label="Hämtar skript…" />
              </div>
            ) : scripts.length === 0 ? (
              <EmptyState icon="terminal" title="Inga skript" description="Skapa ett nytt skript för att komma igång." />
            ) : (
              <div className="script-list">
                {scripts.map((script) => (
                  <button
                    key={script.id}
                    type="button"
                    className={`script-item ${selectedId === script.id ? 'active' : ''}`}
                    onClick={() => applyScript(script)}
                  >
                    <strong>
                      {script.name}
                      {script.destructive && <Icon name="alert" size={12} style={{ color: 'var(--amber)' }} />}
                    </strong>
                    <span>{script.description || script.category}</span>
                    {script.builtIn && <span className="dim">Inbyggt · {script.category}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>

        <div className="stack">
          <Card
            title={selectedId ? 'Redigera skript' : 'Nytt skript'}
            subtitle={
              builtIn
                ? 'Inbyggt skript – spara som nytt för att behålla din ändring'
                : selectedId
                  ? `Senast ändrat ${timeAgo(scripts.find((s) => s.id === selectedId)?.createdAt)}`
                  : 'Spara skriptet i biblioteket eller kör det direkt'
            }
            actions={
              <>
                {selectedId && !builtIn && (
                  <button type="button" className="btn btn-subtle btn-sm" onClick={() => setDeleteOpen(true)}>
                    <Icon name="trash" size={14} />
                    Ta bort
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={save} disabled={saving}>
                  {saving ? 'Sparar…' : builtIn ? 'Spara som nytt' : 'Spara'}
                </button>
              </>
            }
          >
            <div className="form-grid">
              <Field label="Namn">
                <input
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="T.ex. Rensa utskriftskö"
                />
              </Field>
              <Field label="Kategori">
                <select className="select" value={category} onChange={(event) => setCategory(event.target.value)}>
                  {CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Beskrivning (valfritt)">
              <input
                className="input"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Kort beskrivning av vad skriptet gör"
              />
            </Field>

            <div className="target-select">
              <Field label="Måldatorer" hint="Sök och klicka för att lägga till eller ta bort datorer.">
                <div className="search-field">
                  <Icon name="search" size={15} />
                  <input
                    className="input"
                    value={hostQuery}
                    onChange={(event) => {
                      setHostQuery(event.target.value)
                      setPickerOpen(true)
                    }}
                    onFocus={() => setPickerOpen(true)}
                    placeholder="Sök dator, IP eller plats…"
                  />
                </div>
              </Field>

              {pickerOpen && (
                <>
                  <div
                    style={{ position: 'fixed', inset: 0, zIndex: 30 }}
                    onMouseDown={() => setPickerOpen(false)}
                  />
                  <div className="target-dropdown">
                    {filteredHosts.length === 0 && <div className="search-empty">Inga datorer matchade.</div>}
                    {filteredHosts.map((host) => {
                      const selected = targets.includes(host.hostId)
                      return (
                        <button
                          key={host.hostId}
                          type="button"
                          className="target-option"
                          onClick={() => toggleTarget(host.hostId)}
                        >
                          <span className="row" style={{ gap: 8 }}>
                            <Icon
                              name={selected ? 'check' : host.role === 'server' ? 'server' : host.role === 'laptop' ? 'laptop' : 'monitor'}
                              size={14}
                              style={{ color: selected ? 'var(--accent)' : 'var(--dim)' }}
                            />
                            {host.hostname}
                            <span className={`pill pill-${host.status}`} style={{ fontSize: 10 }}>
                              {host.status === 'online' ? 'Online' : host.status === 'warning' ? 'Varning' : 'Offline'}
                            </span>
                          </span>
                          <small>{host.ip || '—'}</small>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}

              <div className="target-chips">
                {targets.length === 0 && <span className="dim small">Inga datorer valda.</span>}
                {targets.map((id) => (
                  <span className="target-chip" key={id}>
                    {hostById.get(id)?.hostname ?? id}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Ta bort mål"
                      onClick={() => toggleTarget(id)}
                    >
                      <Icon name="x" size={11} />
                    </button>
                  </span>
                ))}
                {targets.length > 1 && (
                  <button type="button" className="btn btn-subtle btn-sm" onClick={() => setTargets([])}>
                    Rensa alla
                  </button>
                )}
              </div>
            </div>

            <div style={{ marginTop: 16 }}>
              <Field label="PowerShell">
                <textarea
                  className="textarea"
                  value={code}
                  spellCheck={false}
                  onChange={(event) => setCode(event.target.value)}
                  rows={14}
                />
              </Field>
            </div>

            <Switch
              checked={destructive}
              onChange={setDestructive}
              label="Destruktivt skript"
              description="Markera om skriptet ändrar eller tar bort data. Kräver alltid bekräftelse."
            />

            <div className="script-meta">
              <Badge tone={category === 'Underhåll' ? 'amber' : 'accent'}>{category}</Badge>
              {builtIn && <Badge tone="violet">Inbyggt</Badge>}
              {destructive && <Badge tone="amber">Destruktivt</Badge>}
              <span className="dim">Körs som tjänstekontot över WinRM</span>
            </div>
          </Card>

          <Card
            title="Konsol"
            subtitle={activeJob ? `${activeJob.hostname} · ${activeJob.scriptName}` : 'Live-output från körningen'}
            actions={
              activeJob?.status === 'running' ? (
                <button type="button" className="btn btn-danger btn-sm" onClick={() => void cancel(activeJob.id)}>
                  <Icon name="stop" size={12} />
                  Avbryt
                </button>
              ) : activeJob ? (
                <span className={`pill pill-${activeJob.status}`}>
                  <span className="pill-dot" />
                  {STATUS_TEXT[activeJob.status]}
                </span>
              ) : null
            }
          >
            {jobs.length > 0 && (
              <div className="job-tabs">
                {jobs.slice(0, 12).map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    className={`job-tab ${activeJobId === job.id ? 'active' : ''}`}
                    onClick={() => setActiveJobId(job.id)}
                  >
                    <span className={`pill-dot`} style={{ background: statusColor(job.status) }} />
                    {job.hostname}
                    <span className="dim" style={{ fontSize: 10 }}>
                      {formatTime(job.startedAt)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="console" ref={consoleRef}>
              {!activeJobId ? (
                <p className="console-empty">
                  Välj mål och kör ett skript – utdata visas här i realtid medan det körs.
                </p>
              ) : stream.events.length === 0 ? (
                <p className="console-empty">{stream.connected ? 'Ansluter till konsolen…' : 'Ingen utdata än.'}</p>
              ) : (
                stream.events.map((event) => (
                  <div key={event.seq} className={`console-line ${event.stream}`}>
                    <span className="ts">{formatTime(event.ts)}</span>
                    <span className="text">{event.text || '\u00A0'}</span>
                  </div>
                ))
              )}
            </div>

            {activeJob && (
              <div className="script-meta">
                <span className="dim">Startad {timeAgo(activeJob.startedAt)}</span>
                {activeJob.finishedAt && <span className="dim">Avslutad {timeAgo(activeJob.finishedAt)}</span>}
                {typeof activeJob.exitCode === 'number' && (
                  <span className="dim">Exitkod {activeJob.exitCode}</span>
                )}
                <span className="dim">{stream.events.length} rader</span>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Bekräfta destruktivt kommando"
        subtitle="Skriptet innehåller kommandon som kan påverka datorerna."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(false)}>
              Avbryt
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void run(true)} disabled={running}>
              {running ? 'Kör…' : `Kör mot ${targets.length} dator(er)`}
            </button>
          </>
        }
      >
        <p className="small muted" style={{ marginBottom: 10 }}>
          Följande mönster hittades i skriptet:
        </p>
        <div className="warning-list">
          {matches.map((match) => (
            <div className="warning-item warning" key={match}>
              <Icon name="alert" size={15} />
              <span>{match}</span>
            </div>
          ))}
        </div>
        <p className="small dim" style={{ marginTop: 12 }}>
          Körningen loggas i revisionsloggen med ditt användarnamn.
        </p>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Ta bort skript"
        subtitle={name ? `"${name}" tas bort från biblioteket.` : undefined}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setDeleteOpen(false)}>
              Avbryt
            </button>
            <button type="button" className="btn btn-danger" onClick={remove}>
              Ta bort
            </button>
          </>
        }
      >
        <p className="small muted">Inbyggda skript kan inte tas bort. Åtgärden loggas i revisionsloggen.</p>
      </Modal>
    </div>
  )
}

function statusColor(status: JobStatus): string {
  switch (status) {
    case 'success':
      return 'var(--green)'
    case 'failed':
      return 'var(--red)'
    case 'cancelled':
      return 'var(--dim)'
    default:
      return 'var(--blue)'
  }
}

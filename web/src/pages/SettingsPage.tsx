import { useEffect, useState } from 'react'
import { apiPut } from '../api'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Badge, Card, Field, Spinner, Switch } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { formatDate, formatUptime } from '../lib/format'
import type { Mode, Settings, SystemInfo } from '../types'

interface Props {
  onChanged: () => void
}

export default function SettingsPage({ onChanged }: Props) {
  const toast = useToast()
  const settingsState = useApi<{ settings: Settings }>('/settings')
  const system = useApi<SystemInfo>('/system')
  const [draft, setDraft] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (settingsState.data && !draft) setDraft(settingsState.data.settings)
  }, [settingsState.data, draft])

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
    setDirty(true)
  }

  const save = async () => {
    if (!draft) return
    setSaving(true)
    try {
      const result = await apiPut<{ settings: Settings; changed: string[] }>('/settings', draft)
      setDraft(result.settings)
      setDirty(false)
      settingsState.reload()
      system.reload()
      onChanged()
      toast.push(
        'success',
        result.changed.length ? `Sparade ${result.changed.length} ändring(ar).` : 'Inga ändringar att spara.',
      )
    } catch (error) {
      toast.push('error', error instanceof Error ? error.message : 'Kunde inte spara inställningarna.')
    } finally {
      setSaving(false)
    }
  }

  const reset = () => {
    if (settingsState.data) {
      setDraft(settingsState.data.settings)
      setDirty(false)
    }
  }

  if (!draft) {
    return (
      <div className="loading-row">
        {settingsState.error ? (
          <div className="error-box">{settingsState.error}</div>
        ) : (
          <Spinner label="Hämtar inställningar…" />
        )}
      </div>
    )
  }

  const info = system.data

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Inställningar</h1>
          <p>Läge, larmgränser och säkerhet för ClientOps</p>
        </div>
        <div className="page-actions">
          {dirty && (
            <button type="button" className="btn btn-subtle" onClick={reset}>
              Ångra
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving || !dirty}>
            {saving ? 'Sparar…' : 'Spara ändringar'}
          </button>
        </div>
      </div>

      <div className="settings-grid">
        <div className="stack">
          <Card title="Läge" subtitle="Styr om verktyget använder demodata eller riktiga datorer">
            <div className="chips" style={{ marginBottom: 12 }}>
              <button
                type="button"
                className={`chip ${draft.mode === 'demo' ? 'active' : ''}`}
                onClick={() => update('mode', 'demo' as Mode)}
              >
                Demo
              </button>
              <button
                type="button"
                className={`chip ${draft.mode === 'live' ? 'active' : ''}`}
                onClick={() => update('mode', 'live' as Mode)}
              >
                Live
              </button>
            </div>

            {draft.mode === 'demo' ? (
              <div className="banner info">
                <Icon name="spark" size={17} />
                <div>
                  <strong>Demoläge</strong>
                  <p style={{ marginTop: 3 }}>
                    All data genereras lokalt och är påhittad. Inga anrop görs mot datorer eller Active Directory.
                    Perfekt för utvärdering och utbildning.
                  </p>
                </div>
              </div>
            ) : (
              <div className="banner">
                <Icon name="alert" size={17} />
                <div>
                  <strong>Live-läge</strong>
                  <p style={{ marginTop: 3 }}>
                    Verktyget anropar datorerna över WinRM och läser Active Directory via RSAT. Kräver att tjänsten körs
                    under ett konto med rätt behörigheter och att datorerna är domänanslutna.
                  </p>
                </div>
              </div>
            )}

            <div className="form-grid" style={{ marginTop: 14 }}>
              <Field label="Företag">
                <input
                  className="input"
                  value={draft.company}
                  onChange={(event) => update('company', event.target.value)}
                />
              </Field>
              <Field label="Domän" hint="Används för FQDN och AD-frågor.">
                <input
                  className="input"
                  value={draft.domain}
                  onChange={(event) => update('domain', event.target.value)}
                />
              </Field>
            </div>

            <Field label="Uppdateringsintervall (sekunder)" hint="Hur ofta dashboard och datorlista hämtar ny status.">
              <input
                className="input"
                type="number"
                min={5}
                max={600}
                value={draft.refreshSeconds}
                onChange={(event) => update('refreshSeconds', Number(event.target.value))}
              />
            </Field>
          </Card>

          <Card title="Larmgränser" subtitle="När en dator flaggas som varning respektive kritisk">
            <div className="form-grid">
              <Field label="Diskvarning (%)" hint="Varningslarm när en volym fylls över denna nivå.">
                <input
                  className="input"
                  type="number"
                  min={50}
                  max={98}
                  value={draft.diskWarningPct}
                  onChange={(event) => update('diskWarningPct', Number(event.target.value))}
                />
              </Field>
              <Field label="Kritisk disk (%)" hint="Måste ligga över varningsnivån.">
                <input
                  className="input"
                  type="number"
                  min={55}
                  max={99.5}
                  value={draft.diskCriticalPct}
                  onChange={(event) => update('diskCriticalPct', Number(event.target.value))}
                />
              </Field>
            </div>
            <Field label="RAM-varning (%)" hint="Larm när minnesanvändningen överstiger nivån.">
              <input
                className="input"
                type="number"
                min={50}
                max={99}
                value={draft.ramWarningPct}
                onChange={(event) => update('ramWarningPct', Number(event.target.value))}
              />
            </Field>
            <Field label="Timeout för skript (sekunder)" hint="Körningen avbryts när tiden överskrids.">
              <input
                className="input"
                type="number"
                min={5}
                max={3600}
                value={draft.scriptTimeoutSeconds}
                onChange={(event) => update('scriptTimeoutSeconds', Number(event.target.value))}
              />
            </Field>
          </Card>

          <Card title="Säkerhet" subtitle="Skyddsräcken för fjärrkörning och katalogändringar">
            <Switch
              checked={draft.requireConfirm}
              onChange={(next) => update('requireConfirm', next)}
              label="Bekräfta destruktiva kommandon"
              description="Skript som startar om, tar bort eller formaterar kräver en extra bekräftelse innan de körs."
            />
            <Switch
              checked={draft.readOnly}
              onChange={(next) => update('readOnly', next)}
              label="Read-only-läge"
              description="Blockerar alla skriptkörningar och ändringar i Active Directory. Inventering och läsning fungerar som vanligt."
            />
            {draft.readOnly && (
              <div className="banner" style={{ marginTop: 12 }}>
                <Icon name="lock" size={17} />
                <div>Read-only-läget är aktivt. Skript kan inte köras och gruppmedlemmar kan inte ändras.</div>
              </div>
            )}
          </Card>
        </div>

        <div className="stack">
          <Card title="Systeminformation" subtitle="Miljön som ClientOps kör i">
            {!info ? (
              <Spinner label="Hämtar systeminfo…" />
            ) : (
              <dl className="info-list">
                <dt>Version</dt>
                <dd>{info.version}</dd>
                <dt>Läge</dt>
                <dd>{info.mode === 'live' ? 'Live' : 'Demo'}</dd>
                <dt>Användare</dt>
                <dd>{info.user}</dd>
                <dt>Dator</dt>
                <dd>{info.host}</dd>
                <dt>Plattform</dt>
                <dd>{info.platform}</dd>
                <dt>PowerShell</dt>
                <dd>{info.powershell}</dd>
                <dt>AD-modul (RSAT)</dt>
                <dd>
                  {info.adModule ? (
                    <Badge tone="accent">Installerad</Badge>
                  ) : (
                    <Badge tone="amber">Saknas</Badge>
                  )}
                </dd>
                <dt>Domänansluten</dt>
                <dd>{info.domainJoined ? <Badge tone="accent">Ja</Badge> : <Badge>Nej</Badge>}</dd>
                <dt>Domän</dt>
                <dd>{info.domain || '—'}</dd>
                <dt>Serverstart</dt>
                <dd>{formatDate(info.startedAt)}</dd>
                <dt>Uptime</dt>
                <dd>{formatUptime((Date.now() - new Date(info.startedAt).getTime()) / 1000)}</dd>
              </dl>
            )}
          </Card>

          <Card title="Krav för live-läge" subtitle="Checklista innan du växlar från demo">
            <div className="warning-list">
              <div className="warning-item info">
                <Icon name="server" size={15} />
                <span>Kör ClientOps från en domänansluten Windows-server med RSAT installerat.</span>
              </div>
              <div className="warning-item info">
                <Icon name="network" size={15} />
                <span>WinRM måste vara aktiverat på klienterna: <code>Enable-PSRemoting -Force</code>.</span>
              </div>
              <div className="warning-item info">
                <Icon name="key" size={15} />
                <span>Tjänstekontot behöver vara medlem i <code>Remote Management Users</code> eller lokal admin.</span>
              </div>
              <div className="warning-item warning">
                <Icon name="shield" size={15} />
                <span>Brandväggsreglerna för WinRM (5985/5986) måste tillåta trafik från servern.</span>
              </div>
            </div>
            <pre
              className="console"
              style={{ marginTop: 12, minHeight: 0, maxHeight: 180, fontSize: 11.5 }}
            >
{`# På varje klient (elevated PowerShell)
Enable-PSRemoting -Force
Set-Item WSMan:\\localhost\\Client\\TrustedHosts -Value '*' -Force

# Verifiera från servern
Test-WSMan -ComputerName WS-1001`}
            </pre>
          </Card>
        </div>
      </div>
    </div>
  )
}

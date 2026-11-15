import { useMemo, useState } from 'react'
import { apiPost } from '../api'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Badge, Card, EmptyState, Field, Modal, Spinner } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { formatDate, num, timeAgo } from '../lib/format'
import type { AdComputer, AdGroup, AdMember, AdOu, AdOverview, AdUser } from '../types'

type Tab = 'users' | 'groups' | 'computers' | 'ous'

const TABS: Array<{ id: Tab; label: string; icon: 'users' | 'shield' | 'monitor' | 'folder' }> = [
  { id: 'users', label: 'Användare', icon: 'users' },
  { id: 'groups', label: 'Grupper', icon: 'shield' },
  { id: 'computers', label: 'Datorer', icon: 'monitor' },
  { id: 'ous', label: 'Organisationsenheter', icon: 'folder' },
]

export default function ActiveDirectory() {
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('users')
  const [query, setQuery] = useState('')
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [memberQuery, setMemberQuery] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [addQuery, setAddQuery] = useState('')
  const [removeTarget, setRemoveTarget] = useState<AdMember | null>(null)
  const [busy, setBusy] = useState(false)

  const overview = useApi<AdOverview>('/ad/overview')
  const usersState = useApi<{ users: AdUser[] }>('/ad/users')
  const groupsState = useApi<{ groups: AdGroup[] }>('/ad/groups')
  const computersState = useApi<{ computers: AdComputer[] }>('/ad/computers')
  const ousState = useApi<{ ous: AdOu[] }>('/ad/ous')
  const detailState = useApi<{ group: AdGroup; members: AdMember[] }>(
    selectedGroup ? `/ad/groups/${encodeURIComponent(selectedGroup)}` : null,
  )

  const users = usersState.data?.users ?? []
  const groups = groupsState.data?.groups ?? []
  const computers = computersState.data?.computers ?? []
  const ous = ousState.data?.ous ?? []
  const detail = detailState.data ?? null

  const error = overview.error ?? usersState.error ?? groupsState.error ?? computersState.error ?? ousState.error

  const reloadAll = () => {
    overview.reload()
    usersState.reload()
    groupsState.reload()
    computersState.reload()
    ousState.reload()
    detailState.reload()
  }

  const needle = query.trim().toLowerCase()

  const filteredUsers = useMemo(
    () =>
      users.filter(
        (user) =>
          !needle ||
          user.displayName.toLowerCase().includes(needle) ||
          user.sam.toLowerCase().includes(needle) ||
          user.title.toLowerCase().includes(needle) ||
          user.department.toLowerCase().includes(needle),
      ),
    [users, needle],
  )

  const filteredGroups = useMemo(
    () =>
      groups.filter(
        (group) =>
          !needle ||
          group.name.toLowerCase().includes(needle) ||
          group.description.toLowerCase().includes(needle),
      ),
    [groups, needle],
  )

  const filteredComputers = useMemo(
    () =>
      computers.filter(
        (computer) =>
          !needle ||
          computer.name.toLowerCase().includes(needle) ||
          computer.os.toLowerCase().includes(needle) ||
          computer.ou.toLowerCase().includes(needle),
      ),
    [computers, needle],
  )

  const filteredOus = useMemo(
    () =>
      ous.filter(
        (ou) =>
          !needle || ou.name.toLowerCase().includes(needle) || ou.dn.toLowerCase().includes(needle),
      ),
    [ous, needle],
  )

  const members = detail?.members ?? []
  const filteredMembers = members.filter(
    (member) => !memberQuery.trim() || member.name.toLowerCase().includes(memberQuery.toLowerCase()) || member.sam.toLowerCase().includes(memberQuery.toLowerCase()),
  )

  const candidates = users
    .filter((user) => !members.some((member) => member.sam.toLowerCase() === user.sam.toLowerCase()))
    .filter((user) => {
      const value = addQuery.trim().toLowerCase()
      if (!value) return true
      return (
        user.displayName.toLowerCase().includes(value) ||
        user.sam.toLowerCase().includes(value) ||
        user.department.toLowerCase().includes(value)
      )
    })
    .slice(0, 40)

  const changeMember = async (member: string, action: 'add' | 'remove') => {
    if (!selectedGroup) return
    setBusy(true)
    try {
      await apiPost(`/ad/groups/${encodeURIComponent(selectedGroup)}/members`, { member, action })
      detailState.reload()
      groupsState.reload()
      usersState.reload()
      overview.reload()
      setAddOpen(false)
      setRemoveTarget(null)
      setAddQuery('')
      toast.push('success', action === 'add' ? `${member} lades till i gruppen.` : `${member} togs bort från gruppen.`)
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Kunde inte uppdatera gruppen.')
    } finally {
      setBusy(false)
    }
  }

  const kpis = overview.data
  const loadingUsers = !usersState.data && usersState.loading

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Active Directory</h1>
          <p>Användare, grupper, datorobjekt och organisationsenheter i domänen</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={reloadAll}>
            <Icon name="refresh" size={15} className={overview.loading ? 'spin' : undefined} />
            Uppdatera
          </button>
        </div>
      </div>

      {error && (
        <div className="banner">
          <Icon name="alert" size={17} />
          <div>
            <strong>Active Directory kunde inte läsas</strong>
            <p style={{ marginTop: 3 }}>{error}</p>
          </div>
        </div>
      )}

      <div className="grid grid-kpi">
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Användare</span>
            <span className="kpi-icon">
              <Icon name="users" size={15} />
            </span>
          </div>
          <div className="kpi-value">{kpis ? num(kpis.users, 0) : '–'}</div>
          <div className="kpi-sub">
            <span>{kpis ? `${kpis.enabledUsers} aktiva` : 'hämtar…'}</span>
            <span className="dim">·</span>
            <span style={{ color: kpis?.disabledUsers ? 'var(--amber)' : 'var(--dim)' }}>
              {kpis ? `${kpis.disabledUsers} inaktiva` : ''}
            </span>
          </div>
        </div>

        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Grupper</span>
            <span className="kpi-icon blue">
              <Icon name="shield" size={15} />
            </span>
          </div>
          <div className="kpi-value">{kpis ? num(kpis.groups, 0) : '–'}</div>
          <div className="kpi-sub">
            <span>Säkerhets- och distributionsgrupper</span>
          </div>
        </div>

        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Datorobjekt</span>
            <span className="kpi-icon violet">
              <Icon name="monitor" size={15} />
            </span>
          </div>
          <div className="kpi-value">{kpis ? num(kpis.computers, 0) : '–'}</div>
          <div className="kpi-sub">
            <span style={{ color: kpis?.staleComputers ? 'var(--amber)' : 'var(--dim)' }}>
              {kpis ? `${kpis.staleComputers} inaktiva > 90 dagar` : ''}
            </span>
          </div>
        </div>

        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-label">Låsta konton</span>
            <span className="kpi-icon amber">
              <Icon name="lock" size={15} />
            </span>
          </div>
          <div className="kpi-value" style={{ color: kpis?.lockedUsers ? 'var(--amber)' : undefined }}>
            {kpis ? kpis.lockedUsers : '–'}
          </div>
          <div className="kpi-sub">
            <span>{kpis ? `${kpis.ouCount} organisationsenheter` : ''}</span>
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          <div className="chips">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chip ${tab === item.id ? 'active' : ''}`}
                onClick={() => {
                  setTab(item.id)
                  setQuery('')
                }}
              >
                <Icon name={item.icon} size={13} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="toolbar-right">
          <div className="search-field">
            <Icon name="search" size={15} />
            <input
              className="input"
              type="search"
              placeholder="Sök i katalogen…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
      </div>

      {tab === 'users' && (
        <Card padded={false}>
          {loadingUsers ? (
            <div className="loading-row">
              <Spinner label="Hämtar användare…" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <EmptyState icon="users" title="Inga användare matchade" description="Justera sökningen." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Användare</th>
                    <th>Titel</th>
                    <th>Avdelning</th>
                    <th>Plats</th>
                    <th>Status</th>
                    <th>Grupper</th>
                    <th className="num">Senast inloggad</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => (
                    <tr key={user.sam}>
                      <td>
                        <div className="cell-host">
                          <strong>{user.displayName}</strong>
                          <span>{user.upn}</span>
                        </div>
                      </td>
                      <td className="muted">{user.title || '—'}</td>
                      <td>{user.department || '—'}</td>
                      <td className="dim">{user.office || '—'}</td>
                      <td>
                        {user.locked ? (
                          <span className="pill pill-failed">
                            <span className="pill-dot" />
                            Låst
                          </span>
                        ) : user.enabled ? (
                          <span className="pill pill-online">
                            <span className="pill-dot" />
                            Aktiv
                          </span>
                        ) : (
                          <span className="pill pill-info">
                            <span className="pill-dot" />
                            Inaktiv
                          </span>
                        )}
                      </td>
                      <td>
                        <Badge>{user.groups.length}</Badge>
                      </td>
                      <td className="num dim">{user.lastLogon ? timeAgo(user.lastLogon) : 'aldrig'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'groups' && (
        <div className="group-layout">
          <Card
            title="Grupper"
            subtitle={`${filteredGroups.length} av ${groups.length}`}
            padded={false}
          >
            {!groupsState.data ? (
              <div className="loading-row">
                <Spinner label="Hämtar grupper…" />
              </div>
            ) : filteredGroups.length === 0 ? (
              <EmptyState icon="shield" title="Inga grupper matchade" />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Grupp</th>
                      <th>Omfattning</th>
                      <th>Typ</th>
                      <th className="num">Medlemmar</th>
                      <th>Hanteras av</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredGroups.map((group) => (
                      <tr
                        key={group.sam}
                        className="clickable"
                        onClick={() => {
                          setSelectedGroup(group.sam)
                          setMemberQuery('')
                        }}
                        style={
                          selectedGroup === group.sam
                            ? { background: 'rgba(53, 224, 194, 0.05)' }
                            : undefined
                        }
                      >
                        <td>
                          <div className="cell-host">
                            <strong>{group.name}</strong>
                            <span>{group.description || group.sam}</span>
                          </div>
                        </td>
                        <td className="muted">{group.scope === 'DomainLocal' ? 'Domänlokal' : group.scope}</td>
                        <td className="dim">{group.category === 'Security' ? 'Säkerhet' : 'Distribution'}</td>
                        <td className="num">{group.members}</td>
                        <td className="dim">{group.managedBy || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card
            title="Gruppmedlemmar"
            subtitle={detail ? detail.group.dn : 'Välj en grupp i listan'}
            actions={
              detail && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAddOpen(true)}>
                  <Icon name="plus" size={13} />
                  Lägg till
                </button>
              )
            }
          >
            {!selectedGroup ? (
              <EmptyState icon="shield" title="Ingen grupp vald" description="Klicka på en grupp för att se medlemmar." />
            ) : detailState.loading && !detail ? (
              <div className="loading-row">
                <Spinner label="Hämtar medlemmar…" />
              </div>
            ) : !detail ? (
              <EmptyState icon="shield" title="Gruppen kunde inte hämtas" />
            ) : (
              <>
                <div className="group-detail-head">
                  <h3>{detail.group.name}</h3>
                  <p>{detail.group.description || 'Ingen beskrivning'}</p>
                  <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
                    <Badge tone="accent">
                      {detail.group.scope === 'DomainLocal' ? 'Domänlokal' : detail.group.scope}
                    </Badge>
                    <Badge>{detail.group.category === 'Security' ? 'Säkerhetsgrupp' : 'Distributionsgrupp'}</Badge>
                    <Badge>{detail.members.length} medlemmar</Badge>
                    {detail.group.managedBy && <Badge tone="violet">Hanteras av {detail.group.managedBy}</Badge>}
                  </div>
                </div>

                <div className="search-field" style={{ marginBottom: 8 }}>
                  <Icon name="search" size={15} />
                  <input
                    className="input"
                    type="search"
                    placeholder="Filtrera medlemmar…"
                    value={memberQuery}
                    onChange={(event) => setMemberQuery(event.target.value)}
                  />
                </div>

                {filteredMembers.length === 0 ? (
                  <EmptyState icon="users" title="Inga medlemmar" description="Lägg till den första medlemmen." />
                ) : (
                  <div className="member-list">
                    {filteredMembers.map((member) => (
                      <div className="member-row" key={`${member.type}-${member.sam}`}>
                        <div className="member-main">
                          <strong>{member.name}</strong>
                          <span>
                            {member.sam}
                            {member.title ? ` · ${member.title}` : ''}
                            {member.department ? ` · ${member.department}` : ''}
                          </span>
                        </div>
                        <div className="row" style={{ gap: 8 }}>
                          <Badge>{member.type}</Badge>
                          <button
                            type="button"
                            className="icon-btn subtle"
                            aria-label={`Ta bort ${member.name}`}
                            onClick={() => setRemoveTarget(member)}
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      )}

      {tab === 'computers' && (
        <Card padded={false}>
          {!computersState.data ? (
            <div className="loading-row">
              <Spinner label="Hämtar datorobjekt…" />
            </div>
          ) : filteredComputers.length === 0 ? (
            <EmptyState icon="monitor" title="Inga datorobjekt matchade" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Dator</th>
                    <th>Operativsystem</th>
                    <th>OU</th>
                    <th>Status</th>
                    <th className="num">Senast inloggad</th>
                    <th>Beskrivning</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredComputers.map((computer) => (
                    <tr key={computer.name}>
                      <td>
                        <strong>{computer.name}</strong>
                      </td>
                      <td className="muted">{computer.os || '—'}</td>
                      <td className="dim">{computer.ou || '—'}</td>
                      <td>
                        <span className={`pill ${computer.enabled ? 'pill-online' : 'pill-info'}`}>
                          <span className="pill-dot" />
                          {computer.enabled ? 'Aktiv' : 'Inaktiv'}
                        </span>
                      </td>
                      <td className="num dim">{computer.lastLogon ? timeAgo(computer.lastLogon) : 'aldrig'}</td>
                      <td className="dim">{computer.description || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'ous' && (
        <Card padded={false}>
          {!ousState.data ? (
            <div className="loading-row">
              <Spinner label="Hämtar organisationsenheter…" />
            </div>
          ) : filteredOus.length === 0 ? (
            <EmptyState icon="folder" title="Inga organisationsenheter matchade" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Namn</th>
                    <th>Distinguished Name</th>
                    <th className="num">Användare</th>
                    <th className="num">Datorer</th>
                    <th className="num">Grupper</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOus.map((ou) => (
                    <tr key={ou.dn}>
                      <td>
                        <div className="row" style={{ gap: 8 }}>
                          <Icon name="folder" size={14} className="dim" />
                          <strong>{ou.name}</strong>
                        </div>
                      </td>
                      <td className="dim mono" style={{ fontSize: 11 }}>
                        {ou.dn}
                      </td>
                      <td className="num">{ou.users || '—'}</td>
                      <td className="num">{ou.computers || '—'}</td>
                      <td className="num">{ou.groups || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <p className="dim small">
        Katalogdata hämtas via LDAP/PowerShell från domänkontrollanten. Uppdaterad{' '}
        {formatDate(new Date().toISOString())}.
      </p>

      <Modal
        open={addOpen}
        onClose={() => {
          setAddOpen(false)
          setAddQuery('')
        }}
        title="Lägg till medlem"
        subtitle={detail ? `Lägg till en användare i ${detail.group.name}` : undefined}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setAddOpen(false)
                setAddQuery('')
              }}
            >
              Stäng
            </button>
          </>
        }
      >
        <Field label="Sök användare" hint="Sök på namn, sam-konto eller avdelning.">
          <div className="search-field">
            <Icon name="search" size={15} />
            <input
              className="input"
              value={addQuery}
              onChange={(event) => setAddQuery(event.target.value)}
              placeholder="T.ex. moa.strand"
              autoFocus
            />
          </div>
        </Field>

        <div className="member-list" style={{ maxHeight: 320, overflowY: 'auto' }}>
          {candidates.length === 0 && <p className="dim small">Inga användare matchade.</p>}
          {candidates.map((user) => (
            <div className="member-row" key={user.sam}>
              <div className="member-main">
                <strong>{user.displayName}</strong>
                <span>
                  {user.sam}
                  {user.department ? ` · ${user.department}` : ''}
                  {!user.enabled ? ' · inaktiv' : ''}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => void changeMember(user.sam, 'add')}
              >
                <Icon name="plus" size={12} />
                Lägg till
              </button>
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Ta bort medlem"
        subtitle={removeTarget ? `${removeTarget.name} tas bort från ${detail?.group.name ?? 'gruppen'}.` : undefined}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setRemoveTarget(null)}>
              Avbryt
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() => removeTarget && void changeMember(removeTarget.sam, 'remove')}
            >
              Ta bort
            </button>
          </>
        }
      >
        <p className="small muted">
          Användaren förlorar de rättigheter som gruppen ger vid nästa inloggning. Åtgärden loggas.
        </p>
      </Modal>
    </div>
  )
}

import { runPowerShellJson } from '../lib/powershell.js'
import { getSystemFacts } from '../lib/system.js'
import type { AdComputer, AdGroup, AdMember, AdOu, AdOverview, AdUser } from '../types.js'

export class AdUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AdUnavailableError'
  }
}

async function ensureAd(): Promise<void> {
  const facts = await getSystemFacts()
  if (!facts.adModule) {
    throw new AdUnavailableError(
      'Active Directory-modulen (RSAT) är inte installerad på den här datorn. Installera Rsat.ActiveDirectory.DS-LDS.Tools och försök igen.',
    )
  }
  if (!facts.domainJoined) {
    throw new AdUnavailableError(
      'Datorn är inte domänansluten. Kör ClientOps från en server i domänen för att läsa Active Directory.',
    )
  }
}

function psString(value: string): string {
  return value.replace(/'/g, "''")
}

function sanitizeQuery(query: string): string {
  return query.replace(/['"\\*()\u0000]/g, '').trim().slice(0, 64)
}

function toArray<T>(value: T[] | T | null | undefined): T[] {
  if (value == null) return []
  return Array.isArray(value) ? value : [value]
}

const USER_PROPERTIES =
  'DisplayName,Title,Department,Office,Enabled,LockedOut,PasswordNeverExpires,LastLogonDate,Created,MemberOf,telephoneNumber,Manager'

interface RawAdUser {
  sam?: string
  displayName?: string
  upn?: string
  title?: string
  department?: string
  office?: string
  enabled?: boolean
  locked?: boolean
  passwordNeverExpires?: boolean
  lastLogon?: string | null
  created?: string | null
  groups?: string[] | string | null
  phone?: string
  manager?: string
}

interface RawAdGroup {
  sam?: string
  name?: string
  description?: string
  scope?: string
  category?: string
  managedBy?: string
  dn?: string
  members?: number
}

interface RawAdComputer {
  name?: string
  os?: string
  enabled?: boolean
  lastLogon?: string | null
  dn?: string
  description?: string
}

interface RawAdOu {
  name?: string
  dn?: string
  users?: number
  computers?: number
  groups?: number
}

function mapUser(raw: RawAdUser): AdUser {
  return {
    sam: raw.sam ?? '',
    displayName: raw.displayName || raw.sam || '',
    upn: raw.upn ?? '',
    title: raw.title ?? '',
    department: raw.department ?? '',
    office: raw.office ?? '',
    enabled: Boolean(raw.enabled),
    locked: Boolean(raw.locked),
    passwordNeverExpires: Boolean(raw.passwordNeverExpires),
    lastLogon: raw.lastLogon ?? null,
    created: raw.created ?? '',
    groups: toArray(raw.groups).filter(Boolean),
    phone: raw.phone ?? '',
    manager: raw.manager ?? '',
  }
}

function mapGroup(raw: RawAdGroup): AdGroup {
  const scope = raw.scope === 'DomainLocal' || raw.scope === 'Universal' ? raw.scope : 'Global'
  const category = raw.category === 'Distribution' ? 'Distribution' : 'Security'
  return {
    sam: raw.sam ?? '',
    name: raw.name || raw.sam || '',
    description: raw.description ?? '',
    scope,
    category,
    managedBy: raw.managedBy ?? '',
    dn: raw.dn ?? '',
    members: Number(raw.members ?? 0),
  }
}

function parentOu(dn: string): string {
  const parts = dn.split(',').slice(1)
  return parts.filter((part) => part.trim().toUpperCase().startsWith('OU=')).map((part) => part.trim().slice(3)).reverse().join('/')
}

export async function listUsers(query = ''): Promise<AdUser[]> {
  await ensureAd()
  const q = sanitizeQuery(query)
  const raw = await runPowerShellJson<RawAdUser[] | RawAdUser>(
    String.raw`
Import-Module ActiveDirectory -ErrorAction Stop
$q = '${psString(q)}'
if ($q) { $filter = "Name -like '*$q*' -or SamAccountName -like '*$q*'" } else { $filter = '*' }
$result = @(Get-ADUser -Filter $filter -Properties ${USER_PROPERTIES} -ResultSetSize 300 | ForEach-Object {
  [pscustomobject]@{
    sam = [string]$_.SamAccountName
    displayName = [string]$_.DisplayName
    upn = [string]$_.UserPrincipalName
    title = [string]$_.Title
    department = [string]$_.Department
    office = [string]$_.Office
    enabled = [bool]$_.Enabled
    locked = [bool]$_.LockedOut
    passwordNeverExpires = [bool]$_.PasswordNeverExpires
    lastLogon = if ($_.LastLogonDate) { $_.LastLogonDate.ToString('o') } else { $null }
    created = if ($_.Created) { $_.Created.ToString('o') } else { $null }
    groups = @($_.MemberOf | ForEach-Object { ($_ -split ',')[0] -replace '^CN=','' })
    phone = [string]$_.telephoneNumber
    manager = if ($_.Manager) { [string](($_.Manager -split ',')[0] -replace '^CN=','') } else { '' }
  }
})
ConvertTo-Json -InputObject $result -Depth 4 -Compress
`,
    60_000,
  )
  return toArray(raw).map(mapUser)
}

export async function listGroups(query = ''): Promise<AdGroup[]> {
  await ensureAd()
  const q = sanitizeQuery(query)
  const raw = await runPowerShellJson<RawAdGroup[] | RawAdGroup>(
    String.raw`
Import-Module ActiveDirectory -ErrorAction Stop
$q = '${psString(q)}'
if ($q) { $filter = "Name -like '*$q*'" } else { $filter = '*' }
$result = @(Get-ADGroup -Filter $filter -Properties Description,ManagedBy,GroupScope,GroupCategory,Members -ResultSetSize 400 | ForEach-Object {
  [pscustomobject]@{
    sam = [string]$_.SamAccountName
    name = [string]$_.Name
    description = [string]$_.Description
    scope = [string]$_.GroupScope
    category = [string]$_.GroupCategory
    managedBy = if ($_.ManagedBy) { [string](($_.ManagedBy -split ',')[0] -replace '^CN=','') } else { '' }
    dn = [string]$_.DistinguishedName
    members = @($_.Members).Count
  }
})
ConvertTo-Json -InputObject $result -Depth 4 -Compress
`,
    60_000,
  )
  return toArray(raw).map(mapGroup)
}

export async function groupDetail(sam: string): Promise<{ group: AdGroup; members: AdMember[] }> {
  await ensureAd()
  const raw = await runPowerShellJson<{
    group: RawAdGroup
    members: Array<{ name?: string; sam?: string; type?: string; title?: string; department?: string }> | null
  }>(
    String.raw`
Import-Module ActiveDirectory -ErrorAction Stop
$g = Get-ADGroup -Identity '${psString(sam)}' -Properties Description,ManagedBy,GroupScope,GroupCategory,Members -ErrorAction Stop
$members = @(Get-ADGroupMember -Identity $g -ErrorAction Stop | ForEach-Object {
  $type = if ($_.objectClass -eq 'user') { 'Användare' } elseif ($_.objectClass -eq 'computer') { 'Dator' } else { 'Grupp' }
  [pscustomobject]@{
    name = [string]$_.Name
    sam = [string]$_.SamAccountName
    type = $type
    title = ''
    department = ''
  }
})
[pscustomobject]@{
  group = [pscustomobject]@{
    sam = [string]$g.SamAccountName
    name = [string]$g.Name
    description = [string]$g.Description
    scope = [string]$g.GroupScope
    category = [string]$g.GroupCategory
    managedBy = if ($g.ManagedBy) { [string](($g.ManagedBy -split ',')[0] -replace '^CN=','') } else { '' }
    dn = [string]$g.DistinguishedName
    members = $members.Count
  }
  members = $members
} | ConvertTo-Json -Depth 5 -Compress
`,
    45_000,
  )
  return {
    group: mapGroup(raw.group),
    members: toArray(raw.members).map((member) => ({
      name: member.name ?? member.sam ?? '',
      sam: member.sam ?? '',
      type: member.type === 'Dator' || member.type === 'Grupp' ? member.type : 'Användare',
      title: member.title ?? '',
      department: member.department ?? '',
    })),
  }
}

export async function addMember(sam: string, memberSam: string): Promise<{ group: AdGroup; members: AdMember[] }> {
  await ensureAd()
  await runPowerShellJson<unknown>(
    String.raw`
Import-Module ActiveDirectory -ErrorAction Stop
Add-ADGroupMember -Identity '${psString(sam)}' -Members '${psString(memberSam)}' -ErrorAction Stop
[pscustomobject]@{ ok = $true } | ConvertTo-Json -Compress
`,
    45_000,
  )
  return groupDetail(sam)
}

export async function removeMember(
  sam: string,
  memberSam: string,
): Promise<{ group: AdGroup; members: AdMember[] }> {
  await ensureAd()
  await runPowerShellJson<unknown>(
    String.raw`
Import-Module ActiveDirectory -ErrorAction Stop
Remove-ADGroupMember -Identity '${psString(sam)}' -Members '${psString(memberSam)}' -Confirm:$false -ErrorAction Stop
[pscustomobject]@{ ok = $true } | ConvertTo-Json -Compress
`,
    45_000,
  )
  return groupDetail(sam)
}

export async function listComputers(query = ''): Promise<AdComputer[]> {
  await ensureAd()
  const q = sanitizeQuery(query)
  const raw = await runPowerShellJson<RawAdComputer[] | RawAdComputer>(
    String.raw`
Import-Module ActiveDirectory -ErrorAction Stop
$q = '${psString(q)}'
if ($q) { $filter = "Name -like '*$q*'" } else { $filter = '*' }
$result = @(Get-ADComputer -Filter $filter -Properties OperatingSystem,LastLogonDate,Description,Enabled -ResultSetSize 400 | ForEach-Object {
  [pscustomobject]@{
    name = [string]$_.Name
    os = [string]$_.OperatingSystem
    enabled = [bool]$_.Enabled
    lastLogon = if ($_.LastLogonDate) { $_.LastLogonDate.ToString('o') } else { $null }
    dn = [string]$_.DistinguishedName
    description = [string]$_.Description
  }
})
ConvertTo-Json -InputObject $result -Depth 4 -Compress
`,
    60_000,
  )
  return toArray(raw).map((computer) => ({
    name: computer.name ?? '',
    os: computer.os ?? '',
    enabled: Boolean(computer.enabled),
    lastLogon: computer.lastLogon ?? null,
    ou: parentOu(computer.dn ?? ''),
    description: computer.description ?? '',
  }))
}

export async function listOus(): Promise<AdOu[]> {
  await ensureAd()
  const raw = await runPowerShellJson<RawAdOu[] | RawAdOu>(
    String.raw`
Import-Module ActiveDirectory -ErrorAction Stop
$items = @(Get-ADOrganizationalUnit -Filter * -ResultSetSize 60)
$result = @(foreach ($ou in $items) {
  $dn = $ou.DistinguishedName
  $users = 0
  $computers = 0
  try { $users = @(Get-ADUser -Filter * -SearchBase $dn -SearchScope OneLevel -ResultSetSize 2000).Count } catch {}
  try { $computers = @(Get-ADComputer -Filter * -SearchBase $dn -SearchScope OneLevel -ResultSetSize 2000).Count } catch {}
  [pscustomobject]@{
    name = [string]$ou.Name
    dn = $dn
    users = $users
    computers = $computers
    groups = 0
  }
})
ConvertTo-Json -InputObject $result -Depth 4 -Compress
`,
    120_000,
  )
  return toArray(raw).map((ou) => ({
    name: ou.name ?? '',
    dn: ou.dn ?? '',
    users: Number(ou.users ?? 0),
    computers: Number(ou.computers ?? 0),
    groups: Number(ou.groups ?? 0),
  }))
}

export async function overview(): Promise<AdOverview> {
  await ensureAd()
  const [users, computers, groups, ous] = await Promise.all([listUsers(), listComputers(), listGroups(), listOus()])
  const staleLimit = Date.now() - 90 * 86_400_000
  return {
    users: users.length,
    enabledUsers: users.filter((user) => user.enabled).length,
    disabledUsers: users.filter((user) => !user.enabled).length,
    lockedUsers: users.filter((user) => user.locked).length,
    computers: computers.length,
    groups: groups.length,
    staleComputers: computers.filter(
      (computer) => !computer.lastLogon || new Date(computer.lastLogon).getTime() < staleLimit,
    ).length,
    ouCount: ous.length,
  }
}

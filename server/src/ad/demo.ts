import { HOST_CATALOG } from '../data/catalog.js'
import type { AdComputer, AdGroup, AdMember, AdOu, AdOverview, AdUser } from '../types.js'

interface PersonSeed {
  sam: string
  name: string
  title: string
  dept: string
  office: string
  phone: string
  enabled?: boolean
  locked?: boolean
  pne?: boolean
  lastLogonDays: number
  createdDays: number
  extra?: string[]
  manager?: string
}

const PEOPLE: PersonSeed[] = [
  { sam: 'anna.lindqvist', name: 'Anna Lindqvist', title: 'IT-chef', dept: 'IT', office: 'Stockholm', phone: '08-555 010 01', lastLogonDays: 0.02, createdDays: 1840, extra: ['Domain Admins', 'IT-Support', 'VPN-Users', 'WSUS-Admins'] },
  { sam: 'erik.sundberg', name: 'Erik Sundberg', title: 'Systemadministratör', dept: 'IT', office: 'Stockholm', phone: '08-555 010 02', lastLogonDays: 0.01, createdDays: 1620, extra: ['Domain Admins', 'IT-Support', 'VPN-Users', 'WSUS-Admins', 'Backup-Operators'], manager: 'Anna Lindqvist' },
  { sam: 'sofia.nystrom', name: 'Sofia Nyström', title: 'Supporttekniker', dept: 'IT', office: 'Göteborg', phone: '031-555 020 10', lastLogonDays: 0.05, createdDays: 980, extra: ['IT-Support', 'Helpdesk-Night'], manager: 'Anna Lindqvist' },
  { sam: 'filip.lund', name: 'Filip Lund', title: 'Nätverkstekniker', dept: 'IT', office: 'Stockholm', phone: '08-555 010 03', lastLogonDays: 0.12, createdDays: 760, extra: ['Domain Admins', 'IT-Support', 'VPN-Users'], manager: 'Anna Lindqvist' },
  { sam: 'ida.norberg', name: 'Ida Norberg', title: 'Supporttekniker', dept: 'IT', office: 'Stockholm', phone: '08-555 010 04', lastLogonDays: 1.2, createdDays: 410, extra: ['IT-Support'], manager: 'Anna Lindqvist' },
  { sam: 'oskar.forsberg', name: 'Oskar Forsberg', title: 'Utvecklare', dept: 'IT', office: 'Stockholm', phone: '08-555 010 05', lastLogonDays: 0.08, createdDays: 690, extra: ['VPN-Users', 'Domain Admins'] },
  { sam: 'theo.fransson', name: 'Theo Fransson', title: 'Utvecklare', dept: 'IT', office: 'Göteborg', phone: '031-555 020 11', lastLogonDays: 3.4, createdDays: 320, extra: ['VPN-Users'] },
  { sam: 'malin.holm', name: 'Malin Holm', title: 'Ekonom', dept: 'Ekonomi', office: 'Stockholm', phone: '08-555 010 20', lastLogonDays: 0.03, createdDays: 1540, extra: ['FileShare-Ekonomi'], manager: 'Emma Söderberg' },
  { sam: 'elin.lager', name: 'Elin Lager', title: 'Redovisningsekonom', dept: 'Ekonomi', office: 'Stockholm', phone: '08-555 010 21', lastLogonDays: 0.4, createdDays: 820, extra: ['FileShare-Ekonomi'], manager: 'Emma Söderberg' },
  { sam: 'emma.soderberg', name: 'Emma Söderberg', title: 'Ekonomichef', dept: 'Ekonomi', office: 'Stockholm', phone: '08-555 010 22', lastLogonDays: 0.15, createdDays: 2100, extra: ['FileShare-Ekonomi', 'VPN-Users'], manager: 'Clara Moberg' },
  { sam: 'amelia.rosen', name: 'Amelia Rosén', title: 'Löneadministratör', dept: 'Ekonomi', office: 'Göteborg', phone: '031-555 020 21', lastLogonDays: 2.1, createdDays: 260, extra: ['FileShare-Ekonomi'] },
  { sam: 'johan.berg', name: 'Johan Berg', title: 'Säljare', dept: 'Sälj', office: 'Stockholm', phone: '08-555 010 30', lastLogonDays: 0.02, createdDays: 1180, extra: ['VPN-Users'] },
  { sam: 'hugo.dahl', name: 'Hugo Dahl', title: 'Key Account Manager', dept: 'Sälj', office: 'Stockholm', phone: '08-555 010 31', lastLogonDays: 0.6, createdDays: 940, extra: ['VPN-Users'] },
  { sam: 'viktor.ahlin', name: 'Viktor Ahlin', title: 'Säljare', dept: 'Sälj', office: 'Göteborg', phone: '031-555 020 31', lastLogonDays: 0.9, createdDays: 520, extra: ['VPN-Users'] },
  { sam: 'axel.lindberg', name: 'Axel Lindberg', title: 'Säljare', dept: 'Sälj', office: 'Stockholm', phone: '08-555 010 32', enabled: false, lastLogonDays: 210, createdDays: 1300 },
  { sam: 'moa.strand', name: 'Moa Strand', title: 'Marknadskoordinator', dept: 'Marknad', office: 'Stockholm', phone: '08-555 010 40', lastLogonDays: 0.1, createdDays: 640 },
  { sam: 'alice.bergstrom', name: 'Alice Bergström', title: 'Marknadschef', dept: 'Marknad', office: 'Stockholm', phone: '08-555 010 41', lastLogonDays: 0.3, createdDays: 1260, extra: ['VPN-Users'] },
  { sam: 'nora.eklund', name: 'Nora Eklund', title: 'Grafisk formgivare', dept: 'Marknad', office: 'Göteborg', phone: '031-555 020 41', lastLogonDays: 4.5, createdDays: 180 },
  { sam: 'linnea.ek', name: 'Linnea Ek', title: 'HR-specialist', dept: 'HR', office: 'Stockholm', phone: '08-555 010 50', lastLogonDays: 0.07, createdDays: 900 },
  { sam: 'sara.nyberg', name: 'Sara Nyberg', title: 'HR-chef', dept: 'HR', office: 'Stockholm', phone: '08-555 010 51', lastLogonDays: 0.2, createdDays: 1700, extra: ['VPN-Users'] },
  { sam: 'clara.moberg', name: 'Clara Moberg', title: 'VD', dept: 'Ledning', office: 'Stockholm', phone: '08-555 010 60', lastLogonDays: 0.04, createdDays: 2400, extra: ['VPN-Users', 'RDP-Users'] },
  { sam: 'adam.sjoberg', name: 'Adam Sjöberg', title: 'Ekonomichef', dept: 'Ledning', office: 'Göteborg', phone: '031-555 020 60', lastLogonDays: 0.5, createdDays: 1980, extra: ['VPN-Users', 'RDP-Users'] },
  { sam: 'noah.wallin', name: 'Noah Wallin', title: 'Produktionstekniker', dept: 'Produktion', office: 'Göteborg', phone: '031-555 020 70', lastLogonDays: 0.8, createdDays: 700 },
  { sam: 'leo.hansson', name: 'Leo Hansson', title: 'Produktionstekniker', dept: 'Produktion', office: 'Göteborg', phone: '031-555 020 71', lastLogonDays: 1.6, createdDays: 480 },
  { sam: 'ludvig.hedlund', name: 'Ludvig Hedlund', title: 'Produktionsledare', dept: 'Produktion', office: 'Göteborg', phone: '031-555 020 72', lastLogonDays: 0.25, createdDays: 1430, extra: ['VPN-Users'] },
  { sam: 'wilma.sand', name: 'Wilma Sand', title: 'Supporttekniker', dept: 'IT', office: 'Stockholm', phone: '08-555 010 06', enabled: false, locked: true, lastLogonDays: 45, createdDays: 380, extra: ['IT-Support'] },
]

const DEPT_GROUP: Record<string, string | undefined> = {
  IT: 'IT-Support',
  Ekonomi: 'Ekonomi',
  Sälj: 'Sälj',
  Marknad: 'Marknad',
  HR: 'HR',
  Ledning: 'Ledning',
  Produktion: 'Produktion',
}

interface GroupSeed {
  sam: string
  name: string
  description: string
  scope: AdGroup['scope']
  category: AdGroup['category']
  managedBy: string
}

const GROUP_SEEDS: GroupSeed[] = [
  { sam: 'Domain Users', name: 'Domain Users', description: 'Standardgrupp för alla domänanvändare', scope: 'Global', category: 'Security', managedBy: 'Anna Lindqvist' },
  { sam: 'Domain Admins', name: 'Domain Admins', description: 'Full administrativ behörighet i domänen', scope: 'Global', category: 'Security', managedBy: 'Anna Lindqvist' },
  { sam: 'IT-Support', name: 'IT-Support', description: 'Helpdesk och teknisk support', scope: 'Global', category: 'Security', managedBy: 'Anna Lindqvist' },
  { sam: 'Ekonomi', name: 'Ekonomi', description: 'Åtkomst till ekonomisystem och filandel', scope: 'Global', category: 'Security', managedBy: 'Emma Söderberg' },
  { sam: 'Sälj', name: 'Sälj', description: 'CRM och säljresurser', scope: 'Global', category: 'Security', managedBy: 'Hugo Dahl' },
  { sam: 'Marknad', name: 'Marknad', description: 'Marknadsföringsmaterial och verktyg', scope: 'Global', category: 'Security', managedBy: 'Alice Bergström' },
  { sam: 'HR', name: 'HR', description: 'HR-system och personaluppgifter', scope: 'Global', category: 'Security', managedBy: 'Sara Nyberg' },
  { sam: 'Ledning', name: 'Ledning', description: 'Ledningsgruppens resurser', scope: 'Global', category: 'Security', managedBy: 'Clara Moberg' },
  { sam: 'Produktion', name: 'Produktion', description: 'Produktionssystem och drift', scope: 'Global', category: 'Security', managedBy: 'Ludvig Hedlund' },
  { sam: 'VPN-Users', name: 'VPN-Users', description: 'Fjärråtkomst via VPN', scope: 'Global', category: 'Security', managedBy: 'Filip Lund' },
  { sam: 'RDP-Users', name: 'RDP-Users', description: 'Rättighet att logga in på RDS', scope: 'DomainLocal', category: 'Security', managedBy: 'Erik Sundberg' },
  { sam: 'FileShare-Ekonomi', name: 'FileShare-Ekonomi', description: 'Skrivrättighet på ekonomifilen', scope: 'DomainLocal', category: 'Security', managedBy: 'Emma Söderberg' },
  { sam: 'WSUS-Admins', name: 'WSUS-Admins', description: 'Administrerar Windows-uppdateringar', scope: 'Global', category: 'Security', managedBy: 'Erik Sundberg' },
  { sam: 'Backup-Operators', name: 'Backup-Operators', description: 'Får hantera säkerhetskopior', scope: 'DomainLocal', category: 'Security', managedBy: 'Erik Sundberg' },
  { sam: 'Helpdesk-Night', name: 'Helpdesk-Night', description: 'Nattjour för support', scope: 'Global', category: 'Security', managedBy: 'Sofia Nyström' },
]

const DAY = 86_400_000

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * DAY).toISOString()
}

const memberships = new Map<string, Set<string>>()

function initMemberships(): void {
  memberships.clear()
  for (const group of GROUP_SEEDS) memberships.set(group.sam, new Set())
  for (const person of PEOPLE) {
    memberships.get('Domain Users')?.add(person.sam)
    const deptGroup = DEPT_GROUP[person.dept]
    if (deptGroup) memberships.get(deptGroup)?.add(person.sam)
    for (const extra of person.extra ?? []) memberships.get(extra)?.add(person.sam)
  }
}

initMemberships()

function userGroups(sam: string): string[] {
  const result: string[] = []
  for (const [group, members] of memberships) {
    if (members.has(sam)) result.push(group)
  }
  return result.sort()
}

function buildUsers(): AdUser[] {
  return PEOPLE.map((person) => {
    const groups = userGroups(person.sam)
    return {
      sam: person.sam,
      displayName: person.name,
      upn: `${person.sam}@nordvind.local`,
      title: person.title,
      department: person.dept,
      office: person.office,
      enabled: person.enabled ?? true,
      locked: person.locked ?? false,
      passwordNeverExpires: person.pne ?? false,
      lastLogon: person.lastLogonDays >= 0 ? isoDaysAgo(person.lastLogonDays) : null,
      created: isoDaysAgo(person.createdDays),
      groups,
      phone: person.phone,
      manager: person.manager ?? '',
    }
  })
}

function buildGroups(): AdGroup[] {
  return GROUP_SEEDS.map((group) => ({
    sam: group.sam,
    name: group.name,
    description: group.description,
    scope: group.scope,
    category: group.category,
    managedBy: group.managedBy,
    dn: `CN=${group.name},OU=Grupper,DC=nordvind,DC=local`,
    members: memberships.get(group.sam)?.size ?? 0,
  }))
}

function buildComputers(): AdComputer[] {
  const fromCatalog: AdComputer[] = HOST_CATALOG.map((spec) => ({
    name: spec.hostname,
    os: spec.os,
    enabled: !spec.offline,
    lastLogon: spec.offline ? isoDaysAgo(2.3) : isoDaysAgo(Math.random() * 0.2),
    ou: spec.role === 'server' ? 'Servrar' : `Datorer/${spec.site}`,
    description: spec.department ?? '',
  }))

  const stale: AdComputer[] = [
    { name: 'WS-0781', os: 'Windows 10 Enterprise', enabled: true, lastLogon: isoDaysAgo(231), ou: 'Datorer/Stockholm', description: 'Ej återlämnad vid offboarding' },
    { name: 'LT-0620', os: 'Windows 10 Pro', enabled: true, lastLogon: isoDaysAgo(148), ou: 'Datorer/Göteborg', description: '' },
    { name: 'WS-0904', os: 'Windows 11 Enterprise', enabled: false, lastLogon: isoDaysAgo(94), ou: 'Datorer/Stockholm', description: 'Reservdator lager' },
    { name: 'SRV-OLD01', os: 'Windows Server 2016 Standard', enabled: false, lastLogon: isoDaysAgo(412), ou: 'Servrar', description: 'Avvecklad' },
  ]

  return [...fromCatalog, ...stale]
}

function matches(value: string, query: string): boolean {
  return value.toLowerCase().includes(query.toLowerCase())
}

export function adOverview(): AdOverview {
  const users = buildUsers()
  const computers = buildComputers()
  const staleLimit = Date.now() - 90 * DAY
  return {
    users: users.length,
    enabledUsers: users.filter((user) => user.enabled).length,
    disabledUsers: users.filter((user) => !user.enabled).length,
    lockedUsers: users.filter((user) => user.locked).length,
    computers: computers.length,
    groups: GROUP_SEEDS.length,
    staleComputers: computers.filter(
      (computer) => !computer.lastLogon || new Date(computer.lastLogon).getTime() < staleLimit,
    ).length,
    ouCount: adOus().length,
  }
}

export function adUsers(query = ''): AdUser[] {
  const users = buildUsers()
  if (!query.trim()) return users
  return users.filter(
    (user) =>
      matches(user.displayName, query) ||
      matches(user.sam, query) ||
      matches(user.title, query) ||
      matches(user.department, query),
  )
}

export function adGroups(query = ''): AdGroup[] {
  const groups = buildGroups()
  if (!query.trim()) return groups
  return groups.filter((group) => matches(group.name, query) || matches(group.description, query))
}

export function adGroupDetail(sam: string): { group: AdGroup; members: AdMember[] } | null {
  const group = buildGroups().find((item) => item.sam.toLowerCase() === sam.toLowerCase())
  if (!group) return null
  const memberSams = memberships.get(group.sam) ?? new Set<string>()
  const members: AdMember[] = buildUsers()
    .filter((user) => memberSams.has(user.sam))
    .map((user): AdMember => ({
      name: user.displayName,
      sam: user.sam,
      type: 'Användare',
      title: user.title,
      department: user.department,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'sv'))
  return { group, members }
}

export function addAdMember(sam: string, memberSam: string): { group: AdGroup; members: AdMember[] } {
  const group = GROUP_SEEDS.find((item) => item.sam.toLowerCase() === sam.toLowerCase())
  if (!group) throw new Error(`Gruppen "${sam}" finns inte`)
  const user = PEOPLE.find((person) => person.sam.toLowerCase() === memberSam.toLowerCase())
  if (!user) throw new Error(`Användaren "${memberSam}" finns inte`)
  const set = memberships.get(group.sam)!
  if (set.has(user.sam)) throw new Error(`${user.name} är redan medlem i ${group.name}`)
  set.add(user.sam)
  return adGroupDetail(group.sam)!
}

export function removeAdMember(sam: string, memberSam: string): { group: AdGroup; members: AdMember[] } {
  const group = GROUP_SEEDS.find((item) => item.sam.toLowerCase() === sam.toLowerCase())
  if (!group) throw new Error(`Gruppen "${sam}" finns inte`)
  if (group.sam === 'Domain Users') throw new Error('Domain Users är en primär grupp och kan inte tömmas')
  const set = memberships.get(group.sam)!
  const user = PEOPLE.find((person) => person.sam.toLowerCase() === memberSam.toLowerCase())
  if (!user || !set.has(user.sam)) throw new Error('Användaren är inte medlem i gruppen')
  set.delete(user.sam)
  return adGroupDetail(group.sam)!
}

export function adComputers(query = ''): AdComputer[] {
  const computers = buildComputers()
  if (!query.trim()) return computers
  return computers.filter(
    (computer) => matches(computer.name, query) || matches(computer.os, query) || matches(computer.ou, query),
  )
}

export function adOus(): AdOu[] {
  const users = buildUsers().filter((user) => user.enabled)
  const computers = buildComputers()

  const depts = ['IT', 'Ekonomi', 'Sälj', 'Marknad', 'HR', 'Ledning', 'Produktion']
  const ous: AdOu[] = [
    {
      name: 'Nordvind AB',
      dn: 'DC=nordvind,DC=local',
      users: users.length,
      computers: computers.length,
      groups: GROUP_SEEDS.length,
    },
    {
      name: 'Användare',
      dn: 'OU=Användare,DC=nordvind,DC=local',
      users: users.length,
      computers: 0,
      groups: 0,
    },
    ...depts.map((dept) => ({
      name: `Användare/${dept}`,
      dn: `OU=${dept},OU=Användare,DC=nordvind,DC=local`,
      users: users.filter((user) => user.department === dept).length,
      computers: 0,
      groups: 0,
    })),
    {
      name: 'Datorer',
      dn: 'OU=Datorer,DC=nordvind,DC=local',
      users: 0,
      computers: computers.filter((computer) => computer.ou.startsWith('Datorer')).length,
      groups: 0,
    },
    {
      name: 'Datorer/Stockholm',
      dn: 'OU=Stockholm,OU=Datorer,DC=nordvind,DC=local',
      users: 0,
      computers: computers.filter((computer) => computer.ou === 'Datorer/Stockholm').length,
      groups: 0,
    },
    {
      name: 'Datorer/Göteborg',
      dn: 'OU=Göteborg,OU=Datorer,DC=nordvind,DC=local',
      users: 0,
      computers: computers.filter((computer) => computer.ou === 'Datorer/Göteborg').length,
      groups: 0,
    },
    {
      name: 'Servrar',
      dn: 'OU=Servrar,DC=nordvind,DC=local',
      users: 0,
      computers: computers.filter((computer) => computer.ou === 'Servrar').length,
      groups: 0,
    },
    {
      name: 'Grupper',
      dn: 'OU=Grupper,DC=nordvind,DC=local',
      users: 0,
      computers: 0,
      groups: GROUP_SEEDS.length,
    },
  ]

  return ous
}

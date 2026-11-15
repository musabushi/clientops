export type HostRole = 'server' | 'workstation' | 'laptop'
export type HostStatus = 'online' | 'warning' | 'offline'
export type Mode = 'demo' | 'live'
export type AlertSeverity = 'critical' | 'warning' | 'info'

export interface Settings {
  company: string
  domain: string
  mode: Mode
  refreshSeconds: number
  diskWarningPct: number
  diskCriticalPct: number
  ramWarningPct: number
  scriptTimeoutSeconds: number
  requireConfirm: boolean
  readOnly: boolean
}

export interface InventoryHost {
  id: string
  hostname: string
  fqdn: string
  role: HostRole
  site: string
  department?: string
  tags: string[]
  notes: string
  source: 'demo' | 'ad' | 'manual'
  createdAt: string
}

export interface DiskInfo {
  device: string
  label: string
  fs: string
  totalGB: number
  freeGB: number
  usedPct: number
}

export interface ServiceInfo {
  name: string
  displayName: string
  status: 'Running' | 'Stopped' | 'Paused'
  startup: 'Automatic' | 'Manual' | 'Disabled'
}

export interface ProcessInfo {
  name: string
  pid: number
  cpuPct: number
  memMB: number
}

export interface HotfixInfo {
  id: string
  description: string
  installedOn: string
}

export interface NetworkInfo {
  adapter: string
  ip: string
  prefix: number
  mac: string
  gateway: string
  dns: string[]
  dhcp: boolean
  speedMbps: number
}

export interface DefenderInfo {
  status: 'ok' | 'atRisk' | 'disabled'
  signatureAgeDays: number
  realtimeEnabled: boolean
}

export interface HealthWarning {
  code: string
  message: string
  severity: AlertSeverity
}

export interface MetricSeries {
  cpu: number[]
  ram: number[]
  disk: number[]
}

export interface HostSnapshot {
  hostId: string
  hostname: string
  fqdn: string
  role: HostRole
  site: string
  department?: string
  status: HostStatus
  healthScore: number
  warnings: HealthWarning[]
  lastSeen: string
  os: string
  osVersion: string
  build: string
  manufacturer: string
  model: string
  serial: string
  ip: string
  mac: string
  domainJoined: boolean
  uptimeSeconds: number
  bootTime: string
  cpu: { model: string; cores: number; loadPct: number }
  ram: { totalGB: number; usedGB: number; usedPct: number }
  disks: DiskInfo[]
  network: NetworkInfo
  services: ServiceInfo[]
  processes: ProcessInfo[]
  hotfixes: HotfixInfo[]
  loggedOnUser: string | null
  pendingReboot: boolean
  defender: DefenderInfo
  bitlocker: 'On' | 'Off' | 'Unknown'
  adGroups: string[]
  tags: string[]
  notes: string
  metricSeries: MetricSeries
}

export type HostSummary = Omit<HostSnapshot, 'processes' | 'hotfixes' | 'services'> & {
  openAlerts: number
}

export type AuditResult = 'running' | 'success' | 'failed' | 'info' | 'denied'

export interface AuditEntry {
  id: string
  ts: string
  actor: string
  action: string
  target: string
  detail: string
  result: AuditResult
  hostId?: string
  durationMs?: number
}

export interface SavedScript {
  id: string
  name: string
  description: string
  category: string
  code: string
  destructive: boolean
  createdBy: string
  createdAt: string
  builtIn?: boolean
}

export interface JobEvent {
  seq: number
  ts: string
  stream: 'stdout' | 'stderr' | 'system'
  text: string
}

export type JobStatus = 'running' | 'success' | 'failed' | 'cancelled'

export interface Job {
  id: string
  hostId: string
  hostname: string
  scriptName: string
  code: string
  status: JobStatus
  startedAt: string
  finishedAt?: string
  exitCode?: number
  events?: JobEvent[]
}

export interface DashboardAlert {
  code: string
  hostId: string
  hostname: string
  message: string
  severity: AlertSeverity
}

export interface DashboardDisk {
  hostId: string
  hostname: string
  device: string
  label: string
  totalGB: number
  freeGB: number
  usedPct: number
  severity: AlertSeverity
}

export interface DashboardData {
  generatedAt: string
  demo: boolean
  kpis: {
    total: number
    online: number
    warning: number
    offline: number
    alerts: number
    criticalAlerts: number
    avgCpu: number
    avgRam: number
    avgDisk: number
    patchCompliance: number
  }
  hosts: HostSummary[]
  alerts: DashboardAlert[]
  disks: DashboardDisk[]
  fleet: MetricSeries
  sites: Array<{ site: string; hosts: number; online: number; alerts: number }>
  activity: AuditEntry[]
  recentJobs: Job[]
}

export interface SystemInfo {
  app: string
  version: string
  mode: Mode
  user: string
  host: string
  platform: string
  powershell: string
  adModule: boolean
  domainJoined: boolean
  domain: string
  startedAt: string
  demo: boolean
}

export interface AdUser {
  sam: string
  displayName: string
  upn: string
  title: string
  department: string
  office: string
  enabled: boolean
  locked: boolean
  passwordNeverExpires: boolean
  lastLogon: string | null
  created: string
  groups: string[]
  phone: string
  manager: string
}

export interface AdGroup {
  sam: string
  name: string
  description: string
  scope: 'Global' | 'DomainLocal' | 'Universal'
  category: 'Security' | 'Distribution'
  managedBy: string
  dn: string
  members: number
}

export interface AdComputer {
  name: string
  os: string
  enabled: boolean
  lastLogon: string | null
  ou: string
  description: string
}

export interface AdOu {
  name: string
  dn: string
  users: number
  computers: number
  groups: number
}

export interface AdMember {
  name: string
  sam: string
  type: 'Användare' | 'Dator' | 'Grupp'
  title?: string
  department?: string
}

export interface AdOverview {
  users: number
  enabledUsers: number
  disabledUsers: number
  lockedUsers: number
  computers: number
  groups: number
  staleComputers: number
  ouCount: number
}

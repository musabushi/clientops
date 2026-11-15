import { jobs } from '../lib/jobs.js'
import { store } from '../lib/store.js'
import { collectAll, collectOne, isDemoMode, toSummary } from '../providers/index.js'
import type {
  AlertSeverity,
  HostSnapshot,
  HostSummary,
  InventoryHost,
  Job,
  MetricSeries,
} from '../types.js'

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
  activity: typeof store.data.audit
  recentJobs: Array<Omit<Job, 'events'>>
}

const DAY = 86_400_000

function round(value: number, decimals = 0): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function averageSeries(snapshots: HostSnapshot[], key: keyof MetricSeries): number[] {
  const arrays = snapshots.map((snapshot) => snapshot.metricSeries[key]).filter((values) => values.length > 0)
  if (!arrays.length) return Array.from({ length: 24 }, () => 0)
  const length = Math.min(24, Math.min(...arrays.map((values) => values.length)))
  return Array.from({ length }, (_, index) => {
    const values = arrays.map((values) => values[values.length - length + index] ?? 0)
    return round(values.reduce((sum, value) => sum + value, 0) / values.length, 1)
  })
}

function diskSeverity(usedPct: number, warning: number, critical: number): AlertSeverity {
  if (usedPct >= critical) return 'critical'
  if (usedPct >= warning) return 'warning'
  return 'info'
}

export async function getDashboard(): Promise<DashboardData> {
  const settings = store.data.settings
  const inventory = store.data.hosts
  const snapshots = await collectAll(inventory)
  const online = snapshots.filter((snapshot) => snapshot.status !== 'offline')

  const alerts: DashboardAlert[] = snapshots
    .flatMap((snapshot) =>
      snapshot.warnings.map((warning) => ({
        code: warning.code,
        hostId: snapshot.hostId,
        hostname: snapshot.hostname,
        message: warning.message,
        severity: warning.severity,
      })),
    )
    .sort((a, b) => {
      const order = { critical: 0, warning: 1, info: 2 }
      return order[a.severity] - order[b.severity] || a.hostname.localeCompare(b.hostname)
    })

  const disks: DashboardDisk[] = snapshots
    .flatMap((snapshot) =>
      snapshot.disks.map((disk) => ({
        hostId: snapshot.hostId,
        hostname: snapshot.hostname,
        device: disk.device,
        label: disk.label,
        totalGB: disk.totalGB,
        freeGB: disk.freeGB,
        usedPct: disk.usedPct,
        severity: diskSeverity(disk.usedPct, settings.diskWarningPct, settings.diskCriticalPct),
      })),
    )
    .sort((a, b) => b.usedPct - a.usedPct)
    .slice(0, 8)

  const allDisks = snapshots.flatMap((snapshot) => snapshot.disks)
  const patchFresh = snapshots.filter((snapshot) => {
    const latest = snapshot.hotfixes
      .map((hotfix) => hotfix.installedOn)
      .filter(Boolean)
      .sort()
      .at(-1)
    if (!latest) return false
    return Date.now() - new Date(latest).getTime() < 45 * DAY
  })

  const siteMap = new Map<string, { hosts: number; online: number; alerts: number }>()
  for (const snapshot of snapshots) {
    const entry = siteMap.get(snapshot.site) ?? { hosts: 0, online: 0, alerts: 0 }
    entry.hosts += 1
    if (snapshot.status !== 'offline') entry.online += 1
    entry.alerts += snapshot.warnings.filter((warning) => warning.severity !== 'info').length
    siteMap.set(snapshot.site, entry)
  }

  return {
    generatedAt: new Date().toISOString(),
    demo: isDemoMode(),
    kpis: {
      total: snapshots.length,
      online: snapshots.filter((snapshot) => snapshot.status === 'online').length,
      warning: snapshots.filter((snapshot) => snapshot.status === 'warning').length,
      offline: snapshots.filter((snapshot) => snapshot.status === 'offline').length,
      alerts: alerts.filter((alert) => alert.severity !== 'info').length,
      criticalAlerts: alerts.filter((alert) => alert.severity === 'critical').length,
      avgCpu: round(
        online.length ? online.reduce((sum, snapshot) => sum + snapshot.cpu.loadPct, 0) / online.length : 0,
      ),
      avgRam: round(
        online.length ? online.reduce((sum, snapshot) => sum + snapshot.ram.usedPct, 0) / online.length : 0,
      ),
      avgDisk: round(
        allDisks.length ? allDisks.reduce((sum, disk) => sum + disk.usedPct, 0) / allDisks.length : 0,
      ),
      patchCompliance: round(snapshots.length ? (patchFresh.length / snapshots.length) * 100 : 0),
    },
    hosts: snapshots.map(toSummary),
    alerts: alerts.slice(0, 10),
    disks,
    fleet: {
      cpu: averageSeries(snapshots, 'cpu'),
      ram: averageSeries(snapshots, 'ram'),
      disk: averageSeries(snapshots, 'disk'),
    },
    sites: [...siteMap.entries()]
      .map(([site, value]) => ({ site, ...value }))
      .sort((a, b) => b.hosts - a.hosts),
    activity: store.data.audit.slice(0, 8),
    recentJobs: jobs.list(6),
  }
}

export async function getHosts(): Promise<HostSummary[]> {
  const snapshots = await collectAll(store.data.hosts)
  return snapshots.map(toSummary).sort((a, b) => a.hostname.localeCompare(b.hostname))
}

export async function getHostDetail(
  id: string,
  force = false,
): Promise<{ host: InventoryHost; snapshot: HostSnapshot } | null> {
  const host = store.data.hosts.find((item) => item.id === id)
  if (!host) return null
  const snapshot = await collectOne(host, force)
  return { host, snapshot }
}

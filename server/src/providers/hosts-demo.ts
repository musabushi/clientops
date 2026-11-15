import { specFor, specFromInventory, type HostSpec } from '../data/catalog.js'
import { applyHealth } from '../lib/health.js'
import { store } from '../lib/store.js'
import type {
  DiskInfo,
  HostSnapshot,
  HotfixInfo,
  InventoryHost,
  ProcessInfo,
  ServiceInfo,
} from '../types.js'

function hashString(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function specForInventory(inv: InventoryHost): HostSpec {
  return specFor(inv.hostname) ?? specFromInventory(inv.hostname, inv.role, inv.site)
}

const SERVICE_DEFS: Record<string, { displayName: string; startup: ServiceInfo['startup'] }> = {
  WinRM: { displayName: 'Windows Remote Management (WS-Management)', startup: 'Automatic' },
  LanmanServer: { displayName: 'Server', startup: 'Automatic' },
  Spooler: { displayName: 'Print Spooler', startup: 'Automatic' },
  wuauserv: { displayName: 'Windows Update', startup: 'Manual' },
  BITS: { displayName: 'Background Intelligent Transfer Service', startup: 'Manual' },
  TermService: { displayName: 'Remote Desktop Services', startup: 'Automatic' },
  MSSQLSERVER: { displayName: 'SQL Server (MSSQLSERVER)', startup: 'Automatic' },
  VMMS: { displayName: 'Hyper-V Virtual Machine Management', startup: 'Automatic' },
  W3SVC: { displayName: 'World Wide Web Publishing Service', startup: 'Automatic' },
}

function buildServices(spec: HostSpec): ServiceInfo[] {
  const names = ['WinRM', 'LanmanServer', 'Spooler', 'wuauserv', 'BITS']
  if (spec.hostname === 'SRV-SQL01') names.push('MSSQLSERVER')
  if (spec.hostname === 'SRV-RDS01') names.push('TermService')
  if (spec.hostname === 'SRV-HV01') names.push('VMMS')
  if (spec.hostname === 'SRV-WEB01') names.push('W3SVC')

  return names.map((name) => {
    const def = SERVICE_DEFS[name]!
    const stopped = spec.stoppedServices?.includes(name) ?? false
    return {
      name,
      displayName: def.displayName,
      status: stopped ? 'Stopped' : 'Running',
      startup: def.startup,
    }
  })
}

function buildProcesses(spec: HostSpec, seed: number): ProcessInfo[] {
  const rand = mulberry32(seed ^ 0x5bf03635)
  const tables: Record<string, string[]> = {
    server: ['System', 'svchost.exe', 'MsMpEng.exe', 'lsass.exe', 'svchost.exe'],
    workstation: ['explorer.exe', 'msedge.exe', 'OUTLOOK.EXE', 'Teams.exe', 'Code.exe'],
    laptop: ['explorer.exe', 'msedge.exe', 'Teams.exe', 'OneDrive.exe', 'OUTLOOK.EXE'],
  }
  const extras = spec.hostname === 'SRV-SQL01' ? ['sqlservr.exe', 'svchost.exe'] : []
  if (spec.hostname === 'SRV-WEB01') extras.push('w3wp.exe')
  const base = [...tables[spec.role]!, ...extras]
  const count = 5

  return Array.from({ length: count }, (_, index) => {
    const name = base[index % base.length]!
    const isHeavy = name === 'sqlservr.exe' || name === 'msedge.exe'
    return {
      name,
      pid: 400 + Math.floor(rand() * 12000),
      cpuPct: round(isHeavy ? 4 + rand() * 18 : rand() * 6, 1),
      memMB: round(
        name === 'sqlservr.exe' ? 2400 + rand() * 3200 : isHeavy ? 600 + rand() * 1600 : 40 + rand() * 420,
        0,
      ),
    }
  }).sort((a, b) => b.memMB - a.memMB)
}

const STALE_PATCH_HOSTS = new Set(['SRV-APP01', 'LT-2001', 'WS-1004'])

function buildHotfixes(spec: HostSpec, now: number): HotfixInfo[] {
  const offsets = STALE_PATCH_HOSTS.has(spec.hostname)
    ? [86, 118, 150, 178]
    : [3, 34, 63, 91]
  const ids = ['KB5063878', 'KB5064401', 'KB5058411', 'KB5053598']
  return offsets.map((days, index) => ({
    id: ids[index]!,
    description: `${new Date(now - days * 86_400_000).toISOString().slice(0, 7)} Säkerhetsuppdatering`,
    installedOn: new Date(now - days * 86_400_000).toISOString().slice(0, 10),
  }))
}

function buildDisks(spec: HostSpec, now: number): DiskInfo[] {
  return spec.disks.map((disk, index) => {
    const drift = Math.sin(now / 3_600_000 + index * 2.1 + hashString(spec.hostname) % 10) * 0.8
    const usedPct = round(clamp(disk.usedPct + drift, 3, 99.4))
    return {
      device: disk.device,
      label: disk.label,
      fs: disk.fs,
      totalGB: disk.totalGB,
      freeGB: round(disk.totalGB * (1 - usedPct / 100)),
      usedPct,
    }
  })
}

function seriesAround(base: number, amplitude: number, phase: number, points: number, now: number): number[] {
  const bucket = Math.floor(now / 60_000)
  return Array.from({ length: points }, (_, index) => {
    const minute = bucket - (points - 1 - index)
    const value =
      base + Math.sin(minute / 6.5 + phase) * amplitude + Math.sin(minute / 2.7 + phase * 1.7) * amplitude * 0.3
    return round(clamp(value, 1, 99))
  })
}

export function demoSnapshot(inv: InventoryHost): HostSnapshot {
  const spec = specForInventory(inv)
  const now = Date.now()
  const seed = hashString(inv.hostname)
  const rand = mulberry32(seed)
  const rand2 = mulberry32(seed ^ 0x9e3779b9)

  const offline = spec.offline ?? false
  const uptimeSeconds = offline ? 0 : spec.uptimeHours * 3600 + Math.floor((now / 1000) % 3600)
  const bootTime = new Date(now - uptimeSeconds * 1000).toISOString()

  const cpuBase = spec.role === 'server' ? 10 + rand() * 26 : 5 + rand() * 17
  const cpuLoad = offline
    ? 0
    : round(clamp(cpuBase + Math.sin(now / 38_000 + (seed % 360)) * 6 + Math.sin(now / 7_100) * 3, 1, 98))

  const ramBase = spec.role === 'server' ? 44 + rand2() * 34 : 38 + rand2() * 30
  const ramUsedPct = offline ? round(ramBase) : round(clamp(ramBase + Math.sin(now / 90_000) * 3, 15, 97))
  const disks = buildDisks(spec, now)
  const averageDisk = disks.reduce((sum, disk) => sum + disk.usedPct, 0) / disks.length

  const snapshot: HostSnapshot = {
    hostId: inv.id,
    hostname: spec.hostname,
    fqdn: inv.fqdn,
    role: spec.role,
    site: inv.site,
    department: spec.department,
    status: offline ? 'offline' : 'online',
    healthScore: 0,
    warnings: [],
    lastSeen: new Date(offline ? now - 2.3 * 86_400_000 : now - 4_000 - rand() * 40_000).toISOString(),
    os: spec.os,
    osVersion: spec.osVersion,
    build: spec.build,
    manufacturer: spec.manufacturer,
    model: spec.model,
    serial: spec.serial,
    ip: spec.ip,
    mac: spec.mac,
    domainJoined: true,
    uptimeSeconds,
    bootTime,
    cpu: { model: spec.cpuModel, cores: spec.cores, loadPct: cpuLoad },
    ram: {
      totalGB: spec.ramGB,
      usedGB: round((spec.ramGB * ramUsedPct) / 100),
      usedPct: ramUsedPct,
    },
    disks,
    network: {
      adapter:
        spec.manufacturer === 'VMware, Inc.'
          ? 'vmxnet3 Ethernet Adapter'
          : spec.role === 'laptop'
            ? 'Intel(R) Wi-Fi 6E AX211 160MHz'
            : 'Intel(R) Ethernet Connection I219-LM',
      ip: spec.ip,
      prefix: 24,
      mac: spec.mac,
      gateway: `${spec.ip.split('.').slice(0, 3).join('.')}.1`,
      dns: ['10.20.0.10', '10.20.0.11'],
      dhcp: spec.role !== 'server',
      speedMbps: spec.role === 'laptop' ? 866 : 1000,
    },
    services: buildServices(spec),
    processes: buildProcesses(spec, seed),
    hotfixes: buildHotfixes(spec, now),
    loggedOnUser: spec.loggedOnUser ?? null,
    pendingReboot: spec.pendingReboot ?? false,
    defender: {
      status: spec.defender ?? 'ok',
      signatureAgeDays: spec.signatureAgeDays ?? 0,
      realtimeEnabled: (spec.defender ?? 'ok') === 'ok',
    },
    bitlocker: spec.bitlocker,
    adGroups: spec.adGroups,
    tags: inv.tags,
    notes: inv.notes,
    metricSeries: {
      cpu: seriesAround(cpuBase, 7, seed % 6, 24, now),
      ram: seriesAround(ramBase, 3.5, (seed % 6) + 1, 24, now),
      disk: seriesAround(averageDisk, 0.6, (seed % 6) + 2, 24, now),
    },
  }

  return applyHealth(snapshot, store.data.settings)
}

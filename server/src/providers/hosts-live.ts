import { applyHealth } from '../lib/health.js'
import { runPowerShellJson } from '../lib/powershell.js'
import { store } from '../lib/store.js'
import type {
  DiskInfo,
  HostSnapshot,
  HotfixInfo,
  InventoryHost,
  MetricSeries,
  NetworkInfo,
  ProcessInfo,
  ServiceInfo,
} from '../types.js'

interface RawDisk {
  device?: string
  label?: string
  fs?: string
  totalGB?: number
  freeGB?: number
  usedPct?: number
}

interface RawHotfix {
  id?: string
  description?: string
  installedOn?: string
}

interface RawService {
  name?: string
  displayName?: string
  status?: string
  startup?: string
}

interface RawProcess {
  name?: string
  pid?: number
  memMB?: number
}

interface RawNetwork {
  adapter?: string
  ip?: string
  mask?: string
  mac?: string
  gateway?: string
  dns?: string[] | null
  dhcp?: boolean
}

interface RawHost {
  hostname?: string
  osCaption?: string
  osVersion?: string
  osBuild?: string
  manufacturer?: string
  model?: string
  serial?: string
  totalRamBytes?: number
  freeRamBytes?: number
  cpuName?: string
  cpuCores?: number
  cpuLoad?: number
  bootTime?: string
  uptimeSeconds?: number
  user?: string
  domain?: string
  disks?: RawDisk[] | null
  network?: RawNetwork | null
  services?: RawService[] | null
  processes?: RawProcess[] | null
  hotfixes?: RawHotfix[] | null
  pendingReboot?: boolean
  defenderStatus?: string
  signatureAgeDays?: number
  realtime?: boolean
  bitlocker?: string
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function maskToPrefix(mask?: string): number {
  if (!mask) return 24
  return mask
    .split('.')
    .reduce((total, part) => {
      const value = Number(part)
      if (!Number.isFinite(value)) return total
      return total + value.toString(2).split('').filter((bit) => bit === '1').length
    }, 0)
}

function normalizeService(service: RawService): ServiceInfo {
  const status = service.status === 'Stopped' || service.status === 'Paused' ? service.status : 'Running'
  const startup =
    service.startup === 'Manual' || service.startup === 'Disabled' ? service.startup : 'Automatic'
  return {
    name: service.name ?? 'okänd',
    displayName: service.displayName ?? service.name ?? 'Okänd tjänst',
    status,
    startup,
  }
}

function normalizeDefender(raw: RawHost): HostSnapshot['defender'] {
  if (raw.defenderStatus === 'ok' || raw.defenderStatus === 'atRisk') {
    return {
      status: raw.defenderStatus,
      signatureAgeDays: Number(raw.signatureAgeDays ?? 0),
      realtimeEnabled: Boolean(raw.realtime),
    }
  }
  return { status: 'disabled', signatureAgeDays: 0, realtimeEnabled: false }
}

function normalizeBitlocker(value?: string): HostSnapshot['bitlocker'] {
  return value === 'On' || value === 'Off' ? value : 'Unknown'
}

const history = new Map<string, MetricSeries>()

function pushHistory(hostId: string, cpu: number, ram: number, disk: number): MetricSeries {
  const current = history.get(hostId) ?? { cpu: [], ram: [], disk: [] }
  const next: MetricSeries = {
    cpu: [...current.cpu, cpu].slice(-24),
    ram: [...current.ram, ram].slice(-24),
    disk: [...current.disk, disk].slice(-24),
  }
  history.set(hostId, next)
  return next
}

function buildScript(hostname: string): string {
  const safeHost = hostname.replace(/'/g, "''")
  return String.raw`
$ErrorActionPreference = 'Stop'
$raw = Invoke-Command -ComputerName '${safeHost}' -ScriptBlock {
  $ErrorActionPreference = 'Stop'
  $os = Get-CimInstance Win32_OperatingSystem
  $cs = Get-CimInstance Win32_ComputerSystem
  $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
  $bios = Get-CimInstance Win32_BIOS
  $net = Get-CimInstance Win32_NetworkAdapterConfiguration -Filter 'IPEnabled=True' | Select-Object -First 1
  $svcNames = @('WinRM','LanmanServer','Spooler','wuauserv','BITS','TermService','MSSQLSERVER','VMMS','W3SVC')
  $services = @(Get-Service | Where-Object { $svcNames -contains $_.Name } | ForEach-Object {
    [pscustomobject]@{ name = $_.Name; displayName = $_.DisplayName; status = [string]$_.Status; startup = [string]$_.StartType }
  })
  $disks = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {
    $total = [double]$_.Size
    $free = [double]$_.FreeSpace
    [pscustomobject]@{
      device = [string]$_.DeviceID
      label = [string]$_.VolumeName
      fs = [string]$_.FileSystem
      totalGB = [math]::Round($total / 1GB, 1)
      freeGB = [math]::Round($free / 1GB, 1)
      usedPct = if ($total -gt 0) { [math]::Round((($total - $free) / $total) * 100, 1) } else { 0 }
    }
  })
  $processes = @(Get-Process | Sort-Object -Property WorkingSet64 -Descending | Select-Object -First 5 | ForEach-Object {
    [pscustomobject]@{ name = $_.ProcessName; pid = $_.Id; memMB = [math]::Round($_.WorkingSet64 / 1MB, 0) }
  })
  $hotfixes = @(Get-HotFix -ErrorAction SilentlyContinue | Sort-Object -Property InstalledOn -Descending | Select-Object -First 6 | ForEach-Object {
    [pscustomobject]@{
      id = [string]$_.HotFixID
      description = [string]$_.Description
      installedOn = if ($_.InstalledOn) { $_.InstalledOn.ToString('yyyy-MM-dd') } else { '' }
    }
  })
  $pending = $false
  if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') { $pending = $true }
  if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { $pending = $true }
  $defenderStatus = 'disabled'
  $signatureAgeDays = 0
  $realtime = $false
  try {
    $mp = Get-MpComputerStatus -ErrorAction Stop
    $realtime = [bool]$mp.RealTimeProtectionEnabled
    if ($mp.AntivirusSignatureLastUpdated) {
      $signatureAgeDays = [math]::Round(((Get-Date) - $mp.AntivirusSignatureLastUpdated).TotalDays, 0)
    }
    if ($mp.AntivirusEnabled) {
      if ($signatureAgeDays -le 3) { $defenderStatus = 'ok' } else { $defenderStatus = 'atRisk' }
    }
  } catch {
    $defenderStatus = 'disabled'
  }
  $bitlocker = 'Unknown'
  try {
    $volume = Get-BitLockerVolume -MountPoint 'C:' -ErrorAction Stop
    if ($volume.ProtectionStatus -eq 'On') { $bitlocker = 'On' } else { $bitlocker = 'Off' }
  } catch {}
  [pscustomobject]@{
    hostname = [string]$env:COMPUTERNAME
    osCaption = [string]$os.Caption
    osVersion = [string]$os.Version
    osBuild = [string]$os.BuildNumber
    manufacturer = [string]$cs.Manufacturer
    model = [string]$cs.Model
    serial = [string]$bios.SerialNumber
    totalRamBytes = [double]$cs.TotalPhysicalMemory
    freeRamBytes = [double]$os.FreePhysicalMemory * 1KB
    cpuName = [string]$cpu.Name
    cpuCores = [int]$cpu.NumberOfCores
    cpuLoad = [int]$cpu.LoadPercentage
    bootTime = $os.LastBootUpTime.ToUniversalTime().ToString('o')
    uptimeSeconds = [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalSeconds)
    user = if ($cs.UserName) { [string]$cs.UserName } else { '' }
    domain = [string]$cs.Domain
    disks = $disks
    network = if ($net) {
      [pscustomobject]@{
        adapter = [string]$net.Description
        ip = [string](@($net.IPAddress) | Where-Object { $_ -match '^\d+\.' } | Select-Object -First 1)
        mask = [string](@($net.IPSubnet) | Where-Object { $_ -match '^\d+\.' } | Select-Object -First 1)
        mac = [string]$net.MACAddress
        gateway = [string](@($net.DefaultIPGateway) | Select-Object -First 1)
        dns = @($net.DNSServerSearchOrder)
        dhcp = [bool]$net.DHCPEnabled
      }
    } else { $null }
    services = $services
    processes = $processes
    hotfixes = $hotfixes
    pendingReboot = $pending
    defenderStatus = $defenderStatus
    signatureAgeDays = [int]$signatureAgeDays
    realtime = $realtime
    bitlocker = $bitlocker
  }
}
ConvertTo-Json -InputObject $raw -Depth 8 -Compress
`
}

function toSnapshot(inv: InventoryHost, raw: RawHost, adGroups: string[]): HostSnapshot {
  const totalRamGB = round(Number(raw.totalRamBytes ?? 0) / 1_073_741_824)
  const freeRamGB = round(Number(raw.freeRamBytes ?? 0) / 1_073_741_824)
  const usedRamGB = Math.max(0, round(totalRamGB - freeRamGB))
  const usedPct = totalRamGB > 0 ? round(clamp((usedRamGB / totalRamGB) * 100, 0, 100)) : 0

  const network: NetworkInfo = {
    adapter: raw.network?.adapter ?? '',
    ip: raw.network?.ip ?? '',
    prefix: maskToPrefix(raw.network?.mask),
    mac: raw.network?.mac ?? '',
    gateway: raw.network?.gateway ?? '',
    dns: Array.isArray(raw.network?.dns) ? raw.network.dns.filter(Boolean) : [],
    dhcp: Boolean(raw.network?.dhcp),
    speedMbps: 0,
  }

  const disks: DiskInfo[] = (raw.disks ?? []).map((disk) => ({
    device: disk.device ?? '?',
    label: disk.label ?? '',
    fs: disk.fs ?? 'NTFS',
    totalGB: Number(disk.totalGB ?? 0),
    freeGB: Number(disk.freeGB ?? 0),
    usedPct: Number(disk.usedPct ?? 0),
  }))

  const services = (raw.services ?? []).map(normalizeService)
  const processes: ProcessInfo[] = (raw.processes ?? []).map((process) => ({
    name: process.name ?? 'okänd',
    pid: Number(process.pid ?? 0),
    cpuPct: 0,
    memMB: Number(process.memMB ?? 0),
  }))
  const hotfixes: HotfixInfo[] = (raw.hotfixes ?? []).map((hotfix) => ({
    id: hotfix.id ?? '',
    description: hotfix.description ?? '',
    installedOn: hotfix.installedOn ?? '',
  }))

  const averageDisk = disks.length
    ? disks.reduce((sum, disk) => sum + disk.usedPct, 0) / disks.length
    : 0
  const series = pushHistory(
    inv.id,
    clamp(Number(raw.cpuLoad ?? 0), 0, 100),
    usedPct,
    round(averageDisk),
  )

  const snapshot: HostSnapshot = {
    hostId: inv.id,
    hostname: raw.hostname || inv.hostname,
    fqdn: inv.fqdn,
    role: inv.role,
    site: inv.site,
    department: inv.department,
    status: 'online',
    healthScore: 0,
    warnings: [],
    lastSeen: new Date().toISOString(),
    os: raw.osCaption ?? 'Okänt operativsystem',
    osVersion: raw.osVersion ?? '',
    build: raw.osBuild ?? '',
    manufacturer: raw.manufacturer ?? '',
    model: raw.model ?? '',
    serial: raw.serial ?? '',
    ip: network.ip,
    mac: network.mac,
    domainJoined: Boolean(raw.domain) && raw.domain !== 'WORKGROUP',
    uptimeSeconds: Number(raw.uptimeSeconds ?? 0),
    bootTime: raw.bootTime ?? new Date().toISOString(),
    cpu: {
      model: raw.cpuName ?? 'Okänd processor',
      cores: Number(raw.cpuCores ?? 0),
      loadPct: clamp(Number(raw.cpuLoad ?? 0), 0, 100),
    },
    ram: { totalGB: totalRamGB, usedGB: usedRamGB, usedPct },
    disks,
    network,
    services,
    processes,
    hotfixes,
    loggedOnUser: raw.user && raw.user.length > 0 ? raw.user : null,
    pendingReboot: Boolean(raw.pendingReboot),
    defender: normalizeDefender(raw),
    bitlocker: normalizeBitlocker(raw.bitlocker),
    adGroups,
    tags: inv.tags,
    notes: inv.notes,
    metricSeries: series.cpu.length > 1 ? series : { cpu: [series.cpu[0] ?? 0], ram: [usedPct], disk: [round(averageDisk)] },
  }

  return applyHealth(snapshot, store.data.settings)
}

export function offlineSnapshot(inv: InventoryHost, lastSeen?: string): HostSnapshot {
  const now = new Date().toISOString()
  return applyHealth(
    {
      hostId: inv.id,
      hostname: inv.hostname,
      fqdn: inv.fqdn,
      role: inv.role,
      site: inv.site,
      department: inv.department,
      status: 'offline',
      healthScore: 0,
      warnings: [],
      lastSeen: lastSeen ?? now,
      os: 'Okänt operativsystem',
      osVersion: '',
      build: '',
      manufacturer: '',
      model: '',
      serial: '',
      ip: '',
      mac: '',
      domainJoined: false,
      uptimeSeconds: 0,
      bootTime: now,
      cpu: { model: 'Okänd processor', cores: 0, loadPct: 0 },
      ram: { totalGB: 0, usedGB: 0, usedPct: 0 },
      disks: [],
      network: { adapter: '', ip: '', prefix: 0, mac: '', gateway: '', dns: [], dhcp: false, speedMbps: 0 },
      services: [],
      processes: [],
      hotfixes: [],
      loggedOnUser: null,
      pendingReboot: false,
      defender: { status: 'disabled', signatureAgeDays: 0, realtimeEnabled: false },
      bitlocker: 'Unknown',
      adGroups: [],
      tags: inv.tags,
      notes: inv.notes,
      metricSeries: { cpu: [0], ram: [0], disk: [0] },
    },
    store.data.settings,
  )
}

async function fetchComputerGroups(hostname: string): Promise<string[]> {
  try {
    const groups = await runPowerShellJson<string[] | string>(
      String.raw`
Import-Module ActiveDirectory -ErrorAction Stop
$name = '${hostname.replace(/'/g, "''")}'
$computer = Get-ADComputer -Identity $name -Properties MemberOf -ErrorAction Stop
$groups = @($computer.MemberOf | ForEach-Object { ($_ -split ',')[0] -replace '^CN=', '' })
ConvertTo-Json -InputObject $groups -Compress
`,
      20_000,
    )
    if (Array.isArray(groups)) return groups.filter(Boolean)
    return groups ? [String(groups)] : []
  } catch {
    return []
  }
}

const cache = new Map<string, { at: number; snapshot: HostSnapshot }>()

export function invalidateHostCache(hostId?: string): void {
  if (hostId) cache.delete(hostId)
  else cache.clear()
}

export async function collectLive(inv: InventoryHost, force = false): Promise<HostSnapshot> {
  const ttl = Math.max(5, store.data.settings.refreshSeconds) * 1000
  const cached = cache.get(inv.id)
  if (!force && cached && Date.now() - cached.at < ttl) {
    return cached.snapshot
  }

  const raw = await runPowerShellJson<RawHost>(buildScript(inv.hostname), 45_000)
  const adGroups = await fetchComputerGroups(inv.hostname)
  const snapshot = toSnapshot(inv, raw, adGroups)
  cache.set(inv.id, { at: Date.now(), snapshot })
  return snapshot
}

export async function collectAllLive(invs: InventoryHost[]): Promise<HostSnapshot[]> {
  const results = await Promise.allSettled(invs.map((inv) => collectLive(inv)))
  return results.map((result, index) => {
    if (result.status === 'fulfilled') return result.value
    const inv = invs[index]!
    const reason = result.reason instanceof Error ? result.reason.message : String(result.reason)
    console.warn(`[live] ${inv.hostname}: ${reason}`)
    return offlineSnapshot(inv)
  })
}

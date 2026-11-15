import { randomUUID } from 'node:crypto'
import { HOST_CATALOG } from '../data/catalog.js'
import type { AuditEntry, InventoryHost, SavedScript, Settings } from '../types.js'
import { DEFAULT_SETTINGS } from './defaults.js'

export interface Database {
  version: number
  hosts: InventoryHost[]
  scripts: SavedScript[]
  audit: AuditEntry[]
  settings: Settings
}

function ago(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

function buildHosts(domain: string): InventoryHost[] {
  return HOST_CATALOG.map((spec) => ({
    id: spec.hostname.toLowerCase(),
    hostname: spec.hostname,
    fqdn: `${spec.hostname.toLowerCase()}.${domain}`,
    role: spec.role,
    site: spec.site,
    department: spec.department,
    tags: spec.tags,
    notes: '',
    source: 'demo',
    createdAt: ago(60 * 24 * 120),
  }))
}

function buildScripts(): SavedScript[] {
  return [
    {
      id: 'builtin-diskspace',
      name: 'Diskutrymme (rapport)',
      description: 'Listar alla fasta volymer med storlek, ledigt utrymme och fyllnadsgrad.',
      category: 'Rapport',
      destructive: false,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 90),
      code: String.raw`Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" |
    Select-Object DeviceID, VolumeName,
        @{ n='SizeGB'; e={ [math]::Round($_.Size/1GB,1) } },
        @{ n='FreeGB'; e={ [math]::Round($_.FreeSpace/1GB,1) } },
        @{ n='FreePct'; e={ [math]::Round(($_.FreeSpace/$_.Size)*100,1) } } |
    Format-Table -AutoSize
`,
    },
    {
      id: 'builtin-stopped-services',
      name: 'Stoppade automatiska tjänster',
      description: 'Hittar tjänster som är satta till automatiskt start men inte körs.',
      category: 'Felsökning',
      destructive: false,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 90),
      code: String.raw`Get-Service |
    Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -ne 'Running' } |
    Select-Object Name, DisplayName, Status |
    Format-Table -AutoSize
`,
    },
    {
      id: 'builtin-top-processes',
      name: 'Topp 10 processer',
      description: 'Visar de processer som använder mest CPU och minne just nu.',
      category: 'Rapport',
      destructive: false,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 60),
      code: String.raw`Get-Process |
    Sort-Object CPU -Descending |
    Select-Object -First 10 Name, Id, CPU,
        @{ n='RAM (MB)'; e={ [math]::Round($_.WorkingSet64/1MB,0) } } |
    Format-Table -AutoSize
`,
    },
    {
      id: 'builtin-updates',
      name: 'Senaste uppdateringar',
      description: 'Listar de senast installerade Windows-uppdateringarna.',
      category: 'Rapport',
      destructive: false,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 60),
      code: String.raw`Get-HotFix |
    Sort-Object InstalledOn -Descending |
    Select-Object -First 8 HotFixID, Description, InstalledOn |
    Format-Table -AutoSize
`,
    },
    {
      id: 'builtin-eventlog',
      name: 'Fel i händelseloggen (24 h)',
      description: 'Hämtar de senaste felen och varningarna från Systemloggen.',
      category: 'Felsökning',
      destructive: false,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 45),
      code: String.raw`Get-WinEvent -FilterHashtable @{ LogName='System'; Level=1,2; StartTime=(Get-Date).AddDays(-1) } -MaxEvents 20 |
    Select-Object TimeCreated, Id, ProviderName, LevelDisplayName |
    Format-Table -AutoSize
`,
    },
    {
      id: 'builtin-restart-spooler',
      name: 'Starta om utskriftstjänsten',
      description: 'Startar om Spooler – vanlig åtgärd vid utskriftsproblem.',
      category: 'Underhåll',
      destructive: false,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 45),
      code: String.raw`Get-Service -Name Spooler | Restart-Service -Force
Get-Service -Name Spooler | Select-Object Name, Status
`,
    },
    {
      id: 'builtin-clean-temp',
      name: 'Rensa temp-filer',
      description: 'Tar bort innehållet i användarens temp-mapp och C:\\Windows\\Temp.',
      category: 'Underhåll',
      destructive: true,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 30),
      code: String.raw`$paths = @($env:TEMP, 'C:\Windows\Temp')
$freed = 0
foreach ($p in $paths) {
    if (-not (Test-Path $p)) { continue }
    Write-Host "Rensar $p ..."
    $items = Get-ChildItem -Path $p -Recurse -Force -ErrorAction SilentlyContinue
    $freed += ($items | Measure-Object -Property Length -Sum).Sum
    $items | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host ("Frigjort: {0:N1} MB" -f ($freed / 1MB))
`,
    },
    {
      id: 'builtin-reboot',
      name: 'Starta om datorn',
      description: 'Tvingar en omstart av måldatorn. Använd med försiktighet.',
      category: 'Underhåll',
      destructive: true,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 30),
      code: String.raw`Write-Host "Datorn startas om..."
Restart-Computer -Force
`,
    },
    {
      id: 'builtin-groups',
      name: 'AD-grupper för datorn',
      description: 'Visar vilka Active Directory-grupper datorobjektet är medlem i.',
      category: 'AD',
      destructive: false,
      builtIn: true,
      createdBy: 'system',
      createdAt: ago(60 * 24 * 20),
      code: String.raw`$computer = Get-ADComputer -Identity $env:COMPUTERNAME -Properties MemberOf
$computer.MemberOf | ForEach-Object { ($_ -split ',')[0] -replace '^CN=', '' }
`,
    },
  ]
}

function buildAudit(): AuditEntry[] {
  const rows: Array<Omit<AuditEntry, 'id'>> = [
    {
      ts: ago(1400),
      actor: 'erik.sundberg',
      action: 'script.run',
      target: 'SRV-FS01',
      detail: 'Diskutrymme (rapport)',
      result: 'success',
      hostId: 'srv-fs01',
      durationMs: 1840,
    },
    {
      ts: ago(1320),
      actor: 'erik.sundberg',
      action: 'script.run',
      target: 'WS-1002',
      detail: 'Stoppade automatiska tjänster',
      result: 'success',
      hostId: 'ws-1002',
      durationMs: 2260,
    },
    {
      ts: ago(1180),
      actor: 'anna.lindqvist',
      action: 'ad.member.add',
      target: 'VPN-Users',
      detail: 'Lade till moa.strand',
      result: 'success',
    },
    {
      ts: ago(990),
      actor: 'anna.lindqvist',
      action: 'script.run',
      target: 'WS-1005',
      detail: 'Rensa temp-filer',
      result: 'failed',
      hostId: 'ws-1005',
      durationMs: 41300,
    },
    {
      ts: ago(860),
      actor: 'erik.sundberg',
      action: 'host.add',
      target: 'WS-1002',
      detail: 'La till dator manuellt',
      result: 'success',
      hostId: 'ws-1002',
    },
    {
      ts: ago(720),
      actor: 'sofia.nystrom',
      action: 'script.run',
      target: 'LT-2002',
      detail: 'Starta om utskriftstjänsten',
      result: 'success',
      hostId: 'lt-2002',
      durationMs: 1510,
    },
    {
      ts: ago(600),
      actor: 'erik.sundberg',
      action: 'settings.update',
      target: 'Inställningar',
      detail: 'Diskvarning ändrad till 80 %',
      result: 'success',
    },
    {
      ts: ago(430),
      actor: 'anna.lindqvist',
      action: 'script.run',
      target: 'SRV-DC01',
      detail: 'Senaste uppdateringar',
      result: 'success',
      hostId: 'srv-dc01',
      durationMs: 980,
    },
    {
      ts: ago(300),
      actor: 'erik.sundberg',
      action: 'ad.member.remove',
      target: 'Domain Admins',
      detail: 'Tog bort axel.lindberg',
      result: 'success',
    },
    {
      ts: ago(180),
      actor: 'sofia.nystrom',
      action: 'script.run',
      target: 'WS-1003',
      detail: 'Topp 10 processer',
      result: 'success',
      hostId: 'ws-1003',
      durationMs: 1210,
    },
    {
      ts: ago(90),
      actor: 'erik.sundberg',
      action: 'script.run',
      target: 'SRV-BKP01',
      detail: 'Diskutrymme (rapport)',
      result: 'failed',
      hostId: 'srv-bkp01',
      durationMs: 30000,
    },
    {
      ts: ago(35),
      actor: 'anna.lindqvist',
      action: 'script.run',
      target: 'SRV-HV01',
      detail: 'Fel i händelseloggen (24 h)',
      result: 'success',
      hostId: 'srv-hv01',
      durationMs: 2650,
    },
  ]
  return rows.map((row) => ({ id: randomUUID(), ...row }))
}

export function seedDatabase(): Database {
  return {
    version: 1,
    hosts: buildHosts(DEFAULT_SETTINGS.domain),
    scripts: buildScripts(),
    audit: buildAudit(),
    settings: { ...DEFAULT_SETTINGS },
  }
}

import type { HostSnapshot } from '../types.js'

export interface DemoLine {
  stream: 'stdout' | 'stderr' | 'system'
  text: string
  delay?: number
}

function table(headers: string[], rows: string[][]): string[] {
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...rows.map((row) => (row[index] ?? '').length)),
  )
  const render = (cells: string[]) =>
    cells
      .map((cell, index) => cell.padEnd(widths[index]!))
      .join('  ')
      .trimEnd()
  return [
    render(headers),
    widths.map((width) => '-'.repeat(width)).join('  '),
    ...rows.map(render),
  ]
}

function num(value: number, decimals = 1): string {
  return value.toFixed(decimals)
}

function diskLines(snapshot: HostSnapshot): DemoLine[] {
  if (!snapshot.disks.length) return [{ stream: 'stdout', text: 'Inga fasta volymer hittades.' }]
  const rows = snapshot.disks.map((disk) => [
    disk.device,
    disk.label || '–',
    num(disk.totalGB),
    num(disk.freeGB),
    num(100 - disk.usedPct),
  ])
  const lines: DemoLine[] = table(['DeviceID', 'Label', 'Size(GB)', 'Free(GB)', 'Free(%)'], rows).map((text) => ({
    stream: 'stdout',
    text,
  }))

  const total = snapshot.disks.reduce((sum, disk) => sum + disk.totalGB, 0)
  const free = snapshot.disks.reduce((sum, disk) => sum + disk.freeGB, 0)
  lines.push({ stream: 'stdout', text: '' })
  lines.push({
    stream: 'stdout',
    text: `Totalt: ${num(free)} GB ledigt av ${num(total)} GB (${num((free / total) * 100)} %)`,
  })
  for (const disk of snapshot.disks) {
    if (disk.usedPct >= 90) {
      lines.push({
        stream: 'stdout',
        text: `Varning: ${disk.device} har endast ${num(disk.freeGB)} GB kvar (${num(100 - disk.usedPct)} %)`,
      })
    }
  }
  return lines
}

function serviceLines(snapshot: HostSnapshot): DemoLine[] {
  const stopped = snapshot.services.filter((service) => service.status !== 'Running')
  const rows = (stopped.length ? stopped : snapshot.services).map((service) => [
    service.status,
    service.name,
    service.displayName,
  ])
  const lines = table(['Status', 'Name', 'DisplayName'], rows).map((text) => ({ stream: 'stdout' as const, text }))
  if (stopped.length) {
    lines.push({ stream: 'stdout', text: '' })
    lines.push({ stream: 'stdout', text: `${stopped.length} automatisk tjänst är stoppad.` })
  } else {
    lines.push({ stream: 'stdout', text: '' })
    lines.push({ stream: 'stdout', text: 'Alla kontrollerade tjänster körs.' })
  }
  return lines
}

function processLines(snapshot: HostSnapshot): DemoLine[] {
  const rows = snapshot.processes.map((process) => [
    process.name,
    String(process.pid),
    num(process.cpuPct),
    num(process.memMB, 0),
  ])
  return table(['Name', 'Id', 'CPU(s)', 'RAM(MB)'], rows).map((text) => ({ stream: 'stdout', text }))
}

function hotfixLines(snapshot: HostSnapshot): DemoLine[] {
  const rows = snapshot.hotfixes.map((hotfix) => [hotfix.id, hotfix.description, hotfix.installedOn])
  return table(['HotFixID', 'Description', 'InstalledOn'], rows).map((text) => ({ stream: 'stdout', text }))
}

function eventLines(snapshot: HostSnapshot): DemoLine[] {
  const events = [
    { id: 41, provider: 'Microsoft-Windows-Kernel-Power', level: 'Kritisk', text: 'Systemet startades om utan att stängas av korrekt.' },
    { id: 1001, provider: 'Windows Error Reporting', level: 'Fel', text: 'Felaktigt program msedge.exe, version 141.0.3537.71.' },
    { id: 7000, provider: 'Service Control Manager', level: 'Fel', text: 'Tjänsten Spooler kunde inte startas.' },
    { id: 7031, provider: 'Service Control Manager', level: 'Fel', text: 'Tjänsten Print Spooler avslutades oväntat.' },
    { id: 6008, provider: 'EventLog', level: 'Fel', text: 'Den föregående avstängningen var oväntad.' },
    { id: 10016, provider: 'DistributedCOM', level: 'Varning', text: 'Behörighetsinställningarna gav inte åtkomst.' },
    { id: 36871, provider: 'Schannel', level: 'Fel', text: 'Ett allvarligt fel uppstod när en TLS-anslutning skapades.' },
    { id: 153, provider: 'Disk', level: 'Varning', text: 'Återförsök utfördes på en disk.' },
  ]
  const rows = events.map((event, index) => {
    const time = new Date(Date.now() - (index * 37 + 12) * 60_000)
      .toISOString()
      .replace('T', ' ')
      .slice(0, 19)
    return [time, String(event.id), event.provider, event.level]
  })
  const lines = table(['TimeCreated', 'Id', 'ProviderName', 'LevelDisplayName'], rows).map((text) => ({
    stream: 'stdout' as const,
    text,
  }))
  lines.push({ stream: 'stdout', text: '' })
  lines.push({ stream: 'stdout', text: `${events.length} händelser matchade filtret (Level 1-2, senaste 24 h).` })
  return lines
}

function cleanupLines(): DemoLine[] {
  const mb = 1284 + Math.floor(Math.random() * 2600)
  return [
    { stream: 'stdout', text: 'Rensar C:\\Users\\<användare>\\AppData\\Local\\Temp ...' },
    { stream: 'stdout', text: 'Rensar C:\\Windows\\Temp ...' },
    { stream: 'stdout', text: `Borttaget: ${mb} filer` },
    { stream: 'stdout', text: `Frigjort: ${num(mb / 8)} MB` },
  ]
}

function restartServiceLines(): DemoLine[] {
  return [
    { stream: 'stdout', text: '' },
    ...table(
      ['Status', 'Name', 'DisplayName'],
      [['Running', 'Spooler', 'Print Spooler']],
    ).map((text) => ({ stream: 'stdout' as const, text })),
    { stream: 'stdout', text: '' },
    { stream: 'stdout', text: 'Tjänsten startades om utan fel.' },
  ]
}

function rebootLines(): DemoLine[] {
  return [
    { stream: 'stdout', text: 'Datorn startas om...' },
    { stream: 'stdout', text: 'Anslutningen stängs. Datorn förväntas vara tillbaka inom 1–3 minuter.' },
  ]
}

export function buildDemoOutput(snapshot: HostSnapshot, code: string, scriptName: string): DemoLine[] {
  const text = `${scriptName}\n${code}`.toLowerCase()
  const header: DemoLine[] = [
    { stream: 'system', text: `Ansluter till ${snapshot.hostname} (${snapshot.ip || 'okänd IP'}) via WinRM ...`, delay: 220 },
    { stream: 'system', text: 'Autentisering: Kerberos via tjänstekonto', delay: 160 },
    { stream: 'system', text: scriptName ? `Kör "${scriptName}"` : 'Kör skript', delay: 120 },
    { stream: 'stdout', text: '' },
  ]

  let body: DemoLine[]
  if (/restart-computer|stop-computer/.test(text)) body = rebootLines()
  else if (/restart-service|set-service/.test(text)) body = restartServiceLines()
  else if (/remove-item|clear-recyclebin|clear-content|clear-disk|format-volume/.test(text)) body = cleanupLines()
  else if (/get-ciminstance\s+win32_logicaldisk|get-psdrive|get-volume/.test(text)) body = diskLines(snapshot)
  else if (/get-service/.test(text)) body = serviceLines(snapshot)
  else if (/get-process/.test(text)) body = processLines(snapshot)
  else if (/get-hotfix|get-windowsupdate/.test(text)) body = hotfixLines(snapshot)
  else if (/get-winevent|eventlog/.test(text)) body = eventLines(snapshot)
  else if (/get-adcomputer|get-aduser|get-adgroup|memberof/.test(text)) {
    const groups = snapshot.adGroups.length ? snapshot.adGroups : ['Domain Computers']
    body = groups.map((group) => ({ stream: 'stdout' as const, text: group }))
  } else {
    body = [
      { stream: 'stdout', text: `PS> ${code.split('\n')[0]?.trim().slice(0, 110) ?? ''}` },
      { stream: 'stdout', text: '' },
      { stream: 'stdout', text: 'Kommandot utfördes på måldatorn.' },
      { stream: 'stdout', text: `Host: ${snapshot.hostname} · ${snapshot.os}` },
      { stream: 'stdout', text: `Användare: ${snapshot.loggedOnUser ?? 'ingen inloggad'}` },
    ]
  }

  return [
    ...header,
    ...body.map((line) => ({ ...line, delay: line.delay ?? 18 + Math.random() * 34 })),
    { stream: 'stdout', text: '' },
  ]
}

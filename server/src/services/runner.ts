import { audit, updateAudit } from '../lib/audit.js'
import { jobs } from '../lib/jobs.js'
import { streamPowerShell } from '../lib/powershell.js'
import { store } from '../lib/store.js'
import { isDemoMode } from '../providers/index.js'
import type { HostSnapshot, InventoryHost, Job } from '../types.js'
import { buildDemoOutput } from './demo-output.js'

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function buildRemoteScript(hostname: string, code: string): string {
  const payload = Buffer.from(code, 'utf8').toString('base64')
  return String.raw`
$ErrorActionPreference = 'Stop'
$hostName = '${hostname.replace(/'/g, "''")}'
$payload = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${payload}'))
Invoke-Command -ComputerName $hostName -ScriptBlock {
  param($remoteCode)
  Invoke-Expression $remoteCode
} -ArgumentList $payload
`
}

async function runDemo(job: Job, snapshot: HostSnapshot, code: string, scriptName: string): Promise<void> {
  if (snapshot.status === 'offline') {
    jobs.append(job, 'system', `Ansluter till ${snapshot.hostname} via WinRM ...`)
    await sleep(600)
    jobs.append(
      job,
      'stderr',
      `[${snapshot.hostname}] WinRM kan inte nå datorn. Kontrollera att den är påslagen och att WinRM är aktiverat (Enable-PSRemoting -Force).`,
    )
    jobs.append(job, 'stderr', 'Felkod: 0x80338012 – WinRM cannot complete the operation.')
    jobs.finish(job, 'failed', -1)
    return
  }

  const lines = buildDemoOutput(snapshot, code, scriptName)
  for (const line of lines) {
    if (job.status !== 'running') return
    await sleep(line.delay ?? 30)
    jobs.append(job, line.stream, line.text)
  }

  if (job.status !== 'running') return
  const duration = (Date.now() - new Date(job.startedAt).getTime()) / 1000
  jobs.append(job, 'stdout', `Körning klar – exit 0 (${duration.toFixed(1)} s)`)
  jobs.finish(job, 'success', 0)
}

async function runLive(job: Job, inv: InventoryHost, code: string): Promise<void> {
  const settings = store.data.settings
  jobs.append(job, 'system', `Ansluter till ${inv.hostname} via WinRM ...`)

  const handle = streamPowerShell(
    buildRemoteScript(inv.hostname, code),
    (stream, line) => jobs.append(job, stream, line),
    { timeoutMs: Math.max(5, settings.scriptTimeoutSeconds) * 1000 },
  )
  jobs.setStopper(job.id, handle.kill)

  const { exitCode } = await handle.done
  if (job.status !== 'running') return
  const duration = (Date.now() - new Date(job.startedAt).getTime()) / 1000
  jobs.append(job, 'stdout', `Körning klar – exit ${exitCode} (${duration.toFixed(1)} s)`)
  jobs.finish(job, exitCode === 0 ? 'success' : 'failed', exitCode)
}

export async function startScriptJob(input: {
  inv: InventoryHost
  snapshot: HostSnapshot
  scriptName: string
  code: string
}): Promise<Job> {
  const job = jobs.create({
    hostId: input.inv.id,
    hostname: input.inv.hostname,
    scriptName: input.scriptName,
    code: input.code,
  })

  const entry = audit({
    action: 'script.run',
    target: input.inv.hostname,
    detail: input.scriptName || 'Ad hoc-skript',
    result: 'running',
    hostId: input.inv.id,
  })

  const started = Date.now()

  void (async () => {
    try {
      if (isDemoMode()) {
        await runDemo(job, input.snapshot, input.code, input.scriptName)
      } else {
        await runLive(job, input.inv, input.code)
      }
      updateAudit(entry.id, {
        result: job.status === 'success' ? 'success' : job.status === 'cancelled' ? 'info' : 'failed',
        durationMs: Date.now() - started,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      jobs.append(job, 'stderr', message)
      jobs.finish(job, 'failed', -1)
      updateAudit(entry.id, { result: 'failed', durationMs: Date.now() - started })
    }
  })()

  return job
}

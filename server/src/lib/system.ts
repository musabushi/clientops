import { runPowerShellJson } from '../lib/powershell.js'

export interface SystemFacts {
  adModule: boolean
  domainJoined: boolean
  domain: string
  powershell: string
}

let cache: Promise<SystemFacts> | null = null

async function detect(): Promise<SystemFacts> {
  try {
    const facts = await runPowerShellJson<{
      adModule: boolean
      domainJoined: boolean
      domain: string
      powershell: string
    }>(
      String.raw`
$mod = $false
try { $mod = [bool](Get-Module -ListAvailable ActiveDirectory | Select-Object -First 1) } catch {}
$cs = Get-CimInstance Win32_ComputerSystem
[pscustomobject]@{
  adModule = $mod
  domainJoined = [bool]$cs.PartOfDomain
  domain = [string]$cs.Domain
  powershell = $PSVersionTable.PSVersion.ToString()
} | ConvertTo-Json -Compress
`,
      20_000,
    )
    return {
      adModule: Boolean(facts.adModule),
      domainJoined: Boolean(facts.domainJoined),
      domain: facts.domain ?? '',
      powershell: facts.powershell ?? '',
    }
  } catch {
    return { adModule: false, domainJoined: false, domain: '', powershell: 'okänd' }
  }
}

export function getSystemFacts(): Promise<SystemFacts> {
  if (!cache) cache = detect()
  return cache
}

export function resetSystemFacts(): void {
  cache = null
}

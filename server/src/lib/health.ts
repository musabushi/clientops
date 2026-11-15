import type { HealthWarning, HostSnapshot, Settings } from '../types.js'

const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 } as const

const decimal = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 1 })

function sv(value: number): string {
  return decimal.format(value)
}

function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/**
 * Derives warnings, status and a health score from the raw snapshot values.
 * Used by both the demo and the live provider so the rules are identical.
 */
export function applyHealth(snapshot: HostSnapshot, settings: Settings): HostSnapshot {
  const warnings: HealthWarning[] = []
  let penalty = 0

  if (snapshot.status === 'offline') {
    warnings.push({
      code: 'offline',
      message: 'Datorn svarar inte (offline)',
      severity: 'critical',
    })
    snapshot.warnings = warnings
    snapshot.healthScore = 0
    snapshot.status = 'offline'
    return snapshot
  }

  for (const disk of snapshot.disks) {
    if (disk.usedPct >= settings.diskCriticalPct) {
      warnings.push({
        code: `disk-critical-${disk.device}`,
        message: `${disk.device} nästan full – ${sv(round(disk.usedPct))} % använt, ${sv(round(disk.freeGB))} GB kvar`,
        severity: 'critical',
      })
      penalty += 26
    } else if (disk.usedPct >= settings.diskWarningPct) {
      warnings.push({
        code: `disk-warning-${disk.device}`,
        message: `${disk.device} börjar bli full – ${sv(round(disk.usedPct))} % använt`,
        severity: 'warning',
      })
      penalty += 11
    }
  }

  if (snapshot.ram.usedPct >= settings.ramWarningPct) {
    warnings.push({
      code: 'ram-high',
      message: `Hög minnesanvändning – ${sv(round(snapshot.ram.usedPct))} % av ${sv(snapshot.ram.totalGB)} GB`,
      severity: 'warning',
    })
    penalty += 8
  }

  if (snapshot.pendingReboot) {
    warnings.push({
      code: 'pending-reboot',
      message: 'Omstart krävs för att slutföra installation',
      severity: 'info',
    })
    penalty += 4
  }

  if (snapshot.defender.status === 'atRisk') {
    warnings.push({
      code: 'defender-stale',
      message: `Defender-signaturer är ${snapshot.defender.signatureAgeDays} dagar gamla`,
      severity: 'warning',
    })
    penalty += 8
  } else if (snapshot.defender.status === 'disabled') {
    warnings.push({
      code: 'defender-disabled',
      message: 'Microsoft Defender är avstängt',
      severity: 'warning',
    })
    penalty += 6
  }

  const stopped = snapshot.services.filter(
    (service) => service.status === 'Stopped' && service.startup === 'Automatic',
  )
  for (const service of stopped.slice(0, 3)) {
    warnings.push({
      code: `service-${service.name}`,
      message: `Tjänsten ${service.displayName} är stoppad`,
      severity: 'warning',
    })
    penalty += 7
  }

  const lastPatch = snapshot.hotfixes
    .map((hotfix) => hotfix.installedOn)
    .filter(Boolean)
    .sort()
    .at(-1)
  if (lastPatch) {
    const ageDays = Math.floor((Date.now() - new Date(lastPatch).getTime()) / 86_400_000)
    if (ageDays > 45) {
      warnings.push({
        code: 'patch-stale',
        message: `Senaste uppdateringen installerades för ${ageDays} dagar sedan`,
        severity: 'warning',
      })
      penalty += 6
    }
  }

  warnings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
  snapshot.warnings = warnings
  snapshot.healthScore = Math.max(5, Math.min(100, 100 - penalty))
  snapshot.status = warnings.some((warning) => warning.severity !== 'info') ? 'warning' : 'online'
  return snapshot
}

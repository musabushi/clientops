import { store } from '../lib/store.js'
import type { HostSnapshot, HostSummary, InventoryHost } from '../types.js'
import { demoSnapshot } from './hosts-demo.js'
import { collectAllLive, collectLive } from './hosts-live.js'

export function isDemoMode(): boolean {
  return store.data.settings.mode === 'demo'
}

export async function collectAll(invs: InventoryHost[]): Promise<HostSnapshot[]> {
  if (isDemoMode()) return invs.map(demoSnapshot)
  return collectAllLive(invs)
}

export async function collectOne(inv: InventoryHost, force = false): Promise<HostSnapshot> {
  if (isDemoMode()) return demoSnapshot(inv)
  return collectLive(inv, force)
}

export function toSummary(snapshot: HostSnapshot): HostSummary {
  const { processes: _processes, hotfixes: _hotfixes, services: _services, ...rest } = snapshot
  return {
    ...rest,
    openAlerts: snapshot.warnings.filter((warning) => warning.severity !== 'info').length,
  }
}

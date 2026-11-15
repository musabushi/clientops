import type { Settings } from '../types.js'

export const DEFAULT_SETTINGS: Settings = {
  company: 'Nordvind AB',
  domain: 'nordvind.local',
  mode: 'demo',
  refreshSeconds: 20,
  diskWarningPct: 80,
  diskCriticalPct: 90,
  ramWarningPct: 85,
  scriptTimeoutSeconds: 120,
  requireConfirm: true,
  readOnly: false,
}

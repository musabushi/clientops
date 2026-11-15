const numberFormat = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 1 })
const integerFormat = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 0 })

export function num(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '–'
  return new Intl.NumberFormat('sv-SE', { maximumFractionDigits: decimals }).format(value)
}

export function int(value: number): string {
  return integerFormat.format(value)
}

export function percent(value: number, decimals = 0): string {
  return `${num(value, decimals)} %`
}

export function gigabytes(value: number): string {
  return `${numberFormat.format(value)} GB`
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return 'aldrig'
  const timestamp = new Date(iso).getTime()
  if (!Number.isFinite(timestamp)) return '–'
  const diff = Date.now() - timestamp
  if (diff < 0) return 'nyss'
  const seconds = Math.round(diff / 1000)
  if (seconds < 45) return 'nyss'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min sedan`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h sedan`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days} ${days === 1 ? 'dag' : 'dagar'} sedan`
  const months = Math.round(days / 30)
  if (months < 12) return `${months} mån sedan`
  return `${Math.round(months / 12)} år sedan`
}

export function formatDate(iso: string | null | undefined, withTime = true): string {
  if (!iso) return '–'
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return '–'
  const datePart = date.toLocaleDateString('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' })
  if (!withTime) return datePart
  const timePart = date.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })
  return `${datePart} ${timePart}`
}

export function formatTime(iso: string): string {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return '–'
  return date.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function formatUptime(seconds: number): string {
  if (!seconds || seconds <= 0) return '–'
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3_600)
  const minutes = Math.floor((seconds % 3_600) / 60)
  if (days > 0) return `${days} d ${hours} h`
  if (hours > 0) return `${hours} h ${minutes} min`
  return `${minutes} min`
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'server':
      return 'Server'
    case 'laptop':
      return 'Bärbar'
    default:
      return 'Arbetsstation'
  }
}

export function actionLabel(action: string): string {
  switch (action) {
    case 'script.run':
      return 'Skriptkörning'
    case 'host.add':
      return 'Dator tillagd'
    case 'host.remove':
      return 'Dator borttagen'
    case 'host.discover':
      return 'AD-upptäckt'
    case 'ad.member.add':
      return 'Gruppmedlem tillagd'
    case 'ad.member.remove':
      return 'Gruppmedlem borttagen'
    case 'settings.update':
      return 'Inställning ändrad'
    case 'script.save':
      return 'Skript sparat'
    case 'script.delete':
      return 'Skript borttaget'
    default:
      return action
  }
}

export function resultLabel(result: string): string {
  switch (result) {
    case 'success':
      return 'Lyckades'
    case 'failed':
      return 'Misslyckades'
    case 'running':
      return 'Kör'
    case 'denied':
      return 'Nekad'
    default:
      return 'Info'
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'online':
      return 'Online'
    case 'warning':
      return 'Varning'
    case 'offline':
      return 'Offline'
    default:
      return status
  }
}

export function severityLabel(severity: string): string {
  switch (severity) {
    case 'critical':
      return 'Kritisk'
    case 'warning':
      return 'Varning'
    default:
      return 'Info'
  }
}

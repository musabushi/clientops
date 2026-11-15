import { useId } from 'react'
import { classNames } from '../lib/format'

export function Sparkline({
  values,
  color = 'var(--accent)',
  height = 40,
  fill = true,
  className,
}: {
  values: number[]
  color?: string
  height?: number
  fill?: boolean
  className?: string
}) {
  const gradientId = useId().replace(/:/g, '')
  const data = values.length ? values : [0]
  const points = data.map((value, index) => {
    const x = data.length === 1 ? 50 : (index / (data.length - 1)) * 100
    const y = 30 - (Math.max(0, Math.min(100, value)) / 100) * 28
    return { x, y }
  })
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)},${point.y.toFixed(2)}`)
    .join(' ')
  const first = points[0]!
  const last = points[points.length - 1]!
  const area = `${line} L${last.x.toFixed(2)},32 L${first.x.toFixed(2)},32 Z`

  return (
    <svg
      className={classNames('sparkline', className)}
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      style={{ height }}
      aria-hidden="true"
    >
      {fill && (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.35" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gradientId})`} />
        </>
      )}
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export interface TrendSeries {
  label: string
  values: number[]
  color: string
}

export function TrendChart({
  series,
  height = 240,
  max = 100,
}: {
  series: TrendSeries[]
  height?: number
  max?: number
}) {
  const width = 760
  const padLeft = 38
  const padRight = 14
  const padTop = 14
  const padBottom = 24

  const innerWidth = width - padLeft - padRight
  const innerHeight = height - padTop - padBottom
  const toY = (value: number) => padTop + innerHeight - (Math.max(0, Math.min(max, value)) / max) * innerHeight

  const gridValues = [0, 25, 50, 75, 100]

  return (
    <svg className="trend" viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height }} role="img" aria-label="Trend">
      {gridValues.map((value) => (
        <g key={value}>
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={toY(value)}
            y2={toY(value)}
            className="trend-grid"
          />
          <text x={padLeft - 8} y={toY(value) + 3.5} className="trend-label" textAnchor="end">
            {value}
          </text>
        </g>
      ))}

      {series.map((line) => {
        if (line.values.length === 0) return null
        const count = line.values.length
        const path = line.values
          .map((value, index) => {
            const x = padLeft + (count === 1 ? innerWidth / 2 : (index / (count - 1)) * innerWidth)
            return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${toY(value).toFixed(2)}`
          })
          .join(' ')
        const lastIndex = count - 1
        const lastX = padLeft + (count === 1 ? innerWidth / 2 : innerWidth)
        const lastY = toY(line.values[lastIndex] ?? 0)
        return (
          <g key={line.label}>
            <path d={path} fill="none" stroke={line.color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={lastX} cy={lastY} r="3.2" fill={line.color} />
            <circle cx={lastX} cy={lastY} r="7" fill={line.color} opacity="0.15" />
          </g>
        )
      })}

      <line
        x1={padLeft}
        x2={width - padRight}
        y1={padTop + innerHeight}
        y2={padTop + innerHeight}
        className="trend-axis"
      />
      <text x={padLeft} y={height - 6} className="trend-label" textAnchor="start">
        senaste 24 min
      </text>
      <text x={width - padRight} y={height - 6} className="trend-label" textAnchor="end">
        nu
      </text>
    </svg>
  )
}

export function HealthRing({ score, size = 68, stroke = 6 }: { score: number; size?: number; stroke?: number }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, score))
  const dash = (clamped / 100) * circumference
  const color = clamped >= 85 ? 'var(--green)' : clamped >= 60 ? 'var(--amber)' : 'var(--red)'

  return (
    <div className="health-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148,163,184,.14)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="health-ring-value" style={{ color }}>
        {Math.round(clamped)}
      </span>
    </div>
  )
}

export function MeterBar({
  value,
  warn = 80,
  critical = 90,
  label,
  compact = false,
}: {
  value: number
  warn?: number
  critical?: number
  label?: string
  compact?: boolean
}) {
  const clamped = Math.max(0, Math.min(100, value))
  const tone = clamped >= critical ? 'critical' : clamped >= warn ? 'warning' : 'ok'
  return (
    <div className={classNames('meter-wrap', compact && 'meter-compact')}>
      <div className={classNames('meter', `meter-${tone}`)}>
        <span style={{ width: `${clamped}%` }} />
      </div>
      {label !== undefined && <span className="meter-label">{label}</span>}
    </div>
  )
}

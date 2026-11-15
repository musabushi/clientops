import { useCallback, useEffect, useRef, useState } from 'react'
import { apiGet, ApiError } from '../api'
import type { JobEvent, JobStatus } from '../types'

export interface ApiState<T> {
  data: T | null
  error: string | null
  loading: boolean
  reload: () => void
}

export function useApi<T>(path: string | null, options: { interval?: number } = {}): ApiState<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState<boolean>(Boolean(path))
  const [tick, setTick] = useState(0)
  const dataRef = useRef<T | null>(null)
  const interval = options.interval ?? 0

  useEffect(() => {
    if (!path) {
      setData(null)
      dataRef.current = null
      setLoading(false)
      return
    }

    const controller = new AbortController()
    let cancelled = false
    if (dataRef.current === null) setLoading(true)

    apiGet<T>(path, controller.signal)
      .then((result) => {
        if (cancelled) return
        dataRef.current = result
        setData(result)
        setError(null)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 0) return
        if ((err as Error)?.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Kunde inte hämta data')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [path, tick])

  useEffect(() => {
    if (!interval || !path) return
    const id = window.setInterval(() => setTick((value) => value + 1), interval)
    return () => window.clearInterval(id)
  }, [interval, path])

  const reload = useCallback(() => setTick((value) => value + 1), [])

  return { data, error, loading, reload }
}

export interface JobStreamState {
  events: JobEvent[]
  status: JobStatus
  exitCode?: number
  connected: boolean
}

export function useJobStream(jobId: string | null): JobStreamState {
  const [events, setEvents] = useState<JobEvent[]>([])
  const [status, setStatus] = useState<JobStatus>('running')
  const [exitCode, setExitCode] = useState<number | undefined>(undefined)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!jobId) {
      setEvents([])
      setStatus('running')
      setExitCode(undefined)
      setConnected(false)
      return
    }

    setEvents([])
    setStatus('running')
    setExitCode(undefined)

    const source = new EventSource(`/api/jobs/${jobId}/stream`)
    setConnected(true)

    const onLine = (message: MessageEvent) => {
      try {
        const event = JSON.parse(message.data) as JobEvent
        setEvents((previous) => [...previous, event])
      } catch {
        /* ignore malformed line */
      }
    }

    const onStatus = (message: MessageEvent) => {
      try {
        const payload = JSON.parse(message.data) as { status: JobStatus; exitCode?: number }
        setStatus(payload.status)
        setExitCode(payload.exitCode)
      } catch {
        /* ignore */
      }
    }

    source.addEventListener('line', onLine as EventListener)
    source.addEventListener('status', onStatus as EventListener)
    source.addEventListener('end', () => {
      setConnected(false)
      source.close()
    })
    source.onerror = () => {
      setConnected(false)
      source.close()
    }

    return () => {
      source.removeEventListener('line', onLine as EventListener)
      source.removeEventListener('status', onStatus as EventListener)
      source.close()
    }
  }, [jobId])

  return { events, status, exitCode, connected }
}

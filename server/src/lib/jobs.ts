import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import type { Job, JobEvent, JobStatus } from '../types.js'

export type JobStreamMessage =
  | { kind: 'line'; event: JobEvent }
  | { kind: 'status'; status: JobStatus; exitCode?: number; finishedAt?: string }

const MAX_JOBS = 80
const MAX_EVENTS = 4000

class JobManager extends EventEmitter {
  private store = new Map<string, Job>()
  private order: string[] = []
  private stoppers = new Map<string, () => void>()

  constructor() {
    super()
    this.setMaxListeners(0)
  }

  create(input: { hostId: string; hostname: string; scriptName: string; code: string }): Job {
    const job: Job = {
      id: randomUUID(),
      hostId: input.hostId,
      hostname: input.hostname,
      scriptName: input.scriptName,
      code: input.code,
      status: 'running',
      startedAt: new Date().toISOString(),
      events: [],
    }
    this.store.set(job.id, job)
    this.order.unshift(job.id)
    while (this.order.length > MAX_JOBS) {
      const dropped = this.order.pop()
      if (dropped) {
        this.store.delete(dropped)
        this.stoppers.delete(dropped)
      }
    }
    return job
  }

  append(job: Job, stream: JobEvent['stream'], text: string): void {
    const event: JobEvent = {
      seq: job.events.length + 1,
      ts: new Date().toISOString(),
      stream,
      text,
    }
    job.events.push(event)
    if (job.events.length > MAX_EVENTS) {
      job.events.splice(0, job.events.length - MAX_EVENTS)
    }
    this.emit(`job:${job.id}`, { kind: 'line', event } satisfies JobStreamMessage)
  }

  finish(job: Job, status: JobStatus, exitCode?: number): void {
    if (job.status !== 'running') return
    job.status = status
    job.exitCode = exitCode
    job.finishedAt = new Date().toISOString()
    this.stoppers.delete(job.id)
    this.emit(`job:${job.id}`, {
      kind: 'status',
      status,
      exitCode,
      finishedAt: job.finishedAt,
    } satisfies JobStreamMessage)
    this.emit('finished', job)
  }

  setStopper(id: string, stopper: () => void): void {
    this.stoppers.set(id, stopper)
  }

  cancel(id: string): boolean {
    const job = this.store.get(id)
    if (!job || job.status !== 'running') return false
    const stopper = this.stoppers.get(id)
    if (stopper) stopper()
    this.append(job, 'system', 'Avbruten av användare.')
    this.finish(job, 'cancelled', -1)
    return true
  }

  get(id: string): Job | undefined {
    return this.store.get(id)
  }

  list(limit = 20): Array<Omit<Job, 'events'>> {
    return this.order
      .slice(0, limit)
      .map((id) => this.store.get(id))
      .filter((job): job is Job => Boolean(job))
      .map(({ events: _events, ...rest }) => rest)
  }

  subscribe(id: string, listener: (message: JobStreamMessage) => void): () => void {
    const channel = `job:${id}`
    this.on(channel, listener)
    return () => this.off(channel, listener)
  }
}

export const jobs = new JobManager()

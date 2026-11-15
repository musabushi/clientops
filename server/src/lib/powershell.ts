import { spawn } from 'node:child_process'

export interface PsResult {
  stdout: string
  stderr: string
  exitCode: number
  durationMs: number
  shell: string
}

const ENCODING_PREAMBLE = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
`

const SHELLS = process.env.CLIENTOPS_SHELL
  ? [process.env.CLIENTOPS_SHELL]
  : ['pwsh', 'powershell.exe']

function spawnOnce(shell: string, script: string, timeoutMs: number): Promise<PsResult> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const child = spawn(
      shell,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '-'],
      { windowsHide: true },
    )

    let stdout = ''
    let stderr = ''
    let timedOut = false

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true
            child.kill()
          }, timeoutMs)
        : null

    child.on('error', (error) => {
      if (timer) clearTimeout(timer)
      reject(error)
    })

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8')
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })

    child.on('close', (code) => {
      if (timer) clearTimeout(timer)
      resolve({
        stdout,
        stderr,
        exitCode: timedOut ? -1 : (code ?? -1),
        durationMs: Date.now() - started,
        shell,
      })
    })

    child.stdin?.end(ENCODING_PREAMBLE + script)
  })
}

/** Runs a script with the first available PowerShell host (pwsh, then Windows PowerShell). */
export async function runPowerShell(script: string, timeoutMs = 30_000): Promise<PsResult> {
  let lastError: unknown = null
  for (const shell of SHELLS) {
    try {
      return await spawnOnce(shell, script, timeoutMs)
    } catch (error) {
      lastError = error
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  throw new Error(
    `Kunde inte starta PowerShell (${SHELLS.join(', ')}): ${(lastError as Error)?.message ?? 'okänt fel'}`,
  )
}

function parseJsonPayload<T>(stdout: string): T {
  const text = stdout.replace(/^\uFEFF/, '').trim()
  if (!text) throw new Error('PowerShell returnerade inget svar')
  const firstObject = text.indexOf('{')
  const firstArray = text.indexOf('[')
  const candidates = [firstObject, firstArray].filter((index) => index >= 0)
  const start = candidates.length ? Math.min(...candidates) : 0
  return JSON.parse(text.slice(start)) as T
}

/** Runs a script that must print a single JSON document on stdout. */
export async function runPowerShellJson<T>(script: string, timeoutMs = 30_000): Promise<T> {
  const result = await runPowerShell(script, timeoutMs)
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.trim() || `PowerShell avslutades med kod ${result.exitCode}`)
  }
  return parseJsonPayload<T>(result.stdout)
}

export interface StreamHandle {
  kill: () => void
  done: Promise<{ exitCode: number }>
}

/** Spawns PowerShell and streams stdout/stderr line by line. */
export function streamPowerShell(
  script: string,
  onLine: (stream: 'stdout' | 'stderr', line: string) => void,
  options: { timeoutMs?: number } = {},
): StreamHandle {
  const timeoutMs = options.timeoutMs ?? 0
  let shellIndex = 0
  let child: ReturnType<typeof spawn> | null = null
  let settled = false

  const done = new Promise<{ exitCode: number }>((resolve) => {
    const start = () => {
      const shell = SHELLS[shellIndex]!
      child = spawn(
        shell,
        ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '-'],
        { windowsHide: true },
      )

      let bufferOut = ''
      let bufferErr = ''

      const flush = (stream: 'stdout' | 'stderr', buffer: string, final = false) => {
        const parts = buffer.split(/\r?\n/)
        const rest = final ? '' : (parts.pop() ?? '')
        for (const part of parts) {
          if (part.trim().length) onLine(stream, part)
        }
        return rest
      }

      const timer =
        timeoutMs > 0
          ? setTimeout(() => {
              onLine('stderr', `Tidsgränsen på ${Math.round(timeoutMs / 1000)} s överskreds – avbryter.`)
              child?.kill()
            }, timeoutMs)
          : null

      child.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT' && shellIndex < SHELLS.length - 1) {
          if (timer) clearTimeout(timer)
          shellIndex += 1
          start()
          return
        }
        if (!settled) {
          settled = true
          if (timer) clearTimeout(timer)
          onLine('stderr', `Kunde inte starta PowerShell: ${error.message}`)
          resolve({ exitCode: -1 })
        }
      })

      child.stdout?.on('data', (chunk: Buffer) => {
        bufferOut += chunk.toString('utf8')
        bufferOut = flush('stdout', bufferOut)
      })
      child.stderr?.on('data', (chunk: Buffer) => {
        bufferErr += chunk.toString('utf8')
        bufferErr = flush('stderr', bufferErr)
      })

      child.on('close', (code) => {
        if (timer) clearTimeout(timer)
        if (bufferOut.trim()) flush('stdout', bufferOut, true)
        if (bufferErr.trim()) flush('stderr', bufferErr, true)
        if (!settled) {
          settled = true
          resolve({ exitCode: code ?? -1 })
        }
      })

      child.stdin?.end(ENCODING_PREAMBLE + script)
    }

    start()
  })

  return {
    kill: () => {
      try {
        child?.kill()
      } catch {
        /* ignore */
      }
    },
    done,
  }
}

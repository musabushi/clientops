import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_SETTINGS } from './defaults.js'
import { seedDatabase, type Database } from './seed.js'

const dataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data')
const dbFile = path.join(dataDir, 'db.json')

class Store {
  data: Database
  private timer: NodeJS.Timeout | null = null

  constructor() {
    this.data = this.load()
  }

  private load(): Database {
    try {
      const raw = fs.readFileSync(dbFile, 'utf8')
      const parsed = JSON.parse(raw) as Database
      if (!Array.isArray(parsed.hosts) || !Array.isArray(parsed.scripts) || !parsed.settings) {
        throw new Error('Ogiltig databas')
      }
      parsed.settings = { ...DEFAULT_SETTINGS, ...parsed.settings }
      parsed.audit = Array.isArray(parsed.audit) ? parsed.audit : []
      return parsed
    } catch {
      const seeded = seedDatabase()
      this.persist(seeded)
      return seeded
    }
  }

  private persist(db: Database): void {
    try {
      fs.mkdirSync(dataDir, { recursive: true })
      const tmp = `${dbFile}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8')
      fs.renameSync(tmp, dbFile)
    } catch (error) {
      console.error('[store] Kunde inte spara databasen:', error)
    }
  }

  save(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      this.persist(this.data)
    }, 250)
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.persist(this.data)
  }
}

export const store = new Store()

process.on('exit', () => {
  try {
    store.flush()
  } catch {
    /* ignore */
  }
})

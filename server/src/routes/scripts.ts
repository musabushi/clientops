import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { audit } from '../lib/audit.js'
import { store } from '../lib/store.js'
import type { SavedScript } from '../types.js'

export const scriptsRouter = Router()

scriptsRouter.get('/scripts', (_req, res) => {
  const scripts = [...store.data.scripts].sort((a, b) => {
    if (a.builtIn !== b.builtIn) return a.builtIn ? -1 : 1
    return a.name.localeCompare(b.name, 'sv')
  })
  res.json({ scripts })
})

scriptsRouter.post('/scripts', (req, res) => {
  const body = (req.body ?? {}) as Partial<SavedScript>
  const name = String(body.name ?? '').trim()
  const code = String(body.code ?? '')
  if (!name) {
    res.status(400).json({ error: 'Ange ett namn på skriptet.' })
    return
  }
  if (!code.trim()) {
    res.status(400).json({ error: 'Skriptet är tomt.' })
    return
  }
  if (code.length > 20_000) {
    res.status(400).json({ error: 'Skriptet är för stort (max 20 000 tecken).' })
    return
  }
  const script: SavedScript = {
    id: randomUUID(),
    name: name.slice(0, 80),
    description: String(body.description ?? '').slice(0, 300),
    category: String(body.category ?? 'Eget').slice(0, 40),
    code,
    destructive: Boolean(body.destructive),
    createdBy: process.env.USERNAME ?? 'användare',
    createdAt: new Date().toISOString(),
  }
  store.data.scripts.push(script)
  store.save()
  audit({
    action: 'script.save',
    target: script.name,
    detail: `Sparade skript i kategorin ${script.category}`,
    result: 'success',
  })
  res.status(201).json({ script })
})

scriptsRouter.delete('/scripts/:id', (req, res) => {
  const index = store.data.scripts.findIndex((script) => script.id === req.params.id)
  if (index === -1) {
    res.status(404).json({ error: 'Skriptet hittades inte.' })
    return
  }
  const [removed] = store.data.scripts.splice(index, 1)
  if (removed?.builtIn) {
    store.data.scripts.splice(index, 0, removed)
    res.status(400).json({ error: 'Inbyggda skript kan inte tas bort.' })
    return
  }
  store.save()
  if (removed) {
    audit({
      action: 'script.delete',
      target: removed.name,
      detail: 'Tog bort sparat skript',
      result: 'success',
    })
  }
  res.json({ ok: true })
})

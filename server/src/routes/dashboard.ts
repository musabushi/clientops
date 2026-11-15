import { Router } from 'express'
import { getDashboard } from '../services/monitoring.js'

export const dashboardRouter = Router()

dashboardRouter.get('/dashboard', async (_req, res) => {
  res.json(await getDashboard())
})

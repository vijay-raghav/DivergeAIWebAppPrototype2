import 'dotenv/config'
import express from 'express'
import { compareRequestSchema, decisionSchema, type ProgressEvent } from '../shared/comparison'
import { configuration, createBedrockCall } from './bedrock'
import { compare } from './pipeline'
import { readRun, saveRun, saveDecision } from './store'
import { modelCatalog, validateSelection } from './models'

const app = express()
app.disable('x-powered-by')
// Local prototype API: no permissive CORS and no public bind by default.
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'POST' && !req.is('application/json')) {
    res.status(415).json({ error: 'Send application/json.' }); return
  }
  const origin = req.get('origin')
  if (origin) {
    const allowed = (process.env.ALLOWED_ORIGINS || 'http://localhost:8443,http://127.0.0.1:8443').split(',')
    if (!allowed.includes(origin)) { res.status(403).json({ error: 'Origin not allowed. Configure ALLOWED_ORIGINS on the server.' }); return }
  }
  next()
})
app.use(express.json({ limit: '24kb' }))
app.get('/api/health', (_req, res) => {
  const config = configuration()
  res.json({ ...config, models: modelCatalog(config.region), modelC: process.env.BEDROCK_MODEL_C || 'us.meta.llama3-3-70b-instruct-v1:0', note: 'Catalog access is unverified until invocation. Models may require account permissions or quotas.' })
})

let active = false
let lastStarted = 0
app.post('/api/compare', async (req, res) => {
  const request = compareRequestSchema.safeParse(req.body)
  if (!request.success) { res.status(400).json({ error: 'Enter a question of 1–8000 characters and valid initial judgment/confidence.' }); return }
  const config = configuration()
  if (!config.configured) { res.status(503).json({ error: `Configure ${config.missing.join(', ')} in the server .env file.` }); return }
  const selected = request.data.answerModels || [config.modelA, config.modelB]
  const comparator = request.data.comparatorModel || config.comparator
  try { validateSelection(selected, comparator, config.region) }
  catch (error) { res.status(400).json({ error: (error as Error).message }); return }
  if (active || Date.now() - lastStarted < 3000) { res.status(429).json({ error: 'A comparison is already running or just started. Please wait.' }); return }
  active = true
  lastStarted = Date.now()
  const controller = new AbortController()
  const cancel = () => controller.abort()
  res.on('close', cancel)
  const deadline = setTimeout(cancel, 540_000)
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()
  const send = (event: ProgressEvent) => { if (!res.destroyed) res.write(JSON.stringify(event) + '\n') }
  try {
    const result = await compare({ ...request.data, ...config, modelA: selected[0], modelB: selected[1], modelC: selected[2], comparator,
      call: createBedrockCall(config.region), signal: controller.signal,
      progress: message => send({ type: 'progress', message }),
    })
    await saveRun(result)
    send({ type: 'result', result })
  } catch {
    send({ type: 'error', message: controller.signal.aborted ? 'Comparison cancelled or timed out.' : 'Could not complete or save this comparison. Check the server data directory and connection.' })
  } finally {
    active = false
    clearTimeout(deadline)
    res.off('close', cancel)
    res.end()
  }
})

app.get('/api/runs/:id', async (req, res) => {
  try { res.json(await readRun(req.params.id)) } catch { res.status(404).json({ error: 'Saved comparison not found.' }) }
})
app.post('/api/runs/:id/decisions', async (req, res) => {
  const decision = decisionSchema.safeParse(req.body)
  if (!decision.success) { res.status(400).json({ error: 'Invalid judgment, confidence, rationale, or evidence URL.' }); return }
  try {
    const run = await readRun(req.params.id)
    if (!run.analysis?.conflicts[decision.data.conflictIndex]) { res.status(400).json({ error: 'Conflict does not exist in this run.' }); return }
    if (['a', 'b', 'c'].includes(decision.data.judgment) && !run.responses.some(r => r.id === decision.data.judgment)) { res.status(400).json({ error: 'Selected answer does not exist in this run.' }); return }
    await saveDecision(req.params.id, decision.data)
    res.json({ saved: true })
  } catch { res.status(500).json({ error: 'Could not save this decision.' }) }
})
app.use((error: { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(error.status === 413 ? 413 : 400).json({ error: 'Invalid or oversized JSON request.' })
})
const port = Number(process.env.API_PORT || 3001)
app.listen(port, '127.0.0.1', () => console.log(`DivergeAI API: http://127.0.0.1:${port} (${configuration().configured ? 'configured; AWS access untested' : 'AWS settings required'})`))

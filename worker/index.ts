import type { D1Database, Fetcher, ExecutionContext } from '@cloudflare/workers-types'
import { compareRequestSchema, decisionSchema, type ComparisonResult, type ProgressEvent } from '../shared/comparison'
import { modelCatalog, validateSelection } from '../server/models'
import { compare } from '../server/pipeline'
import { workerBedrock } from './bedrock'

export interface Env {
  DB: D1Database
  ASSETS: Fetcher
  AWS_BEARER_TOKEN_BEDROCK: string
  DEMO_PASSWORD: string
  haii_demo?: string
  AWS_REGION: string
  BEDROCK_MODEL_A: string
  BEDROCK_MODEL_B: string
  BEDROCK_MODEL_C: string
  BEDROCK_COMPARATOR_MODEL: string
  MAX_RUNS_PER_DAY: string
}

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const validId = (id: string) => /^[0-9a-f-]{36}$/.test(id)

export async function authenticated(header: string | null, password: string): Promise<boolean> {
  if (!password || !header?.startsWith('Basic ')) return false
  try {
    const decoded = atob(header.slice(6))
    const colon = decoded.indexOf(':')
    if (colon < 0 || decoded.slice(0, colon) !== 'demo') return false
    const encode = new TextEncoder()
    const [a, b] = await Promise.all([decoded.slice(colon + 1), password].map(s => crypto.subtle.digest('SHA-256', encode.encode(s))))
    const left = new Uint8Array(a), right = new Uint8Array(b)
    let difference = 0
    for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i]
    return difference === 0
  } catch { return false }
}

async function readBody(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Error('Send application/json.')
  const reader = request.body?.getReader()
  if (!reader) throw new Error('Missing JSON body.')
  let size = 0, text = ''
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 24576) { await reader.cancel(); throw new Error('Request is too large.') }
    text += decoder.decode(value, { stream: true })
  }
  return JSON.parse(text + decoder.decode())
}

async function loadRun(db: D1Database, id: string): Promise<ComparisonResult | null> {
  if (!validId(id)) return null
  const row = await db.prepare('SELECT result_json FROM runs WHERE id = ?').bind(id).first<{ result_json: string }>()
  return row ? JSON.parse(row.result_json) : null
}

export async function handle(request: Request, env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>): Promise<Response> {
  env = { ...env, DEMO_PASSWORD: env.DEMO_PASSWORD || env.haii_demo || '' }
  if (!env.DEMO_PASSWORD) return json({ error: 'Demo access is not configured.' }, 503)
  if (!await authenticated(request.headers.get('authorization'), env.DEMO_PASSWORD)) {
    return new Response('Use username demo and the password supplied by the study host.', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="DivergeAI study", charset="UTF-8"', 'Cache-Control': 'no-store' } })
  }
  const url = new URL(request.url)
  if (request.method === 'POST' && request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json({ error: 'Origin not allowed.' }, 403)
  if (!url.pathname.startsWith('/api/')) {
    const asset = await env.ASSETS.fetch(request as never)
    const response = new Response(asset.body as BodyInit, { status: asset.status, headers: asset.headers as HeadersInit })
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  try {
    if (url.pathname === '/api/health' && request.method === 'GET') return json({
      configured: !!env.AWS_REGION && !!env.AWS_BEARER_TOKEN_BEDROCK,
      missing: env.AWS_BEARER_TOKEN_BEDROCK ? [] : ['AWS_BEARER_TOKEN_BEDROCK'],
      region: env.AWS_REGION, modelA: env.BEDROCK_MODEL_A, modelB: env.BEDROCK_MODEL_B, modelC: env.BEDROCK_MODEL_C,
      comparator: env.BEDROCK_COMPARATOR_MODEL, models: modelCatalog(env.AWS_REGION), note: 'Configuration only. Model access is tested on invocation.',
    })
    const runPath = url.pathname.match(/^\/api\/runs\/([^/]+)(\/decisions)?$/)
    if (runPath) {
      const run = await loadRun(env.DB, runPath[1])
      if (!run) return json({ error: 'Saved comparison not found.' }, 404)
      if (!runPath[2] && request.method === 'GET') return json(run)
      if (runPath[2] && request.method === 'POST') {
        const parsed = decisionSchema.safeParse(await readBody(request))
        if (!parsed.success) return json({ error: 'Invalid decision.' }, 400)
        const d = parsed.data
        if (!run.analysis?.conflicts[d.conflictIndex] || (['a', 'b', 'c'].includes(d.judgment) && !run.responses.some(r => r.id === d.judgment))) return json({ error: 'Invalid conflict or response.' }, 400)
        await env.DB.prepare('INSERT INTO decisions(run_id, recorded_at, decision_json) VALUES (?, ?, ?)').bind(run.runId, new Date().toISOString(), JSON.stringify(d)).run()
        return json({ saved: true })
      }
      return json({ error: 'Method not allowed.' }, 405)
    }
    if (url.pathname !== '/api/compare' || request.method !== 'POST') return json({ error: 'Endpoint not found.' }, 404)
    if (!env.AWS_BEARER_TOKEN_BEDROCK) return json({ error: 'Bedrock secret is not configured.' }, 503)
    const parsed = compareRequestSchema.safeParse(await readBody(request))
    if (!parsed.success) return json({ error: 'Invalid comparison request.' }, 400)
    const data = parsed.data
    const selected = data.answerModels || [env.BEDROCK_MODEL_A, env.BEDROCK_MODEL_B, env.BEDROCK_MODEL_C]
    const comparator = data.comparatorModel || env.BEDROCK_COMPARATOR_MODEL
    try { validateSelection(selected, comparator, env.AWS_REGION) } catch (e) { return json({ error: (e as Error).message }, 400) }
    const owner = crypto.randomUUID()
    const slot = await env.DB.prepare('UPDATE inference_slots SET owner = ?, expires_at = ? WHERE id = (SELECT id FROM inference_slots WHERE expires_at < ? ORDER BY id LIMIT 1) RETURNING id').bind(owner, Date.now() + 550000, Date.now()).first<{ id: number }>()
    if (!slot) return json({ error: 'Three comparisons are running. Please try again shortly.' }, 429)
    const release = () => env.DB.prepare('UPDATE inference_slots SET owner = NULL, expires_at = 0 WHERE id = ? AND owner = ?').bind(slot.id, owner).run()
    try {
      const max = Math.min(1000, Math.max(1, Number(env.MAX_RUNS_PER_DAY) || 100))
      const usage = await env.DB.prepare('INSERT INTO daily_usage(day, used) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET used = used + 1 WHERE used < ? RETURNING used').bind(new Date().toISOString().slice(0, 10), max).first()
      if (!usage) { await release(); return json({ error: 'The demo has reached its daily comparison limit. Contact the host.' }, 429) }
    } catch { await release(); throw new Error('Storage unavailable') }
    const abort = new AbortController()
    request.signal.addEventListener('abort', () => abort.abort(), { once: true })
    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (event: ProgressEvent) => { if (!abort.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n')) }
        const task = (async () => {
          const deadline = setTimeout(() => abort.abort(), 540000)
          try {
            const result = await compare({ ...data, region: env.AWS_REGION, modelA: selected[0], modelB: selected[1], modelC: selected[2], comparator,
              call: workerBedrock(env.AWS_REGION, env.AWS_BEARER_TOKEN_BEDROCK), signal: abort.signal, progress: message => send({ type: 'progress', message }),
            })
            await env.DB.prepare('INSERT INTO runs(id, created_at, result_json) VALUES (?, ?, ?)').bind(result.runId, result.createdAt, JSON.stringify(result)).run()
            send({ type: 'result', result })
          } catch { send({ type: 'error', message: 'Comparison failed or timed out. Please retry or contact the host.' }) }
          finally {
            clearTimeout(deadline)
            await release().catch(() => {})
            try { controller.close() } catch { /* client disconnected */ }
          }
        })()
        ctx.waitUntil(task)
      },
      cancel() { abort.abort() },
    })
    return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } })
  } catch { return json({ error: 'Invalid request or unavailable study storage. Check the D1 migration and try again.' }, 400) }
}

export default { fetch: handle }

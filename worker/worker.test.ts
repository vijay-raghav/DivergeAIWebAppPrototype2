import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, authenticated, type Env } from './index'
import { workerBedrock } from './bedrock'

const env = {
  DEMO_PASSWORD: 'example-test-password', AWS_BEARER_TOKEN_BEDROCK: 'fake-test-token', AWS_REGION: 'us-east-1',
  BEDROCK_MODEL_A: 'us.amazon.nova-pro-v1:0', BEDROCK_MODEL_B: 'mistral.mistral-large-3-675b-instruct',
  BEDROCK_MODEL_C: 'us.meta.llama3-3-70b-instruct-v1:0', BEDROCK_COMPARATOR_MODEL: 'mistral.mistral-large-3-675b-instruct',
  ASSETS: { fetch: async () => new Response('test asset') },
} as unknown as Env
const authorization = 'Basic ' + btoa('demo:example-test-password')
const ctx = { waitUntil: (_promise: Promise<unknown>) => {} }
test('password gate fails closed and protects assets and APIs', async () => {
  for (const path of ['/', '/api/health', '/assets/app.js']) {
    assert.equal((await handle(new Request('https://demo.example' + path), env, ctx)).status, 401)
  }
  assert.equal(await authenticated('Basic invalid', env.DEMO_PASSWORD), false)
  assert.equal(await authenticated('Basic ' + btoa('demo:wrong'), env.DEMO_PASSWORD), false)
  assert.equal(await authenticated(authorization, env.DEMO_PASSWORD), true)
  assert.equal((await handle(new Request('https://demo.example'), { ...env, DEMO_PASSWORD: '' }, ctx)).status, 503)
})
test('authenticated health exposes catalog, never secrets', async () => {
  const response = await handle(new Request('https://demo.example/api/health', { headers: { authorization } }), env, ctx)
  assert.equal(response.status, 200)
  const text = await response.text()
  assert.ok(!text.includes(env.AWS_BEARER_TOKEN_BEDROCK))
  assert.ok(!text.includes(env.DEMO_PASSWORD))
  assert.equal(JSON.parse(text).models.length, 8)
})
test('existing haii_demo password binding is accepted without opening unauthenticated access', async () => {
  const alias = { ...env, DEMO_PASSWORD: '', haii_demo: env.DEMO_PASSWORD }
  assert.equal((await handle(new Request('https://demo.example/api/health'), alias, ctx)).status, 401)
  assert.equal((await handle(new Request('https://demo.example/api/health', { headers: { authorization } }), alias, ctx)).status, 200)
})
test('cross-origin requests and unsupported model selections never reach storage/inference', async () => {
  const request = (body: unknown, origin = 'https://demo.example') => new Request('https://demo.example/api/compare', { method: 'POST', headers: { authorization, origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  assert.equal((await handle(request({ prompt: 'hi' }, 'https://other.example'), env, ctx)).status, 403)
  assert.equal((await handle(request({ prompt: 'hi', answerModels: ['arbitrary', 'model'] }), env, ctx)).status, 400)
})
test('Worker bearer transport sends schema and preserves provider error class', async () => {
  const call = workerBedrock('us-east-1', 'fake-token', async (url, init) => {
    assert.ok(String(url).includes('/model/mistral.test/converse'))
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer fake-token')
    assert.ok(JSON.parse(init!.body as string).outputConfig.textFormat.structure.jsonSchema.schema)
    return new Response(JSON.stringify({ stopReason: 'end_turn', output: { message: { content: [{ text: '{"sharedClaims":[],"conflicts":[]}' }] } } }))
  })
  const args = { modelId: 'mistral.test', prompt: 'test', system: 'test', structured: true, signal: new AbortController().signal }
  assert.match((await call(args)).text, /sharedClaims/)
  const denied = workerBedrock('us-east-1', 'fake-token', async () => new Response(JSON.stringify({ message: 'Bearer Token has expired' }), { status: 403 }))
  await assert.rejects(denied(args), { name: 'AccessDeniedException', message: 'Bearer Token has expired' })
})

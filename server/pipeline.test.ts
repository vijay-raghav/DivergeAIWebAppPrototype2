import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, validateAnalysis, resolveQuoteReferences, publicError, type CallModel } from './pipeline'
import { validateSelection } from './models'
import { configuration } from './bedrock'
import { compareRequestSchema, decisionSchema, type ResponseRecord } from '../shared/comparison'

const responses: ResponseRecord[] = [
  { id: 'a', modelId: 'model-a', text: 'This queue is safe across threads.', status: 'complete' },
  { id: 'b', modelId: 'model-b', text: 'This queue is not safe across threads.', status: 'complete' },
]
const analysis = {
  sharedClaims: [],
  conflicts: [{
    claim: 'Thread safety', type: 'contradiction', explanation: 'A says safe; B says not safe.',
    evidence: responses.map(r => ({ responseId: r.id, exactQuote: r.text })),
    clarificationQuestion: null, suggestedCheck: 'Check the official documentation.',
  }],
}
const indexedAnalysis = { ...analysis, conflicts: analysis.conflicts.map(c => ({ ...c, evidence: c.evidence.map(e => ({ responseId: e.responseId, quoteIndex: 0 })) })) }
const base = { prompt: 'Is this thread-safe?', initialJudgment: 'Unsure', initialConfidence: 50, region: 'us-east-1', modelA: 'model-a', modelB: 'model-b', comparator: 'judge', progress: () => {}, signal: new AbortController().signal }

test('Anthropic onboarding errors provide the action without exposing raw provider details', () => {
  const error = Object.assign(new Error('Model use case details have not been submitted for this account.'), { name: 'ResourceNotFoundException' })
  assert.match(publicError(error), /first-time use-case form/)
})
test('expired bearer tokens are distinguished from model permission errors', () => {
  assert.match(publicError(Object.assign(new Error('Bearer Token has expired'), { name: 'AccessDeniedException' })), /key has expired/)
})
test('account-level model restrictions are distinguished from expired keys', () => {
  assert.match(publicError(Object.assign(new Error('anthropic.claude-sonnet-5 is not available for this account.'), { name: 'AccessDeniedException' })), /not available for your AWS account/)
})

test('validates actual excerpts and rejects invented or empty quotations', () => {
  assert.equal(validateAnalysis(analysis, responses).conflicts.length, 1)
  for (const quote of ['fabricated quote', '']) {
    const bad = structuredClone(analysis)
    bad.conflicts[0].evidence[0].exactQuote = quote
    assert.throws(() => validateAnalysis(bad, responses))
  }
})
test('both shared claims and conflicts require evidence from both answers', () => {
  const bad = structuredClone(analysis)
  bad.conflicts[0].evidence = [bad.conflicts[0].evidence[0]]
  assert.throws(() => validateAnalysis(bad, responses))
  assert.throws(() => validateAnalysis({ sharedClaims: [{ claim: 'Safe', evidence: bad.conflicts[0].evidence }], conflicts: [] }, responses))
})
test('calls both answering models before comparison, and retries malformed comparison once', async () => {
  let judgeCalls = 0
  const starts: string[] = []
  const call: CallModel = async ({ modelId }) => {
    starts.push(modelId)
    if (modelId === 'judge') {
      assert.deepEqual(starts.slice(0, 2), ['model-a', 'model-b'])
      return { text: ++judgeCalls === 1 ? 'not JSON' : JSON.stringify(indexedAnalysis) }
    }
    await new Promise(resolve => setTimeout(resolve, 5))
    return { text: responses.find(r => r.modelId === modelId)!.text }
  }
  const result = await compare({ ...base, call })
  assert.equal(judgeCalls, 2)
  assert.equal(result.analysis?.conflicts.length, 1)
  assert.equal(result.initialJudgment, 'Unsure')
})
test('partial provider failure preserves successful answer and skips comparator', async () => {
  const calls: string[] = []
  const result = await compare({ ...base, call: async ({ modelId }) => {
    calls.push(modelId)
    if (modelId === 'model-b') throw Object.assign(new Error('do not expose raw AWS text'), { name: 'AccessDeniedException' })
    return { text: responses[0].text }
  } })
  assert.deepEqual(calls, ['model-a', 'model-b'])
  assert.equal(result.analysis, null)
  assert.equal(result.responses[0].status, 'complete')
  assert.match(result.responses[1].error!, /access denied/)
  assert.ok(!JSON.stringify(result).includes('do not expose'))
})
test('invalid comparator evidence never reaches the cards after bounded repair', async () => {
  let attempts = 0
  const bad = structuredClone(analysis)
  bad.conflicts[0].evidence[0].exactQuote = 'invented'
  const result = await compare({ ...base, call: async ({ modelId }) => {
    if (modelId === 'judge') { attempts++; return { text: JSON.stringify(bad) } }
    return { text: responses.find(r => r.modelId === modelId)!.text }
  } })
  assert.equal(attempts, 2)
  assert.equal(result.analysis, null)
  assert.match(result.comparisonError!, /could not produce/)
})
test('valid empty disagreement output is accepted without inventing conflict', async () => {
  const result = await compare({ ...base, call: async ({ modelId }) => ({ text: modelId === 'judge' ? '{"sharedClaims":[],"conflicts":[]}' : 'It depends.' }) })
  assert.deepEqual(result.analysis, { sharedClaims: [], conflicts: [] })
})
test('cancellation cannot yield a comparison', async () => {
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(compare({ ...base, signal: controller.signal, call: async () => { controller.signal.throwIfAborted(); return { text: '' } } }))
})
test('configuration and request boundaries are enforced', () => {
  assert.equal(configuration({}).configured, false)
  assert.equal(configuration({ AWS_REGION: 'us-east-1', BEDROCK_MODEL_A: 'a', BEDROCK_MODEL_B: 'a' }).configured, false)
  assert.equal(compareRequestSchema.safeParse({ prompt: ' ' }).success, false)
  assert.equal(compareRequestSchema.safeParse({ prompt: 'x'.repeat(8001) }).success, false)
  assert.equal(decisionSchema.safeParse({ conflictIndex: 0, judgment: 'a', confidence: 50, rationale: '', evidenceUrl: 'javascript:alert(1)' }).success, false)
})

test('catalog rejects duplicates, unknown models and answer-only comparators', () => {
  const nova = 'us.amazon.nova-pro-v1:0', mistral = 'mistral.mistral-large-3-675b-instruct', llama = 'us.meta.llama3-3-70b-instruct-v1:0'
  assert.doesNotThrow(() => validateSelection([nova, mistral, llama], mistral, 'us-east-1'))
  assert.throws(() => validateSelection([nova, nova], mistral, 'us-east-1'))
  assert.throws(() => validateSelection([nova, 'unknown'], mistral, 'us-east-1'))
  assert.throws(() => validateSelection([nova, mistral], nova, 'us-east-1'))
  assert.throws(() => validateSelection([nova, mistral], mistral, 'eu-west-1'))
})

test('three-answer runs retain C and use the separately chosen comparator', async () => {
  const calls: string[] = []
  const result = await compare({ ...base, modelC: 'model-c', comparator: 'other-judge', call: async ({ modelId }) => {
    calls.push(modelId)
    return { text: modelId === 'other-judge' ? JSON.stringify(indexedAnalysis) : modelId === 'model-c' ? 'This answer makes no claim about thread safety.' : responses.find(r => r.modelId === modelId)!.text }
  } })
  assert.deepEqual(calls, ['model-a', 'model-b', 'model-c', 'other-judge'])
  assert.equal(result.responses[2].id, 'c')
  assert.equal(result.comparatorModelId, 'other-judge')
  assert.equal(result.analysis?.conflicts.length, 1)
})

test('shared claims need all three sources; pairwise conflict need not cite silent C', () => {
  const three: ResponseRecord[] = [...responses, { id: 'c', modelId: 'model-c', text: 'Additional context does not address thread safety.', status: 'complete' }]
  assert.doesNotThrow(() => validateAnalysis(analysis, three))
  assert.throws(() => validateAnalysis({ sharedClaims: [{ claim: 'A claim', evidence: analysis.conflicts[0].evidence }], conflicts: [] }, three))
  assert.doesNotThrow(() => validateAnalysis({ sharedClaims: [{ claim: 'A claim', evidence: three.map(r => ({ responseId: r.id, exactQuote: r.text })) }], conflicts: [] }, three))
})

test('excerpt references cannot address nonexistent sources or out-of-range indices', () => {
  const invalid = structuredClone(indexedAnalysis)
  invalid.conflicts[0].evidence[0].quoteIndex = 1000
  assert.throws(() => resolveQuoteReferences(invalid, responses))
  const wrongSource = structuredClone(indexedAnalysis)
  wrongSource.conflicts[0].evidence[0].responseId = 'c'
  assert.throws(() => resolveQuoteReferences(wrongSource, responses))
})

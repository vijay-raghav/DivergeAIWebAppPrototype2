import { z } from 'zod'
import { indexedAnalysisSchema } from '../shared/comparison'
import type { CallModel } from '../server/pipeline'

// Use the Bedrock HTTP API with the explicitly bound bearer token. No Node
// credential resolution, local profiles, or dotenv loading occurs in Workers.
export function workerBedrock(region: string, token: string, fetcher: typeof fetch = fetch): CallModel {
  if (!/^[a-z]{2}-[a-z]+-\d$/.test(region)) throw new Error('Invalid Region')
  const schema = z.toJSONSchema(indexedAnalysisSchema)
  delete schema.$schema
  return async ({ modelId, system, prompt, structured, signal }) => {
    const response = await fetcher(`https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system: [{ text: system }], messages: [{ role: 'user', content: [{ text: prompt }] }],
        inferenceConfig: { maxTokens: structured ? 6000 : 1500 },
        ...(structured ? { outputConfig: { textFormat: { type: 'json_schema', structure: { jsonSchema: { name: 'claim_comparison', schema: JSON.stringify(schema) } } } } } : {}),
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
    })
    const body = await response.json() as {
      message?: string; stopReason?: string; output?: { message?: { content?: { text?: string }[] } };
      usage?: { inputTokens?: number; outputTokens?: number }
    }
    if (!response.ok) {
      const error = new Error(body.message || 'Bedrock request failed')
      error.name = (response.headers.get('x-amzn-errortype') || ({ 403: 'AccessDeniedException', 429: 'ThrottlingException', 400: 'ValidationException' } as Record<number, string>)[response.status] || 'BedrockException').split(':')[0]
      throw error
    }
    if (body.stopReason !== 'end_turn') throw new Error('Incomplete model response')
    return { text: (body.output?.message?.content || []).map(c => c.text || '').join(''), usage: body.usage }
  }
}

import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime'
import { z } from 'zod'
import { indexedAnalysisSchema } from '../shared/comparison'
import type { CallModel } from './pipeline'

export function configuration(env = process.env) {
  const region = env.AWS_REGION || env.AWS_DEFAULT_REGION || ''
  const modelA = env.BEDROCK_MODEL_A || ''
  const modelB = env.BEDROCK_MODEL_B || ''
  const comparator = env.BEDROCK_COMPARATOR_MODEL || modelA
  const missing = [!region && 'AWS_REGION', !modelA && 'BEDROCK_MODEL_A', !modelB && 'BEDROCK_MODEL_B'].filter(Boolean)
  if (modelA && modelA === modelB) missing.push('Two distinct answering model IDs')
  return { region, modelA, modelB, comparator, missing, configured: missing.length === 0 }
}

export function createBedrockCall(region: string): CallModel {
  // The SDK uses the server's standard AWS credential chain, including SSO profiles.
  const client = new BedrockRuntimeClient({ region, maxAttempts: 2 })
  const schema = z.toJSONSchema(indexedAnalysisSchema)
  delete schema.$schema
  return async ({ modelId, system, prompt, structured, signal }) => {
    const timeout = AbortSignal.timeout(180_000)
    const result = await client.send(new ConverseCommand({
      modelId,
      system: [{ text: system }],
      messages: [{ role: 'user', content: [{ text: prompt }] }],
      inferenceConfig: { maxTokens: structured ? 6000 : 1500 },
      ...(structured ? { outputConfig: { textFormat: {
        type: 'json_schema',
        structure: { jsonSchema: { name: 'claim_comparison', schema: JSON.stringify(schema) } },
      } } } : {}),
    }), { abortSignal: AbortSignal.any([signal, timeout]) })
    if (result.stopReason !== 'end_turn') throw new Error(`Incomplete model response: ${result.stopReason}`)
    const text = (result.output?.message?.content || []).map(block => 'text' in block ? block.text : '').join('')
    return { text, usage: { inputTokens: result.usage?.inputTokens, outputTokens: result.usage?.outputTokens } }
  }
}

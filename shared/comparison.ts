import { z } from 'zod'

export const evidenceSchema = z.object({
  responseId: z.enum(['a', 'b', 'c']),
  exactQuote: z.string(),
}).strict()

// Keep the wire schema within Bedrock's supported JSON Schema subset.
export const analysisSchema = z.object({
  sharedClaims: z.array(z.object({
    claim: z.string(),
    evidence: z.array(evidenceSchema),
  }).strict()),
  conflicts: z.array(z.object({
    claim: z.string(),
    type: z.enum(['contradiction', 'different_assumptions', 'uncertainty', 'different_recommendations']),
    explanation: z.string(),
    evidence: z.array(evidenceSchema),
    clarificationQuestion: z.string().nullable(),
    suggestedCheck: z.string(),
  }).strict()),
}).strict()

export type Analysis = z.infer<typeof analysisSchema>
const quoteReference = z.object({ responseId: z.enum(['a', 'b', 'c']), quoteIndex: z.number().int() }).strict()
export const indexedAnalysisSchema = analysisSchema.extend({
  sharedClaims: z.array(analysisSchema.shape.sharedClaims.element.extend({ evidence: z.array(quoteReference) })),
  conflicts: z.array(analysisSchema.shape.conflicts.element.extend({ evidence: z.array(quoteReference) })),
})
export type ResponseRecord = {
  id: 'a' | 'b' | 'c'
  modelId: string
  text: string
  status: 'complete' | 'error'
  error?: string
  usage?: { inputTokens?: number; outputTokens?: number }
}
export type ComparisonResult = {
  runId: string
  createdAt: string
  prompt: string
  region: string
  comparatorModelId: string
  promptVersion: string
  responses: ResponseRecord[]
  analysis: Analysis | null
  comparisonError?: string
  initialJudgment: string
  initialConfidence: number
}
export type ProgressEvent =
  | { type: 'progress'; message: string }
  | { type: 'result'; result: ComparisonResult }
  | { type: 'error'; message: string }

export const compareRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(8000),
  initialJudgment: z.string().trim().max(2000).default(''),
  initialConfidence: z.number().int().min(0).max(100).default(50),
  answerModels: z.array(z.string().min(1).max(250)).min(2).max(3).optional(),
  comparatorModel: z.string().min(1).max(250).optional(),
}).strict()

export const decisionSchema = z.object({
  conflictIndex: z.number().int().min(0),
  judgment: z.enum(['a', 'b', 'c', 'context', 'unresolved', 'false_conflict']),
  confidence: z.number().int().min(0).max(100),
  rationale: z.string().trim().max(4000),
  evidenceUrl: z.string().max(2000).refine(value => {
    if (!value) return true
    try { return ['https:', 'http:'].includes(new URL(value).protocol) } catch { return false }
  }, 'Use an http or https evidence URL'),
}).strict()

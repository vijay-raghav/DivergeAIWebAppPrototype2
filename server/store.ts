import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises'
import path from 'node:path'
import type { ComparisonResult } from '../shared/comparison'

const root = path.resolve(process.env.DATA_DIR || '.data')
export async function saveRun(result: ComparisonResult) {
  await mkdir(root, { recursive: true, mode: 0o700 })
  await writeFile(path.join(root, `${result.runId}.json`), JSON.stringify(result, null, 2), { flag: 'wx', mode: 0o600 })
}
export async function readRun(id: string): Promise<ComparisonResult> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid run ID')
  return JSON.parse(await readFile(path.join(root, `${id}.json`), 'utf8'))
}
export async function saveDecision(id: string, decision: unknown) {
  await appendFile(path.join(root, `${id}.decisions.jsonl`), JSON.stringify({ recordedAt: new Date().toISOString(), decision }) + '\n', { mode: 0o600 })
}

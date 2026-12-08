import { useRef, useState } from 'react'
import type { ComparisonResult } from '../../shared/comparison'

type Condition = 'baseline' | 'v1' | 'v2'
const field = 'mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm'

/** Research measurements are exported explicitly; they are not server-side telemetry. */
export function StudyDecision({ result, condition }: { result: ComparisonResult; condition: Condition }) {
  const openedAt = useRef(new Date().toISOString())
  const [judgment, setJudgment] = useState('')
  const [confidence, setConfidence] = useState(result.initialConfidence)
  const [rationale, setRationale] = useState('')
  const [verification, setVerification] = useState('none')
  const [evidence, setEvidence] = useState('')
  const [nextCheck, setNextCheck] = useState('')
  const [changeCondition, setChangeCondition] = useState('')
  const [downloaded, setDownloaded] = useState(false)
  function download() {
    const record = {
      schemaVersion: 'study-trial-1', condition, runId: result.runId,
      promptVersion: result.promptVersion, prompt: result.prompt,
      answerModels: result.responses.map(r => r.modelId), comparatorModel: result.comparatorModelId,
      initialJudgment: result.initialJudgment, initialConfidence: result.initialConfidence,
      finalJudgment: judgment, finalConfidence: confidence, rationale,
      verificationSelfReport: verification, evidenceNotes: evidence,
      nextCheck, wouldChangeMyMind: changeCondition,
      formOpenedAt: openedAt.current, exportedAt: new Date().toISOString(),
      measurementNote: 'Verification is self-reported, not observed. Form timestamps are not total task time. This export does not include individual claim assessments.',
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = `divergeai-trial-${condition}-${result.runId}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setDownloaded(true)
  }
  return <section className="rounded-xl border border-zinc-300 bg-white p-5">
    <h3 className="text-lg font-semibold">Your overall decision</h3>
    <p className="mt-1 text-sm text-zinc-600">You make the decision. This form records your judgment; the AI will not make a final ruling.</p>
    <form onSubmit={e => { e.preventDefault(); download() }} onChange={() => setDownloaded(false)} className="mt-4 space-y-4">
      <label className="block text-sm">What would you do now?<textarea required maxLength={4000} value={judgment} onChange={e => setJudgment(e.target.value)} rows={2} className={field} /></label>
      <label className="block text-sm">Confidence in your decision: {confidence}%<input aria-label="Final confidence" type="range" min={0} max={100} value={confidence} onChange={e => setConfidence(Number(e.target.value))} className="mt-2 block w-full accent-zinc-900" /></label>
      <label className="block text-sm">What informed your decision?<textarea required maxLength={4000} value={rationale} onChange={e => setRationale(e.target.value)} rows={2} className={field} /></label>
      <label className="block text-sm">What did you actually check?<select value={verification} onChange={e => setVerification(e.target.value)} className={field}><option value="none">No external source or test</option><option value="source">Read an external source</option><option value="test">Ran a test</option><option value="both">Read a source and ran a test</option></select></label>
      <label className="block text-sm">Source passage, URL, or test result (optional)<textarea maxLength={4000} value={evidence} onChange={e => setEvidence(e.target.value)} rows={2} className={field} /></label>
      {condition === 'v2' && <div className="space-y-4 rounded-lg bg-sky-50 p-4"><h4 className="font-medium">What remains unresolved?</h4><label className="block text-sm">The next check that matters most<input maxLength={2000} value={nextCheck} onChange={e => setNextCheck(e.target.value)} className={field} /></label><label className="block text-sm">What finding would change your decision?<input maxLength={2000} value={changeCondition} onChange={e => setChangeCondition(e.target.value)} className={field} /></label></div>}
      <p className="text-xs text-zinc-500">This form stays in this page until you download it. Download before leaving; entries are not saved to the server. Share the file with your researcher as agreed.</p>
      <button className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white">Download study response</button>
      <p role="status" className="text-sm text-zinc-600">{downloaded ? 'Download requested. Keep the file with your study records.' : ''}</p>
    </form>
  </section>
}

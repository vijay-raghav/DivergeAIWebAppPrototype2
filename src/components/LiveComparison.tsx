import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Loader2, Search, Download, Check, AlertCircle } from 'lucide-react'
import { StudyDecision } from './StudyDecision'
import { SCENARIOS } from '../data'
import type { Analysis, ComparisonResult, ProgressEvent } from '../../shared/comparison'

type ModelOption = { id: string; name: string; provider: string; kind: string; comparator: boolean }
type Health = { models: ModelOption[]; modelC: string; configured: boolean; missing: string[]; region: string; modelA: string; modelB: string; comparator: string; note: string }
const inputClass = 'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-600 focus:ring-2 focus:ring-zinc-200'
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-40'

async function jsonResponse(response: Response) {
  const data = await response.json().catch(() => ({ error: 'API unavailable. Start the backend with npm run server.' }))
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

export function LiveComparison({ condition = 'v2' }: { condition?: 'baseline' | 'v2' }) {
  const isV2 = condition === 'v2'
  const [health, setHealth] = useState<Health | null>(null)
  const [setupError, setSetupError] = useState('')
  const [answerCount, setAnswerCount] = useState(3)
  const [answerModels, setAnswerModels] = useState<string[]>([])
  const [comparatorModel, setComparatorModel] = useState('')
  const selectionValid = answerModels.slice(0, answerCount).length === answerCount && new Set(answerModels.slice(0, answerCount)).size === answerCount && !!comparatorModel
  const [prompt, setPrompt] = useState(SCENARIOS[0].prompt.replaceAll('`', ''))
  const [initialJudgment, setInitialJudgment] = useState('')
  const [initialConfidence, setInitialConfidence] = useState(50)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<ComparisonResult | null>(null)
  const [view, setView] = useState<'claims' | 'raw'>('claims')
  const [replay, setReplay] = useState(false)
  const [replayId, setReplayId] = useState('')
  const request = useRef<AbortController | null>(null)
  const revision = useRef(0)

  async function checkHealth() {
    setSetupError('')
    try {
      const config: Health = await jsonResponse(await fetch('/api/health'))
      setHealth(config)
      setAnswerModels(current => current.length ? current : [config.modelA, config.modelB, config.modelC])
      setComparatorModel(current => current || config.comparator)
    }
    catch (e) { setHealth(null); setSetupError(e instanceof Error ? e.message : 'Could not reach backend.') }
  }
  useEffect(() => {
    void checkHealth()
    return () => { revision.current++; request.current?.abort() }
  }, [])

  function cancel() {
    revision.current++
    request.current?.abort()
    setBusy(false)
    setProgress('Cancelled. No comparison labels were accepted.')
  }

  async function run() {
    if (!selectionValid || busy) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const current = ++revision.current
    setBusy(true); setError(''); setResult(null); setReplay(false); setProgress('Connecting to Bedrock…')
    try {
      const response = await fetch('/api/compare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ prompt, initialJudgment, initialConfidence, answerModels: answerModels.slice(0, answerCount), comparatorModel }),
      })
      if (!response.ok) { await jsonResponse(response); return }
      if (!response.body) throw new Error('The server did not return a response stream.')
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let completed = false
      const receive = (line: string) => {
        if (!line.trim() || current !== revision.current) return
        const event: ProgressEvent = JSON.parse(line)
        if (event.type === 'progress') setProgress(event.message)
        if (event.type === 'error') throw new Error(event.message)
        if (event.type === 'result') { completed = true; setResult(event.result); setProgress('Comparison saved on the server.'); setView('claims') }
      }
      while (true) {
        const { value, done } = await reader.read()
        buffer += decoder.decode(value, { stream: !done })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        lines.forEach(receive)
        if (done) { receive(buffer); break }
      }
      if (!completed && current === revision.current) throw new Error('Connection ended before the comparison completed. Please retry.')
    } catch (e) {
      controller.abort()
      if (current === revision.current) setError(e instanceof Error ? e.message : 'Comparison failed.')
    } finally { if (current === revision.current) setBusy(false) }
  }

  async function loadReplay() {
    if (busy) return
    setError('')
    try {
      const data: ComparisonResult = await jsonResponse(await fetch(`/api/runs/${encodeURIComponent(replayId.trim())}`))
      setResult(data); setReplay(true); setView('claims'); setProgress('Saved run loaded. No model calls were made.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load run.') }
  }

  function download() {
    if (!result) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `divergeai-${result.runId}.json`; anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <main className="min-h-screen bg-[#f7f7f5] px-5 py-10 text-zinc-900 sm:px-8">
    <div className="mx-auto max-w-[1180px] space-y-7">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">Live inference · Amazon Bedrock</p>
        <h1 className="mt-2 font-serif text-4xl">{isV2 ? 'Compare. Question. Decide.' : 'Compare the original answers'}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">Read answers generated separately by up to three models. Agreement does not establish correctness.</p>
      </header>

      {(setupError || (health && !health.configured)) && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">The comparison service is temporarily unavailable. Please try again shortly or contact the study host. <button onClick={checkHealth} className="ml-2 font-medium underline">Retry</button></p>}

      {isV2 && <aside className="rounded-xl border border-sky-200 bg-sky-50 p-5 text-sm text-sky-950"><h2 className="font-semibold">What this comparison does</h2><p className="mt-2">The comparator organizes claims across answers. It can mislabel differences and miss errors, including errors every model shares. It does not check external sources or choose for you.</p><p className="mt-2">1. Compare the claims. 2. Check the claim that matters to your decision. 3. Record your own conclusion.</p></aside>}
      <form onSubmit={e => { e.preventDefault(); void run() }} className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <p className="mb-2 text-xs text-zinc-500">Example questions · selecting one replaces your question; it does not change model instructions.</p><div className="mb-4 flex flex-wrap gap-2">{SCENARIOS.map(s => <button key={s.id} type="button" disabled={busy} onClick={() => { setPrompt(s.prompt.replaceAll('`', '')); setInitialJudgment(''); setInitialConfidence(50) }} className="rounded-full border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-100 disabled:opacity-40">{s.persona}</button>)}</div>
        {health?.models && <fieldset disabled={busy} className="mb-6 space-y-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><legend className="text-sm font-semibold">Choose your model panel</legend><div className="flex gap-1 rounded-lg border border-zinc-200 bg-white p-1">{[2, 3].map(count => <button type="button" key={count} aria-pressed={answerCount === count} onClick={() => setAnswerCount(count)} className={`rounded-md px-3 py-1.5 text-xs ${answerCount === count ? 'bg-zinc-900 text-white' : 'text-zinc-600'}`}>{count} answers</button>)}</div></div>
          <div className="grid gap-3 md:grid-cols-3">{Array.from({length: answerCount}, (_, index) => <label key={index} className="text-xs font-medium text-zinc-600">Answerer {String.fromCharCode(65 + index)}<select value={answerModels[index] || ''} onChange={event => setAnswerModels(current => { const next = [...current]; next[index] = event.target.value; return next })} className={`${inputClass} mt-1`}>
            <option value="" disabled>Select a model</option>{['Amazon', 'Mistral', 'Meta'].map(provider => <optgroup label={provider} key={provider}>{health.models.filter(model => model.provider === provider).map(model => <option key={model.id} value={model.id} disabled={answerModels.slice(0, answerCount).some((id, i) => i !== index && id === model.id)}>{model.name} · {model.kind}</option>)}</optgroup>)}
          </select></label>)}</div>
          {isV2 && <label className="block max-w-lg text-xs font-medium text-zinc-600">Comparator<select value={comparatorModel} onChange={event => setComparatorModel(event.target.value)} className={`${inputClass} mt-1`}>{health.models.filter(model => model.comparator).map(model => <option value={model.id} key={model.id}>{model.name} · {model.provider}</option>)}</select></label>}
          {isV2 && <p className="text-xs leading-relaxed text-zinc-500">Catalog: {health.region}. Account access and quotas are checked when invoked. Comparator choices support native structured output. Selecting an answerer as comparator is allowed; it may favor its own answer.</p>}
          {!selectionValid && <p className="text-xs text-amber-800">Choose distinct answering models and a comparator.</p>}
        </fieldset>}
        <label htmlFor="live-prompt" className="text-sm font-medium">Your question</label>
        <textarea id="live-prompt" required maxLength={8000} value={prompt} disabled={busy} onChange={e => setPrompt(e.target.value)} rows={3} className={`${inputClass} mt-2 text-base`} />
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_230px]">
          <label className="text-sm text-zinc-600">Your initial judgment <span className="text-zinc-400">(optional)</span><input value={initialJudgment} maxLength={2000} disabled={busy} onChange={e => setInitialJudgment(e.target.value)} placeholder="What do you think before seeing the answers?" className={`${inputClass} mt-1`} /></label>
          <label className="text-sm text-zinc-600">Initial confidence: {initialConfidence}%<input aria-label="Initial confidence" type="range" min={0} max={100} value={initialConfidence} disabled={busy} onChange={e => setInitialConfidence(Number(e.target.value))} className="mt-3 w-full accent-zinc-900" /></label>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-lg text-xs text-zinc-500">Your question is sent to AWS. Responses and judgments are saved on this server for replay. Agreement is not independent verification.</p>
          {busy ? <button type="button" onClick={cancel} className={buttonClass}>Cancel</button> : <button type="submit" disabled={!health?.configured || !prompt.trim() || !selectionValid} className={buttonClass}>Compare answers <ArrowRight className="size-4" /></button>}
        </div>
      </form>

      <div role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-zinc-600">{busy && <Loader2 className="size-4 animate-spin" />}{progress}</div>
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}

      {result && <section key={`${result.runId}-${replay}`} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3">
          <div><h2 className="font-serif text-2xl">{replay ? 'Saved comparison' : 'Comparison results'}</h2><p className="mt-1 max-w-3xl text-sm text-zinc-600">{result.prompt}</p><p className="mt-2 text-xs text-zinc-500">{result.responses.map(r => `${r.id.toUpperCase()}: ${health?.models?.find(m => m.id === r.modelId)?.name || r.modelId}`).join(" · ")} · Comparator: {health?.models?.find(m => m.id === result.comparatorModelId)?.name || result.comparatorModelId}</p></div>
          <div className="flex gap-2">
            {isV2 && <button aria-pressed={view === 'claims'} onClick={() => setView('claims')} className={`rounded-md px-3 py-2 text-sm ${view === 'claims' ? 'bg-zinc-900 text-white' : 'bg-white'}`}>Claim comparison</button>}
            <button aria-pressed={!isV2 || view === 'raw'} onClick={() => setView('raw')} className={`rounded-md px-3 py-2 text-sm ${view === 'raw' ? 'bg-zinc-900 text-white' : 'bg-white'}`}>Original answers</button>
          </div>
        </div>
        {isV2 && result.comparisonError && <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-4 text-sm text-amber-900"><AlertCircle className="size-4 shrink-0" />{result.comparisonError}</p>}
        {isV2 && view === 'claims' && result.analysis && <>
          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <h3 className="font-semibold">Shared claims <span className="font-normal text-zinc-500">· Not independently verified</span></h3>
            {!result.analysis.sharedClaims.length && <p className="mt-3 text-sm text-zinc-500">No shared claims were identified.</p>}
            {result.analysis.sharedClaims.map((claim, i) => <details key={i} className="mt-3 rounded-lg bg-zinc-50 p-3 text-sm"><summary className="cursor-pointer">{claim.claim}</summary><Quotes evidence={claim.evidence} /></details>)}
          </section>
          <div className="flex items-center justify-between"><h3 className="font-semibold">Differences to examine ({result.analysis.conflicts.length})</h3><span className="text-xs text-zinc-500">Labels are generated by an LLM and may be wrong.</span></div>
          {!result.analysis.conflicts.length && <p className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">No substantive disagreements were identified. This does not establish that any answer is correct.</p>}
          {result.analysis.conflicts.map((conflict, i) => <LiveConflict key={i} conflict={conflict} index={i} runId={result.runId} replay={replay} responseIds={result.responses.map(r => r.id)} />)}
        </>}
        {(!isV2 || view === 'raw' || !result.analysis) && <div className="grid gap-4 lg:grid-cols-3">{result.responses.map(response => <article key={response.id} className="rounded-xl border border-zinc-200 bg-white p-5">
          <h3 className="font-semibold">Model {response.id.toUpperCase()}</h3><p className="mt-1 break-all font-mono text-xs text-zinc-500">{response.modelId}</p>
          {response.status === 'error' ? <p className="mt-4 text-sm text-rose-700">{response.error}</p> : <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7">{response.text}</p>}
        </article>)}</div>}
        <StudyDecision key={result.runId} result={result} condition={condition} />
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500"><span>Run: <code>{result.runId}</code> · {new Date(result.createdAt).toLocaleString()}</span><button onClick={download} className="inline-flex items-center gap-1"><Download className="size-3" /> Export run JSON</button></div>
      </section>}

      <details className="rounded-xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600"><summary className="cursor-pointer">Replay a saved run without inference</summary><div className="mt-3 flex flex-wrap gap-2"><input aria-label="Saved run ID" value={replayId} onChange={e => setReplayId(e.target.value)} placeholder="Paste a saved run ID" className={`${inputClass} max-w-md`} /><button onClick={loadReplay} disabled={busy || !replayId.trim()} className={buttonClass}>Load run</button></div><p className="mt-2 text-xs">Replay shows frozen responses. Individual claim assessments are read-only in replay mode. You can download a new overall study response.</p></details>
    </div>
  </main>
}

function Quotes({ evidence }: { evidence: Analysis['sharedClaims'][number]['evidence'] }) {
  return <div className="mt-3 grid gap-3 md:grid-cols-2">{evidence.map((e, i) => <blockquote key={i} className="rounded-lg border border-zinc-200 bg-white p-3"><p className="mb-2 font-mono text-xs text-zinc-500">MODEL {e.responseId.toUpperCase()}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{e.exactQuote}</p></blockquote>)}</div>
}

function LiveConflict({ conflict, index, runId, replay, responseIds }: { responseIds: string[]; conflict: Analysis['conflicts'][number]; index: number; runId: string; replay: boolean }) {
  const [judgment, setJudgment] = useState('unresolved')
  const [confidence, setConfidence] = useState(50)
  const [rationale, setRationale] = useState('')
  const [evidenceUrl, setEvidenceUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState(false)
  function changed() { setSaved(false); setMessage('') }
  async function save() {
    setSaving(true); setMessage('')
    try {
      await jsonResponse(await fetch(`/api/runs/${runId}/decisions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conflictIndex: index, judgment, confidence, rationale, evidenceUrl }) }))
      setSaved(true); setMessage('Decision recorded. This records your judgment, not a verified truth label.')
    } catch (e) { setSaved(false); setMessage(e instanceof Error ? e.message : 'Could not save decision.') }
    finally { setSaving(false) }
  }
  return <article className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
    <div className="border-l-4 border-indigo-400 p-5">
      <span className="rounded bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-800">Proposed label: {conflict.type.replaceAll('_', ' ')}</span>
      <h4 className="mt-3 text-lg font-semibold">{conflict.claim}</h4>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600">{conflict.explanation}</p>
      <details className="mt-4"><summary className="cursor-pointer text-sm font-medium text-zinc-700">Inspect exact response excerpts</summary><Quotes evidence={conflict.evidence} /></details>
      {conflict.clarificationQuestion && <p className="mt-4 rounded-lg bg-sky-50 p-3 text-sm text-sky-900"><strong>Clarify the context: </strong>{conflict.clarificationQuestion}</p>}
      <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4"><p className="flex items-center gap-2 text-sm font-semibold"><Search className="size-4" /> How you could check this</p><p className="mt-2 text-sm text-zinc-600">{conflict.suggestedCheck}</p><p className="mt-2 text-xs text-zinc-400">NOT YET VERIFIED · This is a proposed check. No external source has been retrieved and no test has been run.</p></div>
    </div>
    {!replay && <details className="border-t border-zinc-100"><summary className="cursor-pointer p-5 text-sm font-medium">Optional: assess or correct this individual claim</summary><form onSubmit={e => { e.preventDefault(); void save() }} className="space-y-3 border-t border-zinc-100 bg-zinc-50/70 p-5">
      <h5 className="text-sm font-medium">Your assessment of this claim · the AI will not decide afterward</h5>
      <fieldset disabled={saving} className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2"><label className="text-xs text-zinc-600">Conclusion<select value={judgment} onChange={e => { changed(); setJudgment(e.target.value) }} className={`${inputClass} mt-1`}><option value="unresolved">Still unresolved</option><option value="a">Prefer model A's claim</option><option value="b">Prefer model B's claim</option>{responseIds.includes("c") && <option value="c">Prefer model C's claim</option>}<option value="context">Depends on context / both may apply</option><option value="false_conflict">This is not a substantive conflict</option></select></label>
          <label className="text-xs text-zinc-600">Confidence: {confidence}%<input aria-label={`Confidence for conflict ${index + 1}`} type="range" min={0} max={100} value={confidence} onChange={e => { changed(); setConfidence(Number(e.target.value)) }} className="mt-4 w-full accent-zinc-900" /></label></div>
        <label className="block text-xs text-zinc-600">Evidence URL (optional)<input type="url" maxLength={2000} value={evidenceUrl} onChange={e => { changed(); setEvidenceUrl(e.target.value) }} placeholder="https://docs.example.org/relevant-page" className={`${inputClass} mt-1`} /></label>
        <label className="block text-xs text-zinc-600">What informed your decision?<textarea rows={2} maxLength={4000} value={rationale} onChange={e => { changed(); setRationale(e.target.value) }} placeholder="Source passage, test result, missing information, or reason for leaving this unresolved…" className={`${inputClass} mt-1`} /></label>
        <button disabled={saving || saved} className={buttonClass}>{saving ? <Loader2 className="size-4 animate-spin" /> : saved ? <Check className="size-4" /> : null}{saved ? 'Recorded' : 'Record decision'}</button>
      </fieldset>
      <p role="status" className="text-xs text-zinc-600">{message}</p>
    </form></details>}
  </article>
}

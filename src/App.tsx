import {
  ArrowRight,
  BriefcaseBusiness,
  CircleCheck,
  Code2,
  FileStack,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BaselineView } from './components/BaselineView'
import { ConflictCard, type Decision } from './components/ConflictCard'
import { RichText } from './components/RichText'
import { MODELS, MODEL_ORDER, SCENARIOS, type Scenario } from './data'
import { LiveComparison } from './components/LiveComparison'
import { LiveComparisonV1 } from './components/LiveComparisonV1'

type View = 'ours' | 'baseline'

const PERSONA_ICONS: Record<string, LucideIcon> = { swe: Code2, pm: BriefcaseBusiness, student: GraduationCap }
const LOAD_MS = 600

export default function App() {
  const params = new URLSearchParams(window.location.search)
  const version = params.get('version') || 'v1'
  const study = params.get('study') === '1'
  const [mode, setMode] = useState<'live' | 'demo'>('live')
  return <>
    {!study && <nav aria-label="Application mode" className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-white px-6 py-2 text-sm">
      <span className="text-zinc-500">DivergeAI · Research prototype</span>
      <div className="flex flex-wrap gap-2">
        {['baseline', 'v1', 'v2'].map(value => <a key={value} href={`?version=${value}`} aria-current={version === value ? 'page' : undefined} className={`rounded-md px-3 py-1.5 ${version === value ? 'bg-indigo-100 text-indigo-900' : 'text-zinc-600'}`}>{value === 'baseline' ? 'Baseline' : value.toUpperCase()}</a>)}
        <button aria-pressed={mode === 'live'} onClick={() => setMode('live')} className={`rounded-md px-3 py-1.5 ${mode === 'live' ? 'bg-zinc-900 text-white' : 'text-zinc-600'}`}>Live Bedrock</button>
        <button aria-pressed={mode === 'demo'} onClick={() => setMode('demo')} className={`rounded-md px-3 py-1.5 ${mode === 'demo' ? 'bg-zinc-900 text-white' : 'text-zinc-600'}`}>Scripted demo</button>
      </div>
    </nav>}
    {mode === 'live' ? (version === 'baseline' ? <LiveComparison condition="baseline" /> : version === 'v2' ? <LiveComparison condition="v2" /> : <LiveComparisonV1 />) : <><p className="bg-amber-50 px-6 py-2 text-sm text-amber-900">Scripted demo: responses and metrics are illustrative. Editing the prompt does not change these results.</p><PrototypeApp /></>}
  </>
}

function PrototypeApp() {
  const [scenario, setScenario] = useState<Scenario>(SCENARIOS[0])
  const [prompt, setPrompt] = useState(SCENARIOS[0].prompt)
  const [loading, setLoading] = useState(false)
  const [hasRun, setHasRun] = useState(false)
  const [view, setView] = useState<View>('ours')
  const criticMode = true
  const [hideMinor, setHideMinor] = useState(false)
  const [decisions, setDecisions] = useState<Record<string, Decision>>({})
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const timer = useRef<number | undefined>(undefined)

  const run = useCallback(() => {
    window.clearTimeout(timer.current)
    setHasRun(true)
    setLoading(true)
    timer.current = window.setTimeout(() => {
      setDecisions({})
      setExpanded({})
      setLoading(false)
    }, LOAD_MS)
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const selectScenario = (s: Scenario) => {
    window.clearTimeout(timer.current)
    setLoading(false)
    setHasRun(false)
    setScenario(s)
    setPrompt(s.prompt)
  }

  const surfaced = scenario.conflicts
  const substantive = surfaced.filter((c) => c.type !== 'scope')
  const visible = surfaced.filter((c) => !(hideMinor && c.type === 'scope'))

  return (
    <div className="min-h-screen bg-[#f7f7f5] text-zinc-900 antialiased">
      <Header />

      <main className="mx-auto max-w-[1180px] px-5 pb-24 sm:px-8">
        {/* Prompt */}
        <section className="pt-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400">Preset Persona Scenarios</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SCENARIOS.map((s) => {
              const Icon = PERSONA_ICONS[s.id]
              const active = s.id === scenario.id
              return (
                <button
                  key={s.id}
                  onClick={() => selectScenario(s)}
                  aria-pressed={active}
                  className={`group inline-flex items-center gap-2.5 rounded-full border py-1.5 pr-4 pl-1.5 text-left transition ${
                    active
                      ? 'border-zinc-900 bg-zinc-900 text-white shadow-sm'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  <span className={`flex size-7 items-center justify-center rounded-full ${active ? 'bg-white/15' : 'bg-zinc-100 text-zinc-500'}`}>
                    <Icon className="size-3.5" />
                  </span>
                  <span className="text-[13px] leading-tight">
                    <span className={`font-mono text-[10.5px] ${active ? 'text-white/60' : 'text-zinc-400'}`}>S{s.index} </span>
                    <span className="font-semibold">{s.persona}</span>
                    <span className={active ? 'text-white/70' : 'text-zinc-500'}> · {s.focus}</span>
                  </span>
                </button>
              )
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              run()
            }}
            className="mt-4 rounded-2xl border border-zinc-200 bg-white p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] transition focus-within:border-zinc-400"
          >
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run()
              }}
              rows={2}
              aria-label="Prompt"
              className="block w-full resize-none bg-transparent px-3 pt-2.5 pb-1 text-[16px] leading-relaxed text-zinc-900 outline-none placeholder:text-zinc-400"
              placeholder="Ask a question to compare across three models…"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-1 pb-0.5">
              <div className="flex items-center gap-1.5">
                {MODEL_ORDER.map((id) => (
                  <span key={id} className="inline-flex items-center gap-1.5 rounded-md bg-zinc-50 px-2 py-1 text-[11.5px] text-zinc-500">
                    <span className={`size-1.5 rounded-full ${MODELS[id].dot}`} />
                    {MODELS[id].short}
                  </span>
                ))}
                <span className="ml-1 hidden font-mono text-[11px] text-zinc-400 sm:inline">⌘↵ to run</span>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-[13.5px] font-medium text-white shadow-sm transition hover:bg-zinc-700 disabled:opacity-70"
              >
                {loading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                Run 3-Model Comparison
                <ArrowRight className="size-4 opacity-60" />
              </button>
            </div>
          </form>
        </section>

        {/* Results toolbar */}
        {hasRun && (
        <section className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400">Results · Scenario {scenario.index}</p>
              <h2 className="mt-1 font-serif text-[26px] leading-tight tracking-[-0.01em] text-zinc-900">
                {view === 'ours' ? 'What the models actually disagree on' : 'Everything the models said'}
              </h2>
            </div>
            <Segmented view={view} onChange={setView} />
          </div>

          <div className="pt-6">
            {loading ? (
              <LoadingState />
            ) : view === 'baseline' ? (
              <BaselineView scenario={scenario} criticMode={criticMode} />
            ) : (
              <div key={scenario.id} className="animate-[fadeIn_.35s_ease-out] space-y-6">
                {/* A: status bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {MODEL_ORDER.map((id) => {
                      const m = MODELS[id]
                      const isCritic = id === 'gemini' && criticMode
                      const role = m.role
                      return (
                        <span
                          key={id}
                          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12.5px] ${
                            isCritic ? 'border-indigo-200 bg-indigo-50 text-indigo-900' : 'border-zinc-200 bg-white text-zinc-800'
                          }`}
                        >
                          <span className={`size-2 rounded-full ${m.dot}`} />
                          <span className="font-medium">{m.name}</span>
                          <span className={isCritic ? 'text-indigo-600' : 'text-zinc-500'}>({role})</span>
                        </span>
                      )
                    })}
                  </div>
                  <span className="inline-flex items-center gap-2 rounded-full bg-zinc-900 px-3.5 py-1 font-mono text-[11.5px] text-zinc-100">
                    <Layers className="size-3.5 text-zinc-400" />
                    {scenario.claims} Atomic Claims
                    <span className="text-zinc-500">•</span>
                    {scenario.filtered}% {scenario.filteredLabel}
                    <span className="text-zinc-500">•</span>
                    <span className="text-rose-300">
                      {substantive.length} Conflict{substantive.length === 1 ? '' : 's'}
                    </span>
                  </span>
                </div>

                {/* B: consensus */}
                <div className="rounded-xl border border-emerald-200/80 bg-gradient-to-b from-emerald-50/70 to-white px-6 py-5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="flex size-6 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <CircleCheck className="size-3.5" strokeWidth={2.5} />
                    </span>
                    <h3 className="text-[14px] font-semibold text-emerald-950">Settled Consensus (All 3 Models Agree)</h3>
                    <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-wide text-emerald-800">
                      High Confidence
                    </span>
                  </div>
                  <p className="mt-3 max-w-4xl font-serif text-[18px] leading-[1.6] text-zinc-800">
                    <RichText text={scenario.consensus} />
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11.5px] text-emerald-800/70">Entailed claims:</span>
                    {scenario.consensusSupport.map((c) => (
                      <span key={c} className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[11.5px] text-emerald-900">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                {/* C: conflicts */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-[15px] font-semibold text-zinc-900">
                      Substantive Disagreements{' '}
                      <span className="font-normal text-zinc-500">({substantive.length} Flagged for Review)</span>
                    </h3>
                    <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[12.5px] text-zinc-600">
                      <input
                        type="checkbox"
                        checked={hideMinor}
                        onChange={(e) => setHideMinor(e.target.checked)}
                        className="size-3.5 cursor-pointer rounded border-zinc-300 accent-zinc-900"
                      />
                      Hide minor scope/detail additions
                    </label>
                  </div>

                  <div className="mt-4 space-y-4">
                    {visible.map((c, i) => (
                      <ConflictCard
                        key={c.id}
                        conflict={c}
                        index={i}
                        criticMode={criticMode}
                        expanded={!!expanded[c.id]}
                        decision={decisions[c.id] ?? 'open'}
                        onToggle={() => setExpanded((e) => ({ ...e, [c.id]: !e[c.id] }))}
                        onDecide={(d) => {
                          setDecisions((s) => ({ ...s, [c.id]: d }))
                          if (d === 'dismissed') setExpanded((e) => ({ ...e, [c.id]: false }))
                        }}
                      />
                    ))}
                    {hideMinor && surfaced.some((c) => c.type === 'scope') && (
                      <p className="px-1 text-[12.5px] text-zinc-400">
                        {surfaced.filter((c) => c.type === 'scope').length} non-conflicting scope addition hidden.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
        )}
      </main>

    </div>
  )
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1180px] items-center gap-3 px-5 py-3.5 sm:px-8">
        <Logo />
        <h1 className="text-[17px] font-semibold tracking-[-0.02em]">
          DivergeAI
          <span className="ml-2 hidden font-serif text-[15px] font-normal italic text-zinc-500 md:inline">Disagreement as the Interface</span>
        </h1>
      </div>
    </header>
  )
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#18181b" />
      <path d="M9 16h5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M14 16c3 0 4-6 9-6M14 16c3 0 4 6 9 6" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="23" cy="10" r="2" fill="#f43f5e" />
      <circle cx="23" cy="22" r="2" fill="#818cf8" />
    </svg>
  )
}

function Segmented({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const opts: { id: View; label: string; tag: string; icon: LucideIcon }[] = [
    { id: 'ours', label: 'Disagreement UI', tag: 'Ours', icon: FileStack },
    { id: 'baseline', label: 'Raw 3-Model Wall of Text', tag: 'Baseline', icon: FileText },
  ]
  return (
    <div role="tablist" className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5">
      {opts.map((o) => {
        const active = view === o.id
        const Icon = o.icon
        return (
          <button
            key={o.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.id)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition ${
              active ? 'bg-white text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.08)]' : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            <Icon className="size-3.5" />
            {o.label}
            <span className={`font-normal ${active ? 'text-zinc-400' : 'text-zinc-400/80'}`}>({o.tag})</span>
          </button>
        )
      })}
    </div>
  )
}

function LoadingState() {
  const steps = ['Querying 3 models', 'Extracting atomic claims', 'Pairwise NLI check', 'Filtering verbosity']
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="flex items-center gap-3 text-[13px] text-zinc-600">
        <Loader2 className="size-4 animate-spin text-zinc-900" />
        <span className="font-medium text-zinc-900">Extracting Atomic Claims & Running NLI Check...</span>
        <span className="hidden gap-3 font-mono text-[11px] text-zinc-400 md:flex">
          {steps.map((s, i) => (
            <span key={s} className="animate-[stepIn_.6s_ease-out_both]" style={{ animationDelay: `${i * 120}ms` }}>
              {i > 0 && '→ '}
              {s}
            </span>
          ))}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {[180, 150, 230, 300].map((w, i) => (
          <div key={i} className="skeleton h-7 rounded-full" style={{ width: w }} />
        ))}
      </div>
      <div className="rounded-xl border border-zinc-200 bg-white p-6">
        <div className="skeleton h-4 w-64 rounded" />
        <div className="skeleton mt-4 h-4 w-full rounded" />
        <div className="skeleton mt-2 h-4 w-5/6 rounded" />
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="rounded-xl border border-zinc-200 bg-white p-6">
          <div className="skeleton h-5 w-40 rounded" />
          <div className="skeleton mt-4 h-5 w-2/3 rounded" />
          <div className="skeleton mt-3 h-4 w-11/12 rounded" />
          <div className="mt-5 flex gap-2">
            <div className="skeleton h-8 w-32 rounded-md" />
            <div className="skeleton h-8 w-28 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  )
}

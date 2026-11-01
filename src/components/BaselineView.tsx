import { AlertTriangle } from 'lucide-react'
import { MODELS, MODEL_ORDER, type Scenario } from '../data'
import { RichText } from './RichText'

export function wordCount(paras: string[]) {
  return paras.join(' ').split(/\s+/).filter(Boolean).length
}

export function BaselineView({ scenario, criticMode }: { scenario: Scenario; criticMode: boolean }) {
  const total = MODEL_ORDER.reduce((n, id) => n + wordCount(scenario.raw[id]), 0)
  const minutes = Math.max(1, Math.round(total / 230))

  return (
    <div className="animate-[fadeIn_.3s_ease-out]">
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-[13px] text-amber-900">
        <AlertTriangle className="size-4 shrink-0 text-amber-600" />
        <span>
          <b className="font-semibold">Baseline:</b> 3 unprocessed responses
        </span>
        <span className="font-mono text-[12px]">{total.toLocaleString()} words</span>
        <span className="font-mono text-[12px]">~{minutes} min read</span>
        <span className="font-mono text-[12px]">0 conflicts surfaced — find them yourself</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {MODEL_ORDER.map((id) => {
          const m = MODELS[id]
          return (
            <section key={id} className="flex flex-col rounded-xl border border-zinc-200 bg-white">
              <header className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className={`size-2 rounded-full ${m.dot}`} />
                  <span className="text-[13px] font-semibold text-zinc-900">{m.name}</span>
                </div>
                <span className="font-mono text-[11px] text-zinc-400">{wordCount(scenario.raw[id])} words</span>
              </header>
              <div className="max-h-[560px] space-y-3 overflow-y-auto px-4 py-4 text-[13.5px] leading-[1.7] text-zinc-700">
                {scenario.raw[id].map((p, i) => (
                  <p key={i}>
                    <RichText text={id === 'gemini' && !criticMode ? p.replace(/^I've been assigned to stress-test this plan, so /, 'Let me think about this. ') : p} showHighlights={false} />
                  </p>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

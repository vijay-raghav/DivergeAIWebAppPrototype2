import { ChevronDown, CirclePlus, ShieldHalf, EyeOff, Scale, ShieldAlert, Swords, Undo2, Users, type LucideIcon } from 'lucide-react'
import { MODELS, MODEL_ORDER, type Conflict, type ConflictType } from '../data'
import { RichText, type HighlightTone } from './RichText'

export type Decision = 'open' | 'majority' | 'critic' | 'dismissed'

const TYPE_META: Record<ConflictType, { label: string; icon: LucideIcon; badge: string; accent: string; tone: HighlightTone }> = {
  contradiction: {
    label: 'Direct Contradiction',
    icon: Swords,
    badge: 'bg-rose-50 text-rose-700 ring-rose-200',
    accent: 'bg-rose-500',
    tone: 'rose',
  },
  hedging: {
    label: 'Epistemic / Hedging Split',
    icon: Scale,
    badge: 'bg-sky-50 text-sky-700 ring-sky-200',
    accent: 'bg-sky-500',
    tone: 'sky',
  },
  sycophancy: {
    label: 'Sycophancy Trap Detected',
    icon: ShieldAlert,
    badge: 'bg-orange-50 text-orange-700 ring-orange-200',
    accent: 'bg-orange-500',
    tone: 'orange',
  },
  scope: {
    label: 'Scope Addition - Non-Conflicting',
    icon: CirclePlus,
    badge: 'bg-zinc-100 text-zinc-600 ring-zinc-200',
    accent: 'bg-zinc-300',
    tone: 'zinc',
  },
}

interface Props {
  conflict: Conflict
  index: number
  expanded: boolean
  decision: Decision
  criticMode: boolean
  onToggle: () => void
  onDecide: (d: Decision) => void
}

export function ConflictCard({ conflict, index, expanded, decision, criticMode, onToggle, onDecide }: Props) {
  const meta = TYPE_META[conflict.type]
  const Icon = meta.icon
  const dismissed = decision === 'dismissed'
  const resolved = decision === 'majority' || decision === 'critic'
  const isScope = conflict.type === 'scope'
  const majorityNames = conflict.majority.map((m) => MODELS[m].short).join(' + ')

  return (
    <article
      className={`group relative overflow-hidden rounded-xl border bg-white transition-all duration-300 ${
        dismissed
          ? 'border-dashed border-zinc-300 bg-zinc-50/60 opacity-60 grayscale'
          : resolved
            ? 'border-zinc-200 shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
            : 'border-zinc-200 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_16px_-8px_rgba(0,0,0,0.08)]'
      }`}
    >
      <span className={`absolute inset-y-0 left-0 w-[3px] ${meta.accent} ${dismissed ? 'opacity-40' : ''}`} />

      <div className="px-6 pt-5 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] tracking-wider text-zinc-400">C{String(index + 1).padStart(2, '0')}</span>
          <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset ${meta.badge}`}>
            <Icon className="size-3.5" strokeWidth={2.2} />
            {meta.label}
          </span>
          {resolved && (
            <span className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2 py-0.5 text-[11.5px] font-medium text-white">
              {decision === 'majority' ? <Users className="size-3" /> : <ShieldHalf className="size-3" />}
              {decision === 'majority' ? `Calibrated: Majority (${majorityNames})` : 'Calibrated: Sided with Critic'}
            </span>
          )}
          {dismissed && (
            <span className="inline-flex items-center gap-1 rounded-md bg-zinc-200 px-2 py-0.5 text-[11.5px] font-medium text-zinc-600">
              <EyeOff className="size-3" /> Dismissed
            </span>
          )}
        </div>

        <h3 className={`mt-3 text-[17px] font-semibold leading-snug tracking-[-0.01em] ${dismissed ? 'text-zinc-500 line-through decoration-zinc-300' : 'text-zinc-900'}`}>
          <RichText text={conflict.title} />
        </h3>
        {!dismissed && (
          <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-zinc-600">
            <span className="font-medium text-zinc-500">{isScope ? 'Why they differ: ' : 'Why they disagree: '}</span>
            <RichText text={conflict.summary} />
          </p>
        )}

        {!dismissed && (
          <button
            onClick={onToggle}
            aria-expanded={expanded}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[12.5px] font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-white"
          >
            <ChevronDown className={`size-3.5 transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`} />
            {expanded ? 'Hide Model Reasoning' : 'Inspect Model Reasoning'}
          </button>
        )}
      </div>

      {/* Accordion */}
      <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${expanded && !dismissed ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">
          <div className="grid gap-px border-y border-zinc-200 bg-zinc-200 md:grid-cols-3">
            {MODEL_ORDER.map((id) => {
              const model = MODELS[id]
              const q = conflict.quotes[id]
              const isCritic = id === 'gemini' && criticMode
              const empty = q.stance === 'Not mentioned'
              const inMajority = conflict.majority.includes(id) && !isScope
              return (
                <div key={id} className={`flex flex-col px-5 py-4 ${isCritic ? 'bg-indigo-50/40' : 'bg-white'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`size-2 rounded-full ${model.dot}`} />
                      <span className="text-[13px] font-semibold text-zinc-900">{model.short}</span>
                      <span className="text-[11.5px] text-zinc-500">
                        {q.framing ?? (id === 'gemini' ? (criticMode ? 'Critic' : 'Standard') : model.role)}
                      </span>
                    </div>
                    {inMajority && <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">majority</span>}
                  </div>
                  <span
                    className={`mt-2.5 self-start rounded px-1.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wide ${
                      empty ? 'bg-zinc-100 text-zinc-400' : 'bg-zinc-900/[0.04] text-zinc-600'
                    }`}
                  >
                    {q.stance}
                  </span>
                  <blockquote className={`mt-2.5 font-serif text-[15.5px] leading-[1.6] ${empty ? 'text-zinc-400 italic' : 'text-zinc-800'}`}>
                    {empty ? q.text : <>&ldquo;<RichText text={q.text} tone={meta.tone} />&rdquo;</>}
                  </blockquote>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Calibration bar */}
      <div className={`flex flex-wrap items-center justify-between gap-3 px-6 py-3 ${dismissed ? '' : 'bg-zinc-50/70 border-t border-zinc-100'} ${expanded && !dismissed ? 'border-t-0' : ''}`}>
        {decision !== 'open' && (
          <span className="text-[11.5px] font-medium uppercase tracking-wider text-zinc-400">
            {dismissed ? 'Excluded from calibration' : 'Your calibration is recorded'}
          </span>
        )}
        {decision === 'open' ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              onClick={() => onDecide('majority')}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-1.5 text-[12.5px] font-medium text-white shadow-sm transition hover:bg-zinc-700"
            >
              <Users className="size-3.5" /> Accept Majority
            </button>
            <button
              onClick={() => onDecide('critic')}
              disabled={!criticMode}
              title={criticMode ? undefined : 'Enable Adversarial Critic Mode to side with the critic'}
              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-white px-3 py-1.5 text-[12.5px] font-medium text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ShieldHalf className="size-3.5" /> Side with Critic
            </button>
            <button
              onClick={() => onDecide('dismissed')}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800"
            >
              <EyeOff className="size-3.5" /> Dismiss Conflict
            </button>
          </div>
        ) : (
          <button
            onClick={() => onDecide('open')}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800"
          >
            <Undo2 className="size-3.5" /> {dismissed ? 'Restore' : 'Undo'}
          </button>
        )}
      </div>
    </article>
  )
}

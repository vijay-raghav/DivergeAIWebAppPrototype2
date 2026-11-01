import { Fragment } from 'react'

const HL_TONE = {
  rose: 'bg-rose-100 text-rose-950 decoration-rose-400',
  sky: 'bg-sky-100 text-sky-950 decoration-sky-400',
  orange: 'bg-orange-100 text-orange-950 decoration-orange-400',
  zinc: 'bg-zinc-200/70 text-zinc-900 decoration-zinc-400',
} as const

export type HighlightTone = keyof typeof HL_TONE

function renderInline(text: string, key: string, inHighlight: boolean) {
  return text.split('`').map((part, i) => {
    if (i % 2 === 1) {
      return (
        <code
          key={`${key}-c${i}`}
          className={`rounded px-1 py-px font-mono text-[0.86em] ${inHighlight ? 'bg-white/60' : 'bg-zinc-100 text-zinc-800'}`}
        >
          {part}
        </code>
      )
    }
    return part.split('*').map((seg, j) =>
      j % 2 === 1 ? (
        <em key={`${key}-e${i}-${j}`} className="italic">
          {seg}
        </em>
      ) : (
        <Fragment key={`${key}-t${i}-${j}`}>{seg}</Fragment>
      ),
    )
  })
}

/** Renders `code`, *emphasis* and ==highlighted conflicting phrases==. */
export function RichText({ text, tone, showHighlights = true }: { text: string; tone?: HighlightTone; showHighlights?: boolean }) {
  return (
    <>
      {text.split('==').map((seg, i) =>
        i % 2 === 1 && showHighlights ? (
          <mark
            key={i}
            className={`rounded-[3px] px-0.5 underline decoration-2 underline-offset-[3px] box-decoration-clone ${HL_TONE[tone ?? 'zinc']}`}
          >
            {renderInline(seg, `h${i}`, true)}
          </mark>
        ) : (
          <Fragment key={i}>{renderInline(seg, `p${i}`, false)}</Fragment>
        ),
      )}
    </>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { useAppState } from '../state/AppState'

interface Props {
  open: boolean
  onClose(): void
}

interface Hit {
  kind: 'scene' | 'npc' | 'handout' | 'note'
  id: string
  label: string
  snippet?: string
  sceneId?: string
  jump(): void
}

/**
 * Global search modal. Opens on Ctrl/Cmd+K. Case-insensitive substring across
 * scene titles/notes/tags, NPC names/notes, handout titles/notes, and quick
 * notes. Ranks by match position (earlier = better). Max 50 results.
 */
export default function GlobalSearch({ open, onClose }: Props): React.ReactElement | null {
  const app = useAppState()
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setIdx(0)
      setTimeout(() => inputRef.current?.focus(), 10)
    }
  }, [open])

  const hits = useMemo<Hit[]>(() => {
    if (!open || !app.campaign || q.trim().length === 0) return []
    const campaign = app.campaign
    const session = app.sessionState
    const needle = q.toLowerCase()
    const out: Hit[] = []

    const snippet = (text: string | undefined): string | undefined => {
      if (!text) return undefined
      const pos = text.toLowerCase().indexOf(needle)
      if (pos < 0) return text.slice(0, 80)
      const start = Math.max(0, pos - 20)
      return (start > 0 ? '…' : '') + text.slice(start, start + 80)
    }

    for (const s of Object.values(campaign.scenes)) {
      const hay = (s.title + ' ' + (s.notes_markdown ?? '') + ' ' + (s.tags ?? []).join(' ')).toLowerCase()
      if (hay.includes(needle)) {
        out.push({
          kind: 'scene',
          id: s.id,
          label: s.title,
          snippet: snippet(s.notes_markdown),
          sceneId: s.id,
          jump: () => {
            app.setActiveScene(s.id)
            app.setView('scene')
            onClose()
          }
        })
      }
    }
    for (const n of Object.values(campaign.npcs)) {
      const hay = (
        n.name +
        ' ' +
        (n.description ?? '') +
        ' ' +
        (n.stats_markdown ?? '') +
        ' ' +
        (n.notes_markdown ?? '')
      ).toLowerCase()
      if (hay.includes(needle)) {
        out.push({
          kind: 'npc',
          id: n.id,
          label: n.name,
          snippet: n.description ?? snippet(n.notes_markdown),
          jump: () => {
            app.setView('npcs')
            onClose()
          }
        })
      }
    }
    for (const h of Object.values(campaign.handouts)) {
      const hay = (h.title + ' ' + (h.gm_notes_markdown ?? '') + ' ' + (h.reveal_markdown ?? '')).toLowerCase()
      if (hay.includes(needle)) {
        out.push({
          kind: 'handout',
          id: h.id,
          label: h.title,
          snippet: snippet(h.gm_notes_markdown),
          jump: () => {
            app.setView('handouts')
            onClose()
          }
        })
      }
    }
    if (session) {
      for (const qn of session.quick_notes) {
        if (qn.text.toLowerCase().includes(needle)) {
          const whereScene = qn.scene_id ? campaign.scenes[qn.scene_id] : undefined
          out.push({
            kind: 'note',
            id: qn.id,
            label: (whereScene ? whereScene.title + ' — ' : '') + 'quick note',
            snippet: snippet(qn.text),
            sceneId: qn.scene_id,
            jump: () => {
              if (qn.scene_id) {
                app.setActiveScene(qn.scene_id)
                app.setView('scene')
              }
              onClose()
            }
          })
        }
      }
    }
    return out.slice(0, 50)
  }, [open, q, app, onClose])

  useEffect(() => {
    if (idx >= hits.length) setIdx(Math.max(0, hits.length - 1))
  }, [hits.length, idx])

  if (!open) return null

  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIdx((i) => Math.min(hits.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIdx((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      hits[idx]?.jump()
    }
  }

  const kindColor: Record<Hit['kind'], string> = {
    scene: 'text-amber-300',
    npc: 'text-emerald-300',
    handout: 'text-sky-300',
    note: 'text-violet-300'
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-28"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKey}
          placeholder="Search scenes, NPCs, handouts, quick notes…"
          className="w-full border-b border-slate-800 bg-slate-900 px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none"
        />
        <ul className="max-h-[50vh] overflow-y-auto">
          {hits.length === 0 && q.trim() && (
            <li className="px-4 py-3 text-sm text-slate-500">No matches.</li>
          )}
          {hits.map((h, i) => (
            <li key={h.kind + h.id}>
              <button
                onMouseEnter={() => setIdx(i)}
                onClick={h.jump}
                className={
                  'block w-full px-4 py-2 text-left ' +
                  (idx === i ? 'bg-slate-800' : 'hover:bg-slate-800/50')
                }
              >
                <div className="flex items-baseline gap-2">
                  <span className={'text-[10px] uppercase ' + kindColor[h.kind]}>
                    {h.kind}
                  </span>
                  <span className="truncate text-sm text-slate-100">{h.label}</span>
                </div>
                {h.snippet && (
                  <div className="truncate text-xs text-slate-400">{h.snippet}</div>
                )}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/70 px-4 py-2 text-[10px] text-slate-500">
          <span>↑↓ navigate · ↵ open · esc close</span>
          <span>{hits.length} result{hits.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  )
}

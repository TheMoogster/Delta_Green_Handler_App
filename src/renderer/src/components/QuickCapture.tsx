import { useEffect, useRef, useState } from 'react'
import { useAppState } from '../state/AppState'

interface Props {
  open: boolean
  onClose(): void
}

/**
 * Quick-capture note modal. Opens with Ctrl/Cmd+Shift+N from anywhere. The
 * whole point is: you never have to leave the current scene to jot something
 * down. The note is stamped with the current scene id so it shows up on that
 * scene's dashboard and in search.
 */
export default function QuickCapture({ open, onClose }: Props): React.ReactElement | null {
  const app = useAppState()
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (open) {
      setText('')
      setTimeout(() => ref.current?.focus(), 10)
    }
  }, [open])

  if (!open) return null

  const save = (): void => {
    const t = text.trim()
    if (t) app.addQuickNote(t, app.sessionState?.active_scene_id)
    onClose()
  }

  const sceneTitle =
    (app.sessionState?.active_scene_id &&
      app.campaign?.scenes[app.sessionState.active_scene_id]?.title) ||
    '(no scene)'

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-28"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
          <span>
            quick note · on{' '}
            <span className="text-amber-300">{sceneTitle}</span>
          </span>
          <span>Ctrl/Cmd+Enter saves · Esc cancels</span>
        </div>
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save()
          }}
          placeholder="Jot something…"
          rows={5}
          className="w-full resize-none bg-slate-900 px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none"
        />
        <div className="flex justify-end gap-2 border-t border-slate-800 px-4 py-2">
          <button
            onClick={onClose}
            className="rounded px-3 py-1 text-sm text-slate-300 hover:bg-slate-800"
          >
            cancel
          </button>
          <button
            onClick={save}
            disabled={!text.trim()}
            className="rounded bg-amber-600 px-3 py-1 text-sm font-semibold text-slate-950 hover:bg-amber-500 disabled:opacity-50"
          >
            save
          </button>
        </div>
      </div>
    </div>
  )
}

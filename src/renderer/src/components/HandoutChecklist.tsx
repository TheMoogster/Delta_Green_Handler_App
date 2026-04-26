import { useState } from 'react'
import type { Handout } from '../../../shared/types'
import { useAppState } from '../state/AppState'
import { usePrompt } from './PromptDialog'

interface Props {
  sceneId: string
  handoutIds: string[]
  editable: boolean
}

/**
 * Per-scene handout list. Shows:
 *   - checkbox: "given to players" (session state, always editable)
 *   - open button if a file is attached (shell.openPath -> OS default viewer)
 *   - in Prep mode: remove from scene, quick-add existing handout to scene,
 *     quick-create new handout attached to this scene
 *
 * The full handout editor (GM notes, reveal-on-reread, file picker) lives in
 * HandoutManager.tsx; this view just does the essentials.
 */
export default function HandoutChecklist({
  sceneId,
  handoutIds,
  editable
}: Props): React.ReactElement {
  const app = useAppState()
  const prompt = usePrompt()
  const campaign = app.campaign!
  const session = app.sessionState!
  const [showAdd, setShowAdd] = useState(false)

  const handouts: Handout[] = handoutIds
    .map((id) => campaign.handouts[id])
    .filter((h): h is Handout => Boolean(h))

  const unused = Object.values(campaign.handouts).filter(
    (h) => !handoutIds.includes(h.id)
  )

  return (
    <div className="space-y-1">
      {handouts.length === 0 && (
        <p className="text-xs text-slate-500">No handouts linked to this scene.</p>
      )}
      {handouts.map((h) => {
        const given = Boolean(session.handouts_given[h.id])
        return (
          <div
            key={h.id}
            className="flex items-center gap-2 rounded border border-slate-800 bg-slate-900/40 px-2 py-1.5"
          >
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={given}
                onChange={() => app.toggleHandoutGiven(h.id)}
                className="h-4 w-4 accent-amber-500"
              />
              <span
                className={
                  'truncate text-sm ' +
                  (given ? 'text-slate-500 line-through' : 'text-slate-100')
                }
              >
                {h.title}
              </span>
              {h.file && (
                <span className="font-mono text-[10px] text-slate-500">· {h.file}</span>
              )}
            </label>
            {h.file && (
              <button
                onClick={() => void window.api.shell.openHandout(h.file!)}
                className="rounded bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
                title="Open in default viewer"
              >
                open
              </button>
            )}
            {editable && (
              <button
                onClick={() => app.toggleHandoutOnScene(sceneId, h.id)}
                className="rounded px-1 text-xs text-slate-500 hover:text-rose-300"
                title="Remove from scene"
              >
                ×
              </button>
            )}
          </div>
        )
      })}

      {editable && (
        <div className="pt-1">
          <button
            onClick={() => setShowAdd((v) => !v)}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-amber-200"
          >
            + link handout
          </button>

          {showAdd && (
            <div className="mt-1 flex flex-wrap gap-2 rounded border border-slate-800 bg-slate-900/40 p-2">
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    app.toggleHandoutOnScene(sceneId, e.target.value)
                    setShowAdd(false)
                    e.target.value = ''
                  }
                }}
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
              >
                <option value="">pick existing…</option>
                {unused.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.title}
                  </option>
                ))}
                {unused.length === 0 && <option disabled>(none unused)</option>}
              </select>
              <button
                onClick={async () => {
                  const title = await prompt({
                    title: 'New handout',
                    placeholder: 'Handout title',
                    okLabel: 'Create & link'
                  })
                  if (title?.trim()) {
                    const id = app.addHandout(title.trim())
                    app.toggleHandoutOnScene(sceneId, id)
                    setShowAdd(false)
                  }
                }}
                className="rounded bg-slate-700 px-2 py-1 text-xs text-slate-100 hover:bg-slate-600"
              >
                + new handout
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

import { useState } from 'react'
import { useAppState } from '../state/AppState'
import { usePrompt } from './PromptDialog'

/**
 * Act/Scene navigator. Visible only when viewing a campaign scene screen.
 *
 * Prep: shows "+ act", "+ scene", rename inline, delete.
 * Session: compact, read-only except for "set active scene" which we allow
 * in both modes (changing active scene is a play-time action).
 */
export default function Sidebar(): React.ReactElement {
  const app = useAppState()
  const prompt = usePrompt()
  const [tagFilter, setTagFilter] = useState<string>('')

  if (!app.campaign) return <aside className="w-64 border-r border-slate-800 bg-slate-900/30" />

  const campaign = app.campaign
  const mode = app.mode
  const isPrep = mode === 'prep'
  const activeId = app.sessionState?.active_scene_id

  const allTags = Array.from(
    new Set(
      Object.values(campaign.scenes).flatMap((s) => s.tags ?? [])
    )
  ).sort()

  return (
    <aside className="flex w-72 min-w-72 flex-col border-r border-slate-800 bg-slate-900/50">
      <div className="border-b border-slate-800 px-3 py-2">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Acts &amp; Scenes
          </span>
          {isPrep && (
            <button
              onClick={async () => {
                const title = await prompt({
                  title: 'New act',
                  placeholder: 'e.g. Act 1 — The Night Floors',
                  okLabel: 'Add act'
                })
                if (title?.trim()) app.addAct(title.trim())
              }}
              className="rounded px-2 py-0.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-amber-200"
            >
              + Act
            </button>
          )}
        </div>
        {allTags.length > 0 && (
          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
          >
            <option value="">all tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-2">
        {campaign.act_order.length === 0 && (
          <p className="px-2 py-4 text-xs text-slate-500">
            No acts yet. {isPrep && 'Use "+ Act" to add one.'}
          </p>
        )}

        {campaign.act_order.map((actId) => {
          const act = campaign.acts[actId]
          if (!act) return null
          const visibleScenes = act.scene_order
            .map((id) => campaign.scenes[id])
            .filter((s): s is NonNullable<typeof s> => Boolean(s))
            .filter((s) =>
              tagFilter === '' ? true : (s.tags ?? []).includes(tagFilter)
            )

          return (
            <div key={act.id} className="mb-3">
              <div className="group flex items-center gap-1 px-1 py-1">
                <span className="flex-1 truncate text-sm font-semibold text-slate-200">
                  {act.title}
                </span>
                {isPrep && (
                  <>
                    <button
                      onClick={async () => {
                        const t = await prompt({
                          title: 'Rename act',
                          defaultValue: act.title,
                          okLabel: 'Rename'
                        })
                        if (t?.trim()) app.updateAct(act.id, { title: t.trim() })
                      }}
                      className="hidden rounded px-1 text-[10px] text-slate-500 hover:text-amber-200 group-hover:inline"
                      title="Rename"
                    >
                      ✎
                    </button>
                    <button
                      onClick={async () => {
                        const title = await prompt({
                          title: 'New scene',
                          message: `in "${act.title}"`,
                          placeholder: 'Scene title',
                          okLabel: 'Add scene'
                        })
                        if (title?.trim()) {
                          const id = app.addScene(act.id, title.trim())
                          app.setActiveScene(id)
                        }
                      }}
                      className="rounded px-1 text-xs text-slate-500 hover:text-amber-200"
                      title="Add scene"
                    >
                      +
                    </button>
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            `Delete act "${act.title}" and ALL ${act.scene_order.length} scenes in it? This cannot be undone from the UI, but a backup is kept.`
                          )
                        )
                          app.deleteAct(act.id)
                      }}
                      className="hidden rounded px-1 text-[10px] text-slate-500 hover:text-rose-300 group-hover:inline"
                      title="Delete act"
                    >
                      🗑
                    </button>
                  </>
                )}
              </div>

              <ul className="space-y-0.5">
                {visibleScenes.map((scene) => {
                  const isActive = scene.id === activeId
                  return (
                    <li key={scene.id}>
                      <button
                        onClick={() => {
                          app.setActiveScene(scene.id)
                          app.setView('scene')
                        }}
                        className={
                          'group block w-full truncate rounded px-2 py-1.5 text-left text-sm ' +
                          (isActive
                            ? 'bg-amber-900/40 text-amber-100'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100')
                        }
                      >
                        <span className="truncate">{scene.title}</span>
                        {scene.tags && scene.tags.length > 0 && (
                          <span className="ml-1 text-[10px] text-slate-500">
                            · {scene.tags.join(' ')}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
                {visibleScenes.length === 0 && tagFilter && (
                  <li className="px-2 py-1 text-xs text-slate-600">no scenes match</li>
                )}
              </ul>
            </div>
          )
        })}
      </nav>
    </aside>
  )
}

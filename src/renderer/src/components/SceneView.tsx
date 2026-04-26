import { useMemo } from 'react'
import { useAppState } from '../state/AppState'
import NotesEditor from './NotesEditor'
import SpotifyButton from './SpotifyButton'
import SfxBoard from './SfxBoard'
import HandoutChecklist from './HandoutChecklist'
import NpcRefs from './NpcRefs'

/**
 * Main scene screen. Layout goal (from spec): notes, audio, handout checklist,
 * NPC refs all visible on one screen at session time without scrolling.
 *
 * Layout: two columns on wide displays —
 *   left (flex-1): notes editor
 *   right (w-96): audio + handouts + NPCs stacked
 * On narrow displays, they stack vertically (less ideal for session, fine for prep).
 */
export default function SceneView(): React.ReactElement {
  const app = useAppState()
  const campaign = app.campaign!
  const session = app.sessionState!

  const activeId = session.active_scene_id
  const scene = useMemo(
    () => (activeId ? campaign.scenes[activeId] : undefined),
    [campaign.scenes, activeId]
  )
  const isPrep = app.mode === 'prep'
  const isSession = app.mode === 'session'

  if (!scene) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="max-w-md rounded-lg border border-slate-800 bg-slate-900/40 p-6 text-center">
          <h2 className="mb-2 text-lg font-semibold text-slate-200">No scene selected</h2>
          <p className="text-sm text-slate-400">
            Pick a scene from the sidebar, or add one from Prep mode.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 lg:flex-row lg:gap-6 lg:p-6">
      <section className="min-w-0 flex-1">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {isPrep ? (
            <input
              value={scene.title}
              onChange={(e) => app.updateScene(scene.id, { title: e.target.value })}
              className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 text-2xl font-semibold text-slate-100 hover:border-slate-700 focus:border-amber-500 focus:outline-none"
            />
          ) : (
            <h2 className="flex-1 text-2xl font-semibold text-slate-100">{scene.title}</h2>
          )}

          {isPrep && (
            <button
              onClick={() => {
                if (confirm(`Delete scene "${scene.title}"?`)) app.deleteScene(scene.id)
              }}
              className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-800 hover:text-rose-300"
            >
              delete scene
            </button>
          )}
        </div>

        {isPrep && (
          <div className="mb-3">
            <TagEditor
              value={scene.tags ?? []}
              onChange={(tags) => app.updateScene(scene.id, { tags })}
            />
          </div>
        )}

        <div className="rounded-lg border border-slate-800 bg-slate-900/30 px-4 py-3">
          <NotesEditor
            value={scene.notes_markdown ?? ''}
            onChange={(md) => app.updateScene(scene.id, { notes_markdown: md })}
            editable={isPrep}
            placeholder="Scene prep notes…"
          />
        </div>
      </section>

      <aside className="flex w-full flex-col gap-3 lg:w-96 lg:min-w-96">
        <Panel title="Audio">
          <div className="space-y-3">
            <SpotifyButton
              uri={scene.spotify_uri}
              onChange={(uri) => app.updateScene(scene.id, { spotify_uri: uri })}
              editable={isPrep}
              large={isSession}
            />
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                SFX
              </h4>
              <SfxBoard
                sceneId={scene.id}
                sfx={scene.sfx ?? []}
                editable={isPrep}
                large={isSession}
              />
            </div>
          </div>
        </Panel>

        <Panel title="Handouts">
          <HandoutChecklist
            sceneId={scene.id}
            handoutIds={scene.handouts ?? []}
            editable={isPrep}
          />
        </Panel>

        <Panel title="NPCs">
          <NpcRefs sceneId={scene.id} npcIds={scene.npcs ?? []} editable={isPrep} />
        </Panel>
      </aside>
    </div>
  )
}

function Panel({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.ReactElement {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/30 p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
        {title}
      </h3>
      {children}
    </section>
  )
}

function TagEditor({
  value,
  onChange
}: {
  value: string[]
  onChange(next: string[]): void
}): React.ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs">
      <span className="text-slate-500">tags:</span>
      {value.map((t, i) => (
        <span
          key={t + i}
          className="flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-slate-200"
        >
          {t}
          <button
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            className="text-slate-500 hover:text-rose-300"
          >
            ×
          </button>
        </span>
      ))}
      <input
        placeholder="+ add tag (Enter)"
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const v = (e.target as HTMLInputElement).value.trim()
            if (v && !value.includes(v)) onChange([...value, v])
            ;(e.target as HTMLInputElement).value = ''
          }
        }}
        className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-xs text-slate-100 placeholder-slate-600"
      />
    </div>
  )
}

import { useState } from 'react'
import type { NPC } from '../../../shared/types'
import { useAppState } from '../state/AppState'
import { usePrompt } from './PromptDialog'

interface Props {
  sceneId: string
  npcIds: string[]
  editable: boolean
}

/**
 * Per-scene NPC reference list. Shows name + short description (one line).
 * Click "details" to jump to the NPC Database view (Phase 2).
 *
 * Intentionally a compact reference here — full stat block lives in
 * NpcDatabase.tsx to keep the scene screen readable at session speed.
 */
export default function NpcRefs({
  sceneId,
  npcIds,
  editable
}: Props): React.ReactElement {
  const app = useAppState()
  const prompt = usePrompt()
  const campaign = app.campaign!
  const [showAdd, setShowAdd] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)

  const npcs: NPC[] = npcIds
    .map((id) => campaign.npcs[id])
    .filter((n): n is NPC => Boolean(n))

  const unused = Object.values(campaign.npcs).filter((n) => !npcIds.includes(n.id))

  return (
    <div className="space-y-1">
      {npcs.length === 0 && (
        <p className="text-xs text-slate-500">No NPCs linked to this scene.</p>
      )}
      {npcs.map((n) => {
        const open = expanded === n.id
        return (
          <div
            key={n.id}
            className="rounded border border-slate-800 bg-slate-900/40 px-2 py-1.5"
          >
            <div className="flex items-center gap-2">
              <button
                onClick={() => setExpanded(open ? null : n.id)}
                className="flex min-w-0 flex-1 items-baseline gap-2 text-left"
              >
                <span className="truncate text-sm font-medium text-slate-100">{n.name}</span>
                {n.description && (
                  <span className="truncate text-xs text-slate-400">{n.description}</span>
                )}
              </button>
              <button
                onClick={() => {
                  app.setView('npcs')
                }}
                className="rounded px-1 text-[10px] text-slate-500 hover:text-amber-200"
                title="Open in NPC database"
              >
                ↗
              </button>
              {editable && (
                <button
                  onClick={() => app.toggleNpcOnScene(sceneId, n.id)}
                  className="rounded px-1 text-xs text-slate-500 hover:text-rose-300"
                  title="Remove from scene"
                >
                  ×
                </button>
              )}
            </div>
            {open && (n.stats_markdown || n.notes_markdown) && (
              <div className="mt-2 space-y-2 border-t border-slate-800 pt-2">
                {n.stats_markdown && (
                  <pre className="whitespace-pre-wrap rounded bg-slate-950 p-2 font-mono text-[11px] text-slate-300">
                    {n.stats_markdown}
                  </pre>
                )}
                {n.notes_markdown && (
                  <p className="text-xs text-slate-300">{n.notes_markdown}</p>
                )}
              </div>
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
            + link NPC
          </button>
          {showAdd && (
            <div className="mt-1 flex flex-wrap gap-2 rounded border border-slate-800 bg-slate-900/40 p-2">
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    app.toggleNpcOnScene(sceneId, e.target.value)
                    setShowAdd(false)
                    e.target.value = ''
                  }
                }}
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
              >
                <option value="">pick existing…</option>
                {unused.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
                {unused.length === 0 && <option disabled>(none unused)</option>}
              </select>
              <button
                onClick={async () => {
                  const name = await prompt({
                    title: 'New NPC',
                    placeholder: 'NPC name',
                    okLabel: 'Create & link'
                  })
                  if (name?.trim()) {
                    const id = app.addNpc(name.trim())
                    app.toggleNpcOnScene(sceneId, id)
                    setShowAdd(false)
                  }
                }}
                className="rounded bg-slate-700 px-2 py-1 text-xs text-slate-100 hover:bg-slate-600"
              >
                + new NPC
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

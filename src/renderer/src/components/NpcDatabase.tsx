import { useMemo, useState } from 'react'
import { useAppState } from '../state/AppState'
import NotesEditor from './NotesEditor'
import { usePrompt } from './PromptDialog'

/**
 * NPC database. Left: list of NPCs. Right: detail editor with stat block +
 * notes + back-references (which scenes mention this NPC).
 */
export default function NpcDatabase(): React.ReactElement {
  const app = useAppState()
  const prompt = usePrompt()
  const campaign = app.campaign!
  const isPrep = app.mode === 'prep'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  const allNpcs = useMemo(
    () =>
      Object.values(campaign.npcs).sort((a, b) => a.name.localeCompare(b.name)),
    [campaign.npcs]
  )

  const filtered = useMemo(() => {
    if (!filter.trim()) return allNpcs
    const needle = filter.toLowerCase()
    return allNpcs.filter(
      (n) =>
        n.name.toLowerCase().includes(needle) ||
        (n.description ?? '').toLowerCase().includes(needle) ||
        (n.tags ?? []).some((t) => t.toLowerCase().includes(needle))
    )
  }, [allNpcs, filter])

  const selected = selectedId ? campaign.npcs[selectedId] : null

  const backRefs = useMemo(() => {
    if (!selected) return []
    return Object.values(campaign.scenes).filter((s) => (s.npcs ?? []).includes(selected.id))
  }, [campaign.scenes, selected])

  return (
    <div className="flex flex-1 overflow-hidden">
      <aside className="flex w-72 min-w-72 flex-col border-r border-slate-800 bg-slate-900/40">
        <div className="border-b border-slate-800 p-2">
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter NPCs…"
            className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-100"
          />
        </div>
        <ul className="flex-1 overflow-y-auto">
          {filtered.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => setSelectedId(n.id)}
                className={
                  'block w-full border-b border-slate-800/50 px-3 py-2 text-left ' +
                  (selectedId === n.id
                    ? 'bg-amber-900/30 text-amber-100'
                    : 'text-slate-200 hover:bg-slate-800')
                }
              >
                <div className="truncate text-sm font-medium">{n.name}</div>
                {n.description && (
                  <div className="truncate text-xs text-slate-400">{n.description}</div>
                )}
              </button>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="px-3 py-4 text-center text-xs text-slate-500">No NPCs.</li>
          )}
        </ul>
        {isPrep && (
          <div className="border-t border-slate-800 p-2">
            <button
              onClick={async () => {
                const name = await prompt({
                  title: 'New NPC',
                  placeholder: 'NPC name',
                  okLabel: 'Create'
                })
                if (name?.trim()) {
                  const id = app.addNpc(name.trim())
                  setSelectedId(id)
                }
              }}
              className="w-full rounded bg-slate-700 px-3 py-1.5 text-sm text-amber-200 hover:bg-slate-600"
            >
              + New NPC
            </button>
          </div>
        )}
      </aside>

      <main className="flex-1 overflow-y-auto p-6">
        {!selected && (
          <p className="text-sm text-slate-500">Select an NPC on the left.</p>
        )}
        {selected && (
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="flex items-center gap-2">
              {isPrep ? (
                <input
                  value={selected.name}
                  onChange={(e) => app.updateNpc(selected.id, { name: e.target.value })}
                  className="flex-1 rounded border border-transparent bg-transparent px-1 text-2xl font-semibold text-slate-100 hover:border-slate-700 focus:border-amber-500 focus:outline-none"
                />
              ) : (
                <h2 className="flex-1 text-2xl font-semibold text-slate-100">
                  {selected.name}
                </h2>
              )}
              {isPrep && (
                <button
                  onClick={() => {
                    if (confirm(`Delete NPC "${selected.name}"?`)) {
                      app.deleteNpc(selected.id)
                      setSelectedId(null)
                    }
                  }}
                  className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                >
                  delete
                </button>
              )}
            </div>

            {isPrep ? (
              <input
                value={selected.description ?? ''}
                onChange={(e) =>
                  app.updateNpc(selected.id, { description: e.target.value })
                }
                placeholder="One-line description"
                className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200"
              />
            ) : (
              selected.description && (
                <p className="text-sm text-slate-300">{selected.description}</p>
              )
            )}

            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
                Stat block
              </h3>
              {isPrep ? (
                <textarea
                  value={selected.stats_markdown ?? ''}
                  onChange={(e) =>
                    app.updateNpc(selected.id, { stats_markdown: e.target.value })
                  }
                  placeholder={'STR 12  DEX 14  CON 10\nHP 11  WP 13  SAN 55\nSkills: Unarmed 50, Firearms 40…'}
                  rows={6}
                  className="w-full rounded border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-slate-100"
                />
              ) : (
                selected.stats_markdown && (
                  <pre className="whitespace-pre-wrap rounded border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-200">
                    {selected.stats_markdown}
                  </pre>
                )
              )}
            </section>

            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
                Notes
              </h3>
              <div className="rounded border border-slate-800 bg-slate-900/30 p-3">
                <NotesEditor
                  value={selected.notes_markdown ?? ''}
                  onChange={(md) => app.updateNpc(selected.id, { notes_markdown: md })}
                  editable={isPrep}
                  placeholder="Backstory, motivations, handle-with-care notes…"
                />
              </div>
            </section>

            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
                Appears in scenes
              </h3>
              {backRefs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Not linked to any scene yet. Add a link from the Scene view → NPCs panel.
                </p>
              ) : (
                <ul className="space-y-1">
                  {backRefs.map((s) => (
                    <li key={s.id}>
                      <button
                        onClick={() => {
                          app.setActiveScene(s.id)
                          app.setView('scene')
                        }}
                        className="text-sm text-amber-300 hover:underline"
                      >
                        {s.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  )
}

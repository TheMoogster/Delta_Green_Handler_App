import { useMemo, useState } from 'react'
import { useAppState } from '../state/AppState'
import NotesEditor from './NotesEditor'
import { usePrompt } from './PromptDialog'

/**
 * Full handout manager. Left: list with filter + "print checklist" summary
 * (given / not given counts). Right: detail with title, file attachment,
 * GM-only notes, reveal-on-reread, tags, back-refs (which scenes use it).
 */
export default function HandoutManager(): React.ReactElement {
  const app = useAppState()
  const prompt = usePrompt()
  const campaign = app.campaign!
  const session = app.sessionState!
  const isPrep = app.mode === 'prep'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [showReveal, setShowReveal] = useState(false)

  const all = useMemo(
    () =>
      Object.values(campaign.handouts).sort((a, b) => a.title.localeCompare(b.title)),
    [campaign.handouts]
  )

  const filtered = useMemo(() => {
    if (!filter.trim()) return all
    const n = filter.toLowerCase()
    return all.filter(
      (h) =>
        h.title.toLowerCase().includes(n) ||
        (h.file ?? '').toLowerCase().includes(n) ||
        (h.tags ?? []).some((t) => t.toLowerCase().includes(n))
    )
  }, [all, filter])

  const givenCount = all.filter((h) => session.handouts_given[h.id]).length
  const selected = selectedId ? campaign.handouts[selectedId] : null

  const backRefs = useMemo(() => {
    if (!selected) return []
    return Object.values(campaign.scenes).filter((s) =>
      (s.handouts ?? []).includes(selected.id)
    )
  }, [campaign.scenes, selected])

  return (
    <div className="flex flex-1 overflow-hidden">
      <aside className="flex w-80 min-w-80 flex-col border-r border-slate-800 bg-slate-900/40">
        <div className="border-b border-slate-800 p-2">
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter handouts…"
            className="mb-2 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-100"
          />
          <p className="text-xs text-slate-400">
            {givenCount}/{all.length} given
          </p>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {filtered.map((h) => {
            const given = Boolean(session.handouts_given[h.id])
            return (
              <li key={h.id}>
                <button
                  onClick={() => setSelectedId(h.id)}
                  className={
                    'flex w-full items-center gap-2 border-b border-slate-800/50 px-3 py-2 text-left ' +
                    (selectedId === h.id
                      ? 'bg-amber-900/30 text-amber-100'
                      : 'text-slate-200 hover:bg-slate-800')
                  }
                >
                  <span
                    className={
                      'h-3 w-3 shrink-0 rounded-full ' +
                      (given ? 'bg-emerald-500' : 'bg-slate-600')
                    }
                    title={given ? 'given' : 'not given'}
                  />
                  <span className="truncate text-sm">{h.title}</span>
                </button>
              </li>
            )
          })}
          {filtered.length === 0 && (
            <li className="px-3 py-4 text-center text-xs text-slate-500">No handouts.</li>
          )}
        </ul>
        {isPrep && (
          <div className="border-t border-slate-800 p-2">
            <button
              onClick={async () => {
                const title = await prompt({
                  title: 'New handout',
                  placeholder: 'Handout title',
                  okLabel: 'Create'
                })
                if (title?.trim()) {
                  const id = app.addHandout(title.trim())
                  setSelectedId(id)
                }
              }}
              className="w-full rounded bg-slate-700 px-3 py-1.5 text-sm text-amber-200 hover:bg-slate-600"
            >
              + New handout
            </button>
          </div>
        )}
      </aside>

      <main className="flex-1 overflow-y-auto p-6">
        {!selected && (
          <p className="text-sm text-slate-500">Select a handout on the left.</p>
        )}
        {selected && (
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="flex items-center gap-2">
              {isPrep ? (
                <input
                  value={selected.title}
                  onChange={(e) =>
                    app.updateHandout(selected.id, { title: e.target.value })
                  }
                  className="flex-1 rounded border border-transparent bg-transparent px-1 text-2xl font-semibold text-slate-100 hover:border-slate-700 focus:border-amber-500 focus:outline-none"
                />
              ) : (
                <h2 className="flex-1 text-2xl font-semibold text-slate-100">
                  {selected.title}
                </h2>
              )}
              <label className="flex cursor-pointer items-center gap-2 rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-200 hover:border-amber-600">
                <input
                  type="checkbox"
                  checked={Boolean(session.handouts_given[selected.id])}
                  onChange={() => app.toggleHandoutGiven(selected.id)}
                  className="h-4 w-4 accent-amber-500"
                />
                given to players
              </label>
              {isPrep && (
                <button
                  onClick={() => {
                    if (confirm(`Delete handout "${selected.title}"?`)) {
                      app.deleteHandout(selected.id)
                      setSelectedId(null)
                    }
                  }}
                  className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                >
                  delete
                </button>
              )}
            </div>

            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
                Attached file
              </h3>
              <div className="flex items-center gap-2">
                {isPrep ? (
                  <select
                    value={selected.file ?? ''}
                    onChange={(e) =>
                      app.updateHandout(selected.id, {
                        file: e.target.value || undefined
                      })
                    }
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-100"
                  >
                    <option value="">(none)</option>
                    {app.availableHandoutFiles.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="font-mono text-xs text-slate-400">
                    {selected.file ?? '(no file)'}
                  </span>
                )}
                {selected.file && (
                  <button
                    onClick={() => void window.api.shell.openHandout(selected.file!)}
                    className="rounded bg-slate-800 px-3 py-1 text-sm text-slate-100 hover:bg-slate-700"
                  >
                    open
                  </button>
                )}
                {isPrep && (
                  <button
                    onClick={() => void app.rescanMedia()}
                    className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-800 hover:text-slate-300"
                  >
                    rescan
                  </button>
                )}
              </div>
              <p className="mt-1 text-[10px] text-slate-500">
                Put files in <code>handouts/</code> under your data folder, then rescan.
              </p>
            </section>

            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
                GM notes
              </h3>
              <div className="rounded border border-slate-800 bg-slate-900/30 p-3">
                <NotesEditor
                  value={selected.gm_notes_markdown ?? ''}
                  onChange={(md) =>
                    app.updateHandout(selected.id, { gm_notes_markdown: md })
                  }
                  editable={isPrep}
                  placeholder="Context for the GM. Never shown to players."
                />
              </div>
            </section>

            <section>
              <div className="mb-1 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-200/70">
                  Reveal on re-read
                </h3>
                <button
                  onClick={() => setShowReveal((v) => !v)}
                  className="text-xs text-slate-400 hover:text-amber-200"
                >
                  {showReveal ? 'hide' : 'reveal'}
                </button>
              </div>
              <p className="mb-2 text-[10px] text-slate-500">
                Hidden by default. Use this for interpretation notes that only make sense once the
                players have already seen the handout.
              </p>
              {showReveal ? (
                <div className="rounded border border-amber-900 bg-amber-950/20 p-3">
                  <NotesEditor
                    value={selected.reveal_markdown ?? ''}
                    onChange={(md) =>
                      app.updateHandout(selected.id, { reveal_markdown: md })
                    }
                    editable={isPrep}
                    placeholder="Hidden until revealed."
                  />
                </div>
              ) : (
                <div
                  onClick={() => setShowReveal(true)}
                  className="cursor-pointer rounded border border-dashed border-slate-700 bg-slate-950/60 p-3 text-center text-xs text-slate-600 hover:border-amber-700 hover:text-amber-300"
                >
                  {selected.reveal_markdown?.trim() ? '(click to reveal)' : '(empty — click to add)'}
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
                Linked scenes
              </h3>
              {backRefs.length === 0 ? (
                <p className="text-xs text-slate-500">No scene references.</p>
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

import { useMemo } from 'react'
import { useAppState } from '../state/AppState'

/**
 * Between-scenes overview: current scene, PC vitals, recent clues, recent
 * notes, handouts given vs remaining. Designed for quick glance between
 * scenes when you need to regain situational awareness.
 */
export default function Dashboard(): React.ReactElement {
  const app = useAppState()
  const campaign = app.campaign!
  const session = app.sessionState!
  const pcs = app.pcs!

  const activeScene = session.active_scene_id
    ? campaign.scenes[session.active_scene_id]
    : undefined

  const recentQuickNotes = useMemo(
    () =>
      [...session.quick_notes]
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .slice(0, 8),
    [session.quick_notes]
  )
  const recentRecap = useMemo(
    () =>
      [...session.recap]
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .slice(0, 10),
    [session.recap]
  )

  const handouts = Object.values(campaign.handouts)
  const handoutsGiven = handouts.filter((h) => session.handouts_given[h.id])
  const handoutsRemaining = handouts.filter((h) => !session.handouts_given[h.id])

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <h2 className="text-2xl font-semibold text-amber-200">Dashboard</h2>

      <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
          Current scene
        </h3>
        {activeScene ? (
          <div>
            <button
              onClick={() => app.setView('scene')}
              className="text-xl font-semibold text-slate-100 hover:text-amber-300"
            >
              {activeScene.title}
            </button>
            {(activeScene.tags ?? []).length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {activeScene.tags!.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
            {activeScene.notes_markdown && (
              <p className="mt-2 line-clamp-4 text-sm text-slate-400">
                {stripMarkdown(activeScene.notes_markdown).slice(0, 280)}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No active scene.</p>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
            Agents
          </h3>
          {pcs.order.length === 0 ? (
            <p className="text-sm text-slate-500">No PCs.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {pcs.order.map((id) => {
                const pc = pcs.pcs[id]
                if (!pc) return null
                return (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-2 rounded bg-slate-950/50 px-2 py-1"
                  >
                    <span className="truncate text-slate-100">{pc.name}</span>
                    <span className="flex gap-2 font-mono text-xs">
                      <span>HP {pc.hp?.current ?? '–'}/{pc.hp?.max ?? '–'}</span>
                      <span className="text-sky-300">
                        WP {pc.wp?.current ?? '–'}/{pc.wp?.max ?? '–'}
                      </span>
                      <span className="text-amber-300">
                        SAN {pc.san?.current ?? '–'}/{pc.san?.max ?? '–'}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          <button
            onClick={() => app.setView('pcs')}
            className="mt-2 text-xs text-amber-300 hover:underline"
          >
            open PC tracker →
          </button>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
            Handouts
          </h3>
          <p className="mb-2 text-sm text-slate-400">
            {handoutsGiven.length}/{handouts.length} given
          </p>
          {handoutsRemaining.length > 0 && (
            <>
              <p className="mb-1 text-xs text-slate-500">not yet given:</p>
              <ul className="space-y-0.5 text-xs">
                {handoutsRemaining.slice(0, 6).map((h) => (
                  <li key={h.id} className="truncate text-slate-300">
                    · {h.title}
                  </li>
                ))}
                {handoutsRemaining.length > 6 && (
                  <li className="text-slate-500">+{handoutsRemaining.length - 6} more</li>
                )}
              </ul>
            </>
          )}
          <button
            onClick={() => app.setView('handouts')}
            className="mt-2 text-xs text-amber-300 hover:underline"
          >
            open handout manager →
          </button>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
            Recent quick notes
          </h3>
          {recentQuickNotes.length === 0 ? (
            <p className="text-sm text-slate-500">No notes yet.</p>
          ) : (
            <ul className="space-y-1 text-xs">
              {recentQuickNotes.map((n) => {
                const scene = n.scene_id ? campaign.scenes[n.scene_id] : undefined
                return (
                  <li key={n.id} className="rounded bg-slate-950/50 p-2">
                    <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-500">
                      <span>{new Date(n.at).toLocaleString()}</span>
                      {scene && <span className="text-amber-300">{scene.title}</span>}
                    </div>
                    <p className="whitespace-pre-wrap text-slate-200">{n.text}</p>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
            Session recap (latest entries)
          </h3>
          {recentRecap.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nothing logged yet. Dice rolls and quick SAN losses are added here automatically.
            </p>
          ) : (
            <ul className="space-y-1 text-xs">
              {recentRecap.map((r) => (
                <li
                  key={r.id}
                  className="rounded bg-slate-950/50 px-2 py-1 text-slate-200"
                >
                  <span className="text-[10px] text-slate-500">
                    {new Date(r.at).toLocaleTimeString()}{' '}
                  </span>
                  {r.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200/70">
          Likely next scenes
        </h3>
        <LikelyNext />
      </section>
    </div>
  )
}

/**
 * "Likely next scenes" — a heuristic. We show all scenes tagged with any of
 * the same tags as the current scene, plus scenes in the same act that come
 * after the current one. It's not AI; it's just a useful shortlist.
 */
function LikelyNext(): React.ReactElement {
  const app = useAppState()
  const campaign = app.campaign!
  const session = app.sessionState!
  const currentId = session.active_scene_id
  if (!currentId) return <p className="text-sm text-slate-500">No current scene.</p>
  const current = campaign.scenes[currentId]
  if (!current) return <p className="text-sm text-slate-500">—</p>

  const sameTag = Object.values(campaign.scenes).filter(
    (s) =>
      s.id !== current.id &&
      (s.tags ?? []).some((t) => (current.tags ?? []).includes(t))
  )

  let sameAct: typeof sameTag = []
  for (const actId of campaign.act_order) {
    const act = campaign.acts[actId]
    if (!act) continue
    const idx = act.scene_order.indexOf(current.id)
    if (idx >= 0) {
      sameAct = act.scene_order
        .slice(idx + 1, idx + 4)
        .map((sid) => campaign.scenes[sid])
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
      break
    }
  }

  const combined: typeof sameTag = []
  const seen = new Set<string>()
  for (const s of [...sameAct, ...sameTag]) {
    if (seen.has(s.id)) continue
    seen.add(s.id)
    combined.push(s)
  }

  if (combined.length === 0)
    return (
      <p className="text-sm text-slate-500">
        No obvious candidates. Add tags to scenes or link the current scene with others.
      </p>
    )

  return (
    <ul className="flex flex-wrap gap-2">
      {combined.slice(0, 8).map((s) => (
        <li key={s.id}>
          <button
            onClick={() => {
              app.setActiveScene(s.id)
              app.setView('scene')
            }}
            className="rounded border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-amber-600 hover:text-amber-200"
          >
            {s.title}
          </button>
        </li>
      ))}
    </ul>
  )
}

function stripMarkdown(md: string): string {
  return md
    .replace(/^#+\s*/gm, '')
    .replace(/[*_`~]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\n{2,}/g, '  ·  ')
    .trim()
}

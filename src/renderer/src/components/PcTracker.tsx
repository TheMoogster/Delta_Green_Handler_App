import { useState } from 'react'
import { useAppState } from '../state/AppState'
import { rollDice } from '../utils/dice'
import NotesEditor from './NotesEditor'
import { usePrompt } from './PromptDialog'

/**
 * PC tracker. Each PC gets a card showing HP, WP, SAN, Breaking Point, Bonds.
 *
 * HP/WP/SAN are editable in both modes — adjusting them is a normal session
 * action. "Quick SAN loss" rolls a supplied dice expression (e.g. 1d6) and
 * subtracts from current; if the loss >= 5, it prompts that SAN loss triggers
 * a Breaking Point check.
 */
export default function PcTracker(): React.ReactElement {
  const app = useAppState()
  const prompt = usePrompt()
  const pcs = app.pcs!
  const isPrep = app.mode === 'prep'
  const isSession = app.mode === 'session'

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold text-amber-200">Agents</h2>
        {isPrep && (
          <button
            onClick={async () => {
              const name = await prompt({
                title: 'New agent',
                placeholder: 'Agent name',
                okLabel: 'Create'
              })
              if (name?.trim()) app.addPc(name.trim())
            }}
            className="rounded bg-slate-700 px-3 py-1.5 text-sm text-amber-200 hover:bg-slate-600"
          >
            + New PC
          </button>
        )}
      </div>

      {pcs.order.length === 0 && (
        <p className="text-sm text-slate-500">
          No PCs yet. {isPrep && 'Use "+ New PC".'}
        </p>
      )}

      <div className={'grid gap-4 ' + (isSession ? 'md:grid-cols-1 lg:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3')}>
        {pcs.order.map((id) => {
          const pc = pcs.pcs[id]
          if (!pc) return null
          return <PcCard key={id} pcId={id} />
        })}
      </div>
    </div>
  )
}

function PcCard({ pcId }: { pcId: string }): React.ReactElement | null {
  const app = useAppState()
  const pc = app.pcs!.pcs[pcId]
  const isPrep = app.mode === 'prep'
  const isSession = app.mode === 'session'
  const [showNotes, setShowNotes] = useState(false)

  if (!pc) return null

  const quickSanLoss = (expr: string): void => {
    try {
      const { total, rolls } = rollDice(expr)
      if (pc.san) app.adjustPcStat(pc.id, 'san', 'current', -total)
      const msg =
        `${pc.name}: SAN loss ${expr} = ${total} (rolled ${rolls.join(', ')}).` +
        (total >= 5 ? ' Breaking Point check triggered (loss ≥ 5 in one event).' : '')
      app.addRecapEntry(msg)
    } catch (err) {
      alert((err as Error).message)
    }
  }

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
      <div className="mb-2 flex items-center gap-2">
        {isPrep ? (
          <input
            value={pc.name}
            onChange={(e) => app.updatePc(pc.id, { name: e.target.value })}
            className={'flex-1 bg-transparent text-lg font-semibold text-slate-100 focus:outline-none' + (isSession ? '' : '')}
          />
        ) : (
          <h3 className={'flex-1 font-semibold text-slate-100 ' + (isSession ? 'text-xl' : 'text-lg')}>
            {pc.name}
          </h3>
        )}
        {isPrep && (
          <button
            onClick={() => {
              if (confirm(`Delete PC "${pc.name}"?`)) app.deletePc(pc.id)
            }}
            className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-800 hover:text-rose-300"
          >
            delete
          </button>
        )}
      </div>

      {(pc.player || pc.profession || isPrep) && (
        <div className="mb-3 flex flex-wrap gap-3 text-xs text-slate-400">
          {isPrep ? (
            <>
              <label className="flex items-center gap-1">
                player:
                <input
                  value={pc.player ?? ''}
                  onChange={(e) => app.updatePc(pc.id, { player: e.target.value })}
                  className="w-28 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-xs text-slate-200"
                />
              </label>
              <label className="flex items-center gap-1">
                profession:
                <input
                  value={pc.profession ?? ''}
                  onChange={(e) => app.updatePc(pc.id, { profession: e.target.value })}
                  className="w-36 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-xs text-slate-200"
                />
              </label>
            </>
          ) : (
            <>
              {pc.player && <span>player: {pc.player}</span>}
              {pc.profession && <span>· {pc.profession}</span>}
            </>
          )}
        </div>
      )}

      <div className={'grid grid-cols-3 gap-2 ' + (isSession ? 'text-base' : 'text-sm')}>
        <Stat pcId={pc.id} stat="hp" label="HP" tone="slate" />
        <Stat pcId={pc.id} stat="wp" label="WP" tone="sky" />
        <Stat pcId={pc.id} stat="san" label="SAN" tone="amber" />
      </div>

      <div className={'mt-2 grid grid-cols-2 gap-2 ' + (isSession ? 'text-sm' : 'text-xs')}>
        <label className="flex items-center gap-2 rounded bg-slate-950/50 px-2 py-1 text-slate-300">
          Breaking Point
          <input
            type="number"
            value={pc.breaking_point ?? 0}
            onChange={(e) =>
              app.updatePc(pc.id, { breaking_point: parseInt(e.target.value, 10) || 0 })
            }
            className="w-14 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-slate-100"
          />
        </label>
        <div className="flex items-center justify-end gap-1">
          <span className="text-xs text-slate-500">Quick SAN loss:</span>
          {['1', '1d4', '1d6', '1d8', '1d10'].map((expr) => (
            <button
              key={expr}
              onClick={() => quickSanLoss(expr)}
              className="rounded bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-rose-800 hover:text-white"
            >
              −{expr}
            </button>
          ))}
        </div>
      </div>

      <Bonds pcId={pc.id} editable={isPrep} />

      <div className="mt-2 border-t border-slate-800 pt-2">
        <button
          onClick={() => setShowNotes((v) => !v)}
          className="text-xs text-slate-400 hover:text-amber-200"
        >
          {showNotes ? '− hide notes' : '+ show notes'}
        </button>
        {showNotes && (
          <div className="mt-2 rounded border border-slate-800 bg-slate-900/40 p-2">
            <NotesEditor
              value={pc.notes_markdown ?? ''}
              onChange={(md) => app.updatePc(pc.id, { notes_markdown: md })}
              editable={true}
              placeholder="Bonds, motivations, scars, disorders…"
            />
          </div>
        )}
      </div>
    </div>
  )
}

function Stat({
  pcId,
  stat,
  label,
  tone
}: {
  pcId: string
  stat: 'hp' | 'wp' | 'san'
  label: string
  tone: 'slate' | 'sky' | 'amber'
}): React.ReactElement {
  const app = useAppState()
  const pc = app.pcs!.pcs[pcId]
  const val = pc?.[stat] ?? { current: 0, max: 0 }
  const percent = val.max > 0 ? Math.max(0, Math.min(100, (val.current / val.max) * 100)) : 0
  const bar =
    tone === 'sky' ? 'bg-sky-700' : tone === 'amber' ? 'bg-amber-600' : 'bg-slate-500'
  return (
    <div className="rounded bg-slate-950/60 px-2 py-1.5">
      <div className="mb-1 flex items-center justify-between text-[10px] uppercase text-slate-400">
        <span>{label}</span>
        <span className="font-mono">
          {val.current}/{val.max}
        </span>
      </div>
      <div className="mb-1 h-2 overflow-hidden rounded bg-slate-800">
        <div className={'h-full ' + bar} style={{ width: `${percent}%` }} />
      </div>
      <div className="flex items-center justify-between gap-1 text-xs">
        <div className="flex gap-1">
          <button
            onClick={() => app.adjustPcStat(pcId, stat, 'current', -1)}
            className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-rose-800 hover:text-white"
          >
            −1
          </button>
          <button
            onClick={() => app.adjustPcStat(pcId, stat, 'current', 1)}
            className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-emerald-800 hover:text-white"
          >
            +1
          </button>
        </div>
        <div className="flex gap-1 text-[10px] text-slate-500">
          <input
            type="number"
            value={val.current}
            onChange={(e) =>
              app.setPcStat(pcId, stat, 'current', parseInt(e.target.value, 10) || 0)
            }
            className="w-12 rounded border border-slate-700 bg-slate-950 px-1 text-right text-slate-100"
          />
          <span>/</span>
          <input
            type="number"
            value={val.max}
            onChange={(e) =>
              app.setPcStat(pcId, stat, 'max', parseInt(e.target.value, 10) || 0)
            }
            className="w-12 rounded border border-slate-700 bg-slate-950 px-1 text-right text-slate-100"
          />
        </div>
      </div>
    </div>
  )
}

function Bonds({ pcId, editable }: { pcId: string; editable: boolean }): React.ReactElement {
  const app = useAppState()
  const prompt = usePrompt()
  const pc = app.pcs!.pcs[pcId]
  const bonds = pc?.bonds ?? []

  const setBond = (idx: number, patch: Partial<{ name: string; score: number }>): void => {
    const next = bonds.map((b, i) => (i === idx ? { ...b, ...patch } : b))
    app.updatePc(pcId, { bonds: next })
  }

  const adjustBond = (idx: number, delta: number): void => {
    const next = bonds.map((b, i) =>
      i === idx ? { ...b, score: Math.max(0, b.score + delta) } : b
    )
    app.updatePc(pcId, { bonds: next })
  }

  return (
    <div className="mt-2">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Bonds</h4>
        {editable && (
          <button
            onClick={async () => {
              const name = await prompt({
                title: 'New bond',
                placeholder: 'e.g. Wife — Anna',
                okLabel: 'Next'
              })
              if (!name?.trim()) return
              const scoreStr = await prompt({
                title: 'Bond score',
                message: `Starting score for "${name.trim()}" (0–30)`,
                defaultValue: '10',
                okLabel: 'Add bond'
              })
              if (scoreStr === null) return
              const score = parseInt(scoreStr, 10) || 0
              const next = [
                ...bonds,
                { id: Math.random().toString(36).slice(2, 8), name: name.trim(), score }
              ]
              app.updatePc(pcId, { bonds: next })
            }}
            className="text-[10px] text-slate-500 hover:text-amber-200"
          >
            + bond
          </button>
        )}
      </div>
      {bonds.length === 0 && (
        <p className="mt-1 text-xs text-slate-600">No bonds yet.</p>
      )}
      <ul className="mt-1 space-y-1">
        {bonds.map((b, i) => (
          <li key={b.id} className="flex items-center gap-2 text-xs">
            {editable ? (
              <input
                value={b.name}
                onChange={(e) => setBond(i, { name: e.target.value })}
                className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-slate-100"
              />
            ) : (
              <span className="flex-1 truncate text-slate-200">{b.name}</span>
            )}
            <div className="flex items-center gap-1">
              <button
                onClick={() => adjustBond(i, -1)}
                className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-rose-800 hover:text-white"
                title="damage bond"
              >
                −
              </button>
              <span className="w-6 text-center font-mono text-slate-200">{b.score}</span>
              <button
                onClick={() => adjustBond(i, 1)}
                className="rounded bg-slate-800 px-1.5 py-0.5 hover:bg-emerald-800 hover:text-white"
              >
                +
              </button>
            </div>
            {editable && (
              <button
                onClick={() => {
                  const next = bonds.filter((_, j) => j !== i)
                  app.updatePc(pcId, { bonds: next })
                }}
                className="rounded px-1 text-slate-500 hover:text-rose-300"
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

import { useState } from 'react'
import { useAppState } from '../state/AppState'
import { rollDice, rollLethality, rollSkill, type DgRoll, type DgLethalityRoll } from '../utils/dice'

interface Props {
  open: boolean
  onClose(): void
}

type LogEntry =
  | { kind: 'skill'; at: string; label: string; roll: DgRoll }
  | { kind: 'lethality'; at: string; label: string; roll: DgLethalityRoll }
  | { kind: 'generic'; at: string; expr: string; total: number; rolls: number[] }

/**
 * Delta Green dice roller. Three modes: skill check vs target, lethality %,
 * generic polyhedral (damage, SAN loss). History persists for the modal's
 * lifetime; the interpreted results are always fed into the session recap as
 * one-line entries so the GM has a paper trail.
 */
export default function DiceRoller({ open, onClose }: Props): React.ReactElement | null {
  const app = useAppState()
  const [skill, setSkill] = useState(50)
  const [skillLabel, setSkillLabel] = useState('')
  const [leth, setLeth] = useState(10)
  const [lethLabel, setLethLabel] = useState('')
  const [expr, setExpr] = useState('1d6')
  const [log, setLog] = useState<LogEntry[]>([])

  if (!open) return null

  const addRecapSkill = (label: string, r: DgRoll): void => {
    const text = `Skill roll${label ? ' (' + label + ')' : ''}: d100 ${r.roll} vs ${r.skill} → ${r.result}${r.isDouble ? ' (double)' : ''}`
    app.addRecapEntry(text)
  }

  const addRecapLethality = (label: string, r: DgLethalityRoll): void => {
    const text = `Lethality${label ? ' (' + label + ')' : ''}: d100 ${r.roll} vs ${r.lethality}% → ${r.killed ? 'KILLED' : `${r.damage} damage`}`
    app.addRecapEntry(text)
  }

  const addRecapGeneric = (expr: string, total: number, rolls: number[]): void => {
    app.addRecapEntry(`Roll ${expr} = ${total} (${rolls.join(', ')})`)
  }

  const skillColor = (r: DgRoll['result']): string => {
    switch (r) {
      case 'critical-success':
        return 'text-emerald-300'
      case 'success':
        return 'text-emerald-400'
      case 'failure':
        return 'text-rose-400'
      case 'fumble':
        return 'text-rose-200 bg-rose-900/50 px-1 rounded'
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-20"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
          <h3 className="text-sm font-semibold text-amber-200">Dice</h3>
          <button
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800"
          >
            close
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
          <section className="rounded bg-slate-950/60 p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase text-slate-400">Skill check</h4>
            <input
              value={skillLabel}
              onChange={(e) => setSkillLabel(e.target.value)}
              placeholder="label (e.g. Alertness)"
              className="mb-2 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
            />
            <div className="mb-2 flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={99}
                value={skill}
                onChange={(e) => setSkill(parseInt(e.target.value, 10) || 0)}
                className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-100"
              />
              <span className="text-xs text-slate-400">%</span>
            </div>
            <button
              onClick={() => {
                const r = rollSkill(skill)
                const entry: LogEntry = {
                  kind: 'skill',
                  at: new Date().toISOString(),
                  label: skillLabel,
                  roll: r
                }
                setLog((l) => [entry, ...l].slice(0, 20))
                addRecapSkill(skillLabel, r)
              }}
              className="w-full rounded bg-amber-600 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-500"
            >
              Roll d100
            </button>
          </section>

          <section className="rounded bg-slate-950/60 p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase text-slate-400">Lethality</h4>
            <input
              value={lethLabel}
              onChange={(e) => setLethLabel(e.target.value)}
              placeholder="label (e.g. Shotgun)"
              className="mb-2 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
            />
            <div className="mb-2 flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={99}
                value={leth}
                onChange={(e) => setLeth(parseInt(e.target.value, 10) || 0)}
                className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-100"
              />
              <span className="text-xs text-slate-400">%</span>
            </div>
            <button
              onClick={() => {
                const r = rollLethality(leth)
                const entry: LogEntry = {
                  kind: 'lethality',
                  at: new Date().toISOString(),
                  label: lethLabel,
                  roll: r
                }
                setLog((l) => [entry, ...l].slice(0, 20))
                addRecapLethality(lethLabel, r)
              }}
              className="w-full rounded bg-rose-700 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-600"
            >
              Roll lethality
            </button>
          </section>

          <section className="rounded bg-slate-950/60 p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase text-slate-400">Generic</h4>
            <p className="mb-2 text-[10px] text-slate-500">e.g. 1d6, 2d10+3</p>
            <input
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              className="mb-2 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-sm text-slate-100"
            />
            <button
              onClick={() => {
                try {
                  const { total, rolls } = rollDice(expr)
                  const entry: LogEntry = {
                    kind: 'generic',
                    at: new Date().toISOString(),
                    expr,
                    total,
                    rolls
                  }
                  setLog((l) => [entry, ...l].slice(0, 20))
                  addRecapGeneric(expr, total, rolls)
                } catch (err) {
                  alert((err as Error).message)
                }
              }}
              className="w-full rounded bg-slate-700 px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-600"
            >
              Roll
            </button>
          </section>
        </div>

        <div className="border-t border-slate-800 bg-slate-900/70 px-4 py-3">
          <h4 className="mb-2 text-xs font-semibold uppercase text-slate-400">History</h4>
          {log.length === 0 ? (
            <p className="text-xs text-slate-500">No rolls yet.</p>
          ) : (
            <ul className="max-h-60 space-y-1 overflow-y-auto font-mono text-xs">
              {log.map((e, i) => (
                <li key={i} className="text-slate-300">
                  <span className="text-slate-600">
                    {new Date(e.at).toLocaleTimeString()}{' '}
                  </span>
                  {e.kind === 'skill' && (
                    <>
                      {e.label && <span className="text-slate-400">{e.label}: </span>}
                      d100={e.roll.roll} vs {e.roll.skill} →{' '}
                      <span className={skillColor(e.roll.result)}>{e.roll.result}</span>
                      {e.roll.isDouble && <span className="text-slate-500"> (double)</span>}
                    </>
                  )}
                  {e.kind === 'lethality' && (
                    <>
                      {e.label && <span className="text-slate-400">{e.label}: </span>}
                      lethality d100={e.roll.roll} vs {e.roll.lethality}% →{' '}
                      {e.roll.killed ? (
                        <span className="text-rose-300">KILLED</span>
                      ) : (
                        <span className="text-amber-300">{e.roll.damage} dmg</span>
                      )}
                    </>
                  )}
                  {e.kind === 'generic' && (
                    <>
                      {e.expr} = {e.total} <span className="text-slate-500">[{e.rolls.join(',')}]</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[10px] text-slate-500">
            Each roll is also added to the session recap so you have a paper trail.
          </p>
        </div>
      </div>
    </div>
  )
}

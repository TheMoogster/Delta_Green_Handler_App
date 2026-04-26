import { useMemo, useState } from 'react'
import { useAppState } from '../state/AppState'

interface Props {
  open: boolean
  onClose(): void
}

/**
 * Generate a markdown session recap from current session state. Two actions:
 *   - Copy to clipboard (for pasting into Discord, OneNote, whatever)
 *   - Save to <campaign>/recaps/<timestamp>.md so you have a local archive
 */
export default function SessionExport({ open, onClose }: Props): React.ReactElement | null {
  const app = useAppState()
  const [includeDice, setIncludeDice] = useState(true)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const markdown = useMemo(() => {
    if (!app.campaign || !app.sessionState) return ''
    return buildRecap(app.campaign, app.sessionState, app.pcs, { includeDice })
  }, [app.campaign, app.sessionState, app.pcs, includeDice])

  if (!open) return null

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(markdown)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const save = async (): Promise<void> => {
    if (!app.campaignId) return
    const p = await window.api.fs.writeRecap(app.campaignId, markdown)
    setSavedPath(p)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-16"
      onClick={onClose}
    >
      <div
        className="flex h-[80vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
          <h3 className="text-sm font-semibold text-amber-200">Session recap export</h3>
          <button
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800"
          >
            close
          </button>
        </div>

        <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-2">
          <label className="flex items-center gap-1 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={includeDice}
              onChange={(e) => setIncludeDice(e.target.checked)}
              className="h-3 w-3 accent-amber-500"
            />
            include dice rolls
          </label>
          <div className="flex-1" />
          <button
            onClick={copy}
            className="rounded bg-slate-700 px-3 py-1 text-xs text-slate-100 hover:bg-slate-600"
          >
            {copied ? 'copied!' : 'copy markdown'}
          </button>
          <button
            onClick={save}
            className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-500"
          >
            save to campaign
          </button>
        </div>

        <textarea
          readOnly
          value={markdown}
          className="flex-1 resize-none bg-slate-950 p-4 font-mono text-xs text-slate-200 focus:outline-none"
        />

        {savedPath && (
          <div className="border-t border-slate-800 bg-emerald-950/40 px-4 py-2 text-xs text-emerald-200">
            Saved to <span className="font-mono">{savedPath}</span>
          </div>
        )}
      </div>
    </div>
  )
}

interface BuildOptions {
  includeDice: boolean
}

function buildRecap(
  campaign: import('../../../shared/types').Campaign,
  session: import('../../../shared/types').SessionState,
  pcs: import('../../../shared/types').PCsFile | null,
  opts: BuildOptions
): string {
  const lines: string[] = []
  const now = new Date().toLocaleString()

  lines.push(`# ${campaign.title} — session recap`)
  lines.push('')
  lines.push(`_Exported ${now}._`)
  lines.push('')

  const current =
    session.active_scene_id ? campaign.scenes[session.active_scene_id] : undefined
  if (current) {
    lines.push(`**Current scene:** ${current.title}`)
    lines.push('')
  }

  if (pcs && pcs.order.length > 0) {
    lines.push('## Agents')
    for (const id of pcs.order) {
      const pc = pcs.pcs[id]
      if (!pc) continue
      const hp = pc.hp ? `${pc.hp.current}/${pc.hp.max}` : '–'
      const wp = pc.wp ? `${pc.wp.current}/${pc.wp.max}` : '–'
      const san = pc.san ? `${pc.san.current}/${pc.san.max}` : '–'
      lines.push(`- **${pc.name}** — HP ${hp} · WP ${wp} · SAN ${san}`)
    }
    lines.push('')
  }

  const givenHandouts = Object.values(campaign.handouts).filter(
    (h) => session.handouts_given[h.id]
  )
  if (givenHandouts.length > 0) {
    lines.push('## Handouts given')
    for (const h of givenHandouts) lines.push(`- ${h.title}`)
    lines.push('')
  }

  if (session.quick_notes.length > 0) {
    lines.push('## Quick notes')
    const sorted = [...session.quick_notes].sort((a, b) => (a.at < b.at ? -1 : 1))
    for (const n of sorted) {
      const whereScene = n.scene_id ? campaign.scenes[n.scene_id] : undefined
      const when = new Date(n.at).toLocaleString()
      lines.push(`- _${when}${whereScene ? ` · ${whereScene.title}` : ''}_ — ${n.text}`)
    }
    lines.push('')
  }

  const recap = session.recap.filter((r) => opts.includeDice || !isDiceEntry(r.text))
  if (recap.length > 0) {
    lines.push('## Recap log')
    const sorted = [...recap].sort((a, b) => (a.at < b.at ? -1 : 1))
    for (const r of sorted) {
      const when = new Date(r.at).toLocaleString()
      lines.push(`- _${when}_ — ${r.text}`)
    }
    lines.push('')
  }

  return lines.join('\n')
}

function isDiceEntry(text: string): boolean {
  return /^(Skill roll|Lethality|Roll \d+d)/i.test(text)
}

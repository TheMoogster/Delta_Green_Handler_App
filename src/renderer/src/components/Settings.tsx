import { useState } from 'react'
import { useAppState } from '../state/AppState'

export default function Settings(): React.ReactElement {
  const app = useAppState()
  const [busy, setBusy] = useState(false)

  const pickDataFolder = async (): Promise<void> => {
    const picked = await window.api.dialog.pickFolder()
    if (!picked) return
    setBusy(true)
    try {
      await app.setDataFolder(picked)
    } finally {
      setBusy(false)
    }
  }

  const revealDataFolder = async (): Promise<void> => {
    await window.api.shell.revealInFolder(app.dataFolder)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-8">
      <h2 className="text-2xl font-semibold text-amber-200">Settings</h2>

      <section>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Data folder
        </h3>
        <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
          <p className="mb-2 break-all font-mono text-sm text-slate-200">{app.dataFolder}</p>
          <p className="mb-3 text-xs text-slate-400">
            Campaigns, handouts, audio, and rolling backups live here. Change it to put everything
            in a sync-watched folder (Dropbox, OneDrive). No data is moved automatically — you'd
            need to copy the old folder's contents into the new one yourself.
          </p>
          <div className="flex gap-2">
            <button
              disabled={busy}
              onClick={pickDataFolder}
              className="rounded bg-slate-700 px-3 py-1.5 text-sm text-slate-100 hover:bg-slate-600"
            >
              Choose folder…
            </button>
            <button
              onClick={revealDataFolder}
              className="rounded border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              Reveal in file manager
            </button>
          </div>
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
          SFX master volume
        </h3>
        <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={app.settings.sfx_volume ?? 0.8}
            onChange={(e) => void app.updateSettings({ sfx_volume: Number(e.target.value) })}
            className="w-full"
          />
          <p className="mt-1 text-xs text-slate-500">
            {Math.round((app.settings.sfx_volume ?? 0.8) * 100)}%
          </p>
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Folder structure
        </h3>
        <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs text-slate-400">
{`<data-folder>/
  campaigns/<campaign-id>/
    campaign.json       prep-time data (acts, scenes, NPCs, handouts)
    session-state.json  live-session state (active scene, handouts given,
                        quick notes, session recap)
    pcs.json            PC sheets and current HP/SAN/WP
  handouts/             scanned images, PDFs (open in OS viewer)
  audio/sfx/            one-shot sound effects
  audio/ambient/        looping ambient tracks
  .backups/             rolling backups (last 10 per file)`}
        </pre>
      </section>

      {app.error && (
        <section>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-rose-400">
            Last error
          </h3>
          <pre className="whitespace-pre-wrap rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-xs text-rose-200">
            {app.error}
          </pre>
        </section>
      )}
    </div>
  )
}

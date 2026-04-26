import { useState } from 'react'
import { useAppState } from '../state/AppState'

export default function CampaignPicker(): React.ReactElement {
  const app = useAppState()
  const [newTitle, setNewTitle] = useState('')
  const [creating, setCreating] = useState(false)

  const handleCreate = async (): Promise<void> => {
    const title = newTitle.trim()
    if (!title) return
    setCreating(true)
    try {
      await app.createCampaign(title)
      setNewTitle('')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-8">
      <h2 className="mb-2 text-2xl font-semibold text-amber-200">Campaigns</h2>
      <p className="mb-6 text-sm text-slate-400">
        Data folder: <span className="font-mono text-slate-300">{app.dataFolder || '…'}</span>
      </p>

      {app.campaignList.length === 0 ? (
        <div className="mb-8 rounded-lg border border-dashed border-slate-700 bg-slate-900/40 p-6 text-center text-slate-400">
          No campaigns yet. Create one to get started.
        </div>
      ) : (
        <ul className="mb-8 space-y-2">
          {app.campaignList.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-900/50 px-4 py-3 hover:border-slate-600"
            >
              <div className="min-w-0">
                <div className="truncate text-lg text-slate-100">{c.title}</div>
                <div className="font-mono text-xs text-slate-500">
                  id: {c.id}
                  {c.last_saved_at && (
                    <> &middot; last saved {new Date(c.last_saved_at).toLocaleString()}</>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => app.selectCampaign(c.id)}
                  className="rounded bg-slate-700 px-3 py-1.5 text-sm text-amber-200 hover:bg-slate-600"
                >
                  Open
                </button>
                <button
                  onClick={() => {
                    if (
                      confirm(
                        `Move campaign "${c.title}" to .backups? You can recover it by moving the folder back.`
                      )
                    )
                      void app.deleteCampaign(c.id)
                  }}
                  className="rounded px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                >
                  Archive
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-300">New campaign</h3>
        <div className="flex gap-2">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleCreate()
            }}
            placeholder="Impossible Landscapes"
            className="flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
          <button
            disabled={creating || !newTitle.trim()}
            onClick={handleCreate}
            className="rounded bg-amber-600 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Create
          </button>
        </div>
      </div>
    </div>
  )
}

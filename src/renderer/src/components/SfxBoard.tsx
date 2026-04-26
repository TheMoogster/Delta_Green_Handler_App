import { useEffect, useMemo, useRef, useState } from 'react'
import { Howl } from 'howler'
import type { SfxEntry } from '../../../shared/types'
import { useAppState } from '../state/AppState'

interface Props {
  sceneId: string
  sfx: SfxEntry[]
  editable: boolean
  large?: boolean
}

/**
 * Per-scene soundboard. Each entry is a labeled button; pressing it plays
 * the file instantly via Howler. Multiple simultaneous plays are supported
 * because Howler returns a new play id on each .play() call.
 *
 * Missing-file handling: if a referenced file doesn't exist, the button
 * still renders but is disabled with a reason in the tooltip.
 */
export default function SfxBoard({ sceneId, sfx, editable, large }: Props): React.ReactElement {
  const app = useAppState()
  const howlsRef = useRef<Map<string, Howl>>(new Map())
  const [availability, setAvailability] = useState<Record<string, boolean>>({})

  // Create/reuse Howl instances per sfx id; dispose when the entry disappears.
  useEffect(() => {
    const live = howlsRef.current
    const needed = new Set(sfx.map((s) => s.id))
    for (const [id, h] of live) {
      if (!needed.has(id)) {
        h.unload()
        live.delete(id)
      }
    }
    let cancelled = false
    ;(async () => {
      const nextAvail: Record<string, boolean> = {}
      for (const entry of sfx) {
        const exists = await window.api.fs.mediaExists('sfx', entry.file)
        nextAvail[entry.id] = exists
        if (exists && !live.has(entry.id)) {
          const url = await window.api.fs.resolveMediaUrl('sfx', entry.file)
          if (cancelled) return
          live.set(
            entry.id,
            new Howl({
              src: [url],
              html5: true, // streams large files instead of loading them into memory
              volume: app.settings.sfx_volume ?? 0.8
            })
          )
        }
      }
      if (!cancelled) setAvailability(nextAvail)
    })()
    return () => {
      cancelled = true
    }
  }, [sfx, app.settings.sfx_volume])

  // Update master volume on the fly.
  useEffect(() => {
    const v = app.settings.sfx_volume ?? 0.8
    for (const h of howlsRef.current.values()) h.volume(v)
  }, [app.settings.sfx_volume])

  // Stop all sounds on unmount (e.g., scene switch).
  useEffect(() => {
    return () => {
      for (const h of howlsRef.current.values()) {
        h.stop()
        h.unload()
      }
      howlsRef.current.clear()
    }
  }, [sceneId])

  const play = (id: string): void => {
    const h = howlsRef.current.get(id)
    if (!h) return
    h.play()
  }

  const stopAll = (): void => {
    for (const h of howlsRef.current.values()) h.stop()
  }

  const availableFiles = app.availableSfxFiles

  const [showAdd, setShowAdd] = useState(false)
  const [draftLabel, setDraftLabel] = useState('')
  const [draftFile, setDraftFile] = useState('')

  const btnSize = large
    ? 'px-4 py-4 text-base min-h-[60px]'
    : 'px-3 py-2 text-sm min-h-[44px]'

  const unusedFiles = useMemo(
    () => availableFiles.filter((f) => !sfx.some((s) => s.file === f)),
    [availableFiles, sfx]
  )

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {sfx.map((s) => {
          const available = availability[s.id] ?? false
          return (
            <div key={s.id} className="relative">
              <button
                onClick={() => play(s.id)}
                disabled={!available}
                title={available ? `Play ${s.file}` : `Missing file: audio/sfx/${s.file}`}
                className={
                  'rounded-md font-medium transition-colors ' +
                  btnSize +
                  ' ' +
                  (available
                    ? 'bg-slate-800 text-slate-100 hover:bg-slate-700 active:bg-amber-800'
                    : 'cursor-not-allowed bg-slate-900 text-slate-600 line-through')
                }
              >
                {s.label}
              </button>
              {editable && (
                <button
                  onClick={() => app.removeSfxFromScene(sceneId, s.id)}
                  className="absolute -right-1 -top-1 rounded-full bg-slate-700 px-1.5 text-[10px] text-slate-300 hover:bg-rose-800 hover:text-white"
                  title="Remove from scene"
                >
                  ×
                </button>
              )}
            </div>
          )
        })}
        {sfx.length === 0 && <p className="text-xs text-slate-500">No SFX on this scene.</p>}
      </div>

      <div className="flex items-center gap-2">
        {sfx.length > 0 && (
          <button
            onClick={stopAll}
            className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-400 hover:bg-slate-800"
          >
            stop all
          </button>
        )}
        {editable && (
          <button
            onClick={() => setShowAdd((v) => !v)}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-amber-200"
          >
            + add SFX
          </button>
        )}
        {editable && (
          <button
            onClick={() => void app.rescanMedia()}
            className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-800 hover:text-slate-300"
            title="Rescan audio/sfx/ for new files"
          >
            rescan
          </button>
        )}
      </div>

      {editable && showAdd && (
        <div className="rounded border border-slate-800 bg-slate-900/60 p-3">
          {availableFiles.length === 0 ? (
            <p className="text-xs text-slate-400">
              No audio files in <code>audio/sfx/</code>. Drop mp3/ogg/wav files into the data folder
              and click "rescan".
            </p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="Button label (e.g. 'Phone rings')"
                className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
              />
              <select
                value={draftFile}
                onChange={(e) => setDraftFile(e.target.value)}
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
              >
                <option value="">pick file…</option>
                {unusedFiles.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
                {unusedFiles.length === 0 && <option disabled>(all files already used)</option>}
              </select>
              <button
                onClick={() => {
                  if (!draftFile) return
                  app.addSfxToScene(sceneId, draftLabel || draftFile, draftFile)
                  setDraftLabel('')
                  setDraftFile('')
                  setShowAdd(false)
                }}
                disabled={!draftFile}
                className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-500 disabled:opacity-50"
              >
                Add
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

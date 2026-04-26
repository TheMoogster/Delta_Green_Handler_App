import { useEffect, useRef, useState } from 'react'
import { Howl } from 'howler'
import { useAppState } from '../state/AppState'

/**
 * Ambient audio layer. Plays ONE looping track at a time, underneath SFX and
 * the Spotify app. Track choices come from campaign.ambient_tracks (which the
 * GM defines in Prep mode) and their files live in <data>/audio/ambient/.
 *
 * The current track + volume live in session-state so they survive across app
 * restarts — if you end a session mid-scene with rain ambience, it's still
 * raining when you come back.
 */
export default function AmbientControl(): React.ReactElement | null {
  const app = useAppState()
  const campaign = app.campaign
  const session = app.sessionState
  const howlRef = useRef<Howl | null>(null)
  const [loading, setLoading] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [draftLabel, setDraftLabel] = useState('')
  const [draftFile, setDraftFile] = useState('')

  const currentTrack =
    session?.ambient_track_id && campaign?.ambient_tracks
      ? campaign.ambient_tracks[session.ambient_track_id]
      : undefined
  const volume = session?.ambient_volume ?? 0.4

  // Load / unload Howl when track changes.
  useEffect(() => {
    const prev = howlRef.current
    if (prev) {
      prev.stop()
      prev.unload()
      howlRef.current = null
    }
    if (!currentTrack) return
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const url = await window.api.fs.resolveMediaUrl('ambient', currentTrack.file)
        if (cancelled) return
        const h = new Howl({ src: [url], html5: true, loop: true, volume })
        howlRef.current = h
        h.play()
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [currentTrack?.id, currentTrack?.file])

  useEffect(() => {
    howlRef.current?.volume(volume)
  }, [volume])

  // Unload on unmount (component lives on every view via App.tsx).
  useEffect(() => {
    return () => {
      howlRef.current?.stop()
      howlRef.current?.unload()
      howlRef.current = null
    }
  }, [])

  if (!campaign || !session) return null

  const tracks = Object.values(campaign.ambient_tracks ?? {})
  const isPrep = app.mode === 'prep'

  return (
    <div className="flex items-center gap-2 border-t border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs">
      <span className="text-slate-500">ambient</span>

      <select
        value={session.ambient_track_id ?? ''}
        onChange={(e) => app.setAmbient(e.target.value || undefined)}
        className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
      >
        <option value="">(off)</option>
        {tracks.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </select>

      {currentTrack && (
        <>
          <button
            onClick={() => {
              howlRef.current?.playing() ? howlRef.current?.pause() : howlRef.current?.play()
            }}
            className="rounded bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
          >
            play/pause
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => app.setAmbientVolume(Number(e.target.value))}
            className="w-32"
            title={`volume ${Math.round(volume * 100)}%`}
          />
          <span className="w-10 text-right font-mono text-slate-400">
            {Math.round(volume * 100)}%
          </span>
        </>
      )}
      {loading && <span className="text-slate-500">loading…</span>}

      {isPrep && (
        <>
          <span className="mx-2 h-4 w-px bg-slate-700" />
          <button
            onClick={() => {
              setShowAdd((v) => !v)
              void app.rescanMedia()
            }}
            className="text-slate-400 hover:text-amber-200"
          >
            + track
          </button>
          {showAdd && (
            <div className="flex items-center gap-1">
              <input
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="label"
                className="rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-slate-100"
              />
              <select
                value={draftFile}
                onChange={(e) => setDraftFile(e.target.value)}
                className="rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-slate-100"
              >
                <option value="">file…</option>
                {app.availableAmbientFiles.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  if (!draftFile) return
                  app.addAmbientTrack(draftLabel || draftFile, draftFile)
                  setDraftLabel('')
                  setDraftFile('')
                  setShowAdd(false)
                }}
                disabled={!draftFile}
                className="rounded bg-amber-600 px-2 py-0.5 font-semibold text-slate-950 hover:bg-amber-500 disabled:opacity-50"
              >
                add
              </button>
            </div>
          )}
          {currentTrack && (
            <button
              onClick={() => {
                if (confirm(`Delete ambient track "${currentTrack.label}"?`)) {
                  app.setAmbient(undefined)
                  app.deleteAmbientTrack(currentTrack.id)
                }
              }}
              className="text-slate-500 hover:text-rose-300"
            >
              remove current
            </button>
          )}
        </>
      )}
    </div>
  )
}

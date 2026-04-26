import { useState } from 'react'

interface Props {
  uri: string | undefined
  onChange(next: string): void
  editable: boolean
  large?: boolean
}

/**
 * Spotify URI handoff button. Opens `spotify:playlist:...` (or album/track)
 * via shell.openExternal, which hands off to the running Spotify desktop
 * app. No API, no OAuth.
 *
 * In Prep mode, shows an input to paste the URI OR a share URL — we'll
 * normalize either to `spotify:<kind>:<id>` so the desktop app opens
 * instead of the browser web player.
 */
export default function SpotifyButton({
  uri,
  onChange,
  editable,
  large
}: Props): React.ReactElement {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(uri ?? '')

  const [lastError, setLastError] = useState<string | null>(null)

  const open = async (): Promise<void> => {
    if (!uri) return
    setLastError(null)
    const target = uri
    // Log for debugging — visible in DevTools (Ctrl+Shift+I).
    console.info('[SpotifyButton] opening', target)
    try {
      await window.api.shell.openExternal(target)
    } catch (err) {
      const msg = (err as Error).message ?? String(err)
      console.error('[SpotifyButton] openExternal failed', msg)
      setLastError(msg)
    }
  }

  /**
   * Fallback: open the web URL in the default browser. The browser will then
   * hand off to the Spotify desktop app if installed, or fall back to the web
   * player. Useful when the `spotify:` protocol handler isn't registered (some
   * Microsoft Store installs, portable installs, or first-time setup).
   */
  const openWeb = async (): Promise<void> => {
    if (!uri) return
    const webUrl = spotifyUriToWebUrl(uri)
    if (!webUrl) return
    setLastError(null)
    console.info('[SpotifyButton] opening web', webUrl)
    try {
      await window.api.shell.openExternal(webUrl)
    } catch (err) {
      const msg = (err as Error).message ?? String(err)
      console.error('[SpotifyButton] openExternal (web) failed', msg)
      setLastError(msg)
    }
  }

  const save = (): void => {
    const normalized = normalizeSpotifyInput(draft)
    onChange(normalized)
    setDraft(normalized)
    setEditing(false)
  }

  const validish = uri && uri.startsWith('spotify:')
  const btnSize = large ? 'px-5 py-3 text-base' : 'px-3 py-1.5 text-sm'

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={open}
        disabled={!validish}
        className={
          'rounded font-semibold transition-colors ' +
          btnSize +
          ' ' +
          (validish
            ? 'bg-[#1DB954] text-black hover:brightness-110'
            : 'cursor-not-allowed bg-slate-800 text-slate-500')
        }
        title={validish ? `Open ${uri}` : 'No Spotify URI set'}
      >
        ▶ Spotify
      </button>

      {validish && (
        <button
          onClick={openWeb}
          className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          title="Fallback: open via browser (hands off to Spotify app if installed)"
        >
          ↗ web
        </button>
      )}

      {editable && !editing && (
        <button
          onClick={() => {
            setDraft(uri ?? '')
            setEditing(true)
          }}
          className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          {uri ? 'edit URI' : '+ add URI'}
        </button>
      )}
      {uri && !editable && (
        <span className="truncate font-mono text-xs text-slate-500">{uri}</span>
      )}

      {lastError && (
        <span className="text-[10px] text-rose-300" title={lastError}>
          Open failed — try “↗ web”.
        </span>
      )}

      {editable && editing && (
        <div className="flex w-full flex-col gap-1 sm:flex-row sm:items-center">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save()
              if (e.key === 'Escape') setEditing(false)
            }}
            placeholder="spotify:playlist:… or paste a Spotify share link"
            className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100"
          />
          <button
            onClick={save}
            className="rounded bg-amber-600 px-2 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-500"
          >
            Save
          </button>
          <button
            onClick={() => setEditing(false)}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800"
          >
            Cancel
          </button>
          <span className="text-[10px] text-slate-500">
            Paste either a <code className="text-slate-400">spotify:</code> URI
            (right-click in Spotify → Share → Copy Spotify URI) or a{' '}
            <code className="text-slate-400">https://open.spotify.com/…</code>{' '}
            share link. Both work.
          </span>
          {draft.trim() && normalizeSpotifyInput(draft) !== draft.trim() && (
            <span className="font-mono text-[10px] text-emerald-400">
              → will save as {normalizeSpotifyInput(draft)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Normalize user input to a `spotify:<kind>:<id>` URI.
 *
 * Accepts:
 *   - already-valid URIs:        spotify:playlist:0FYVf2F0eeSHPuse7mZ8Eb
 *   - share URLs (any query):    https://open.spotify.com/playlist/0FYVf2F0eeSHPuse7mZ8Eb?si=…
 *   - localized share URLs:      https://open.spotify.com/intl-en/track/0abc…
 *   - embed URLs:                https://open.spotify.com/embed/album/0xyz…
 *
 * Returns input unchanged if nothing matches, so you still get a helpful
 * "No Spotify URI set" state instead of silent truncation.
 */
function normalizeSpotifyInput(raw: string): string {
  const s = raw.trim()
  if (!s) return ''
  if (s.startsWith('spotify:')) return s

  const m = s.match(
    /^https?:\/\/open\.spotify\.com\/(?:embed\/)?(?:intl-[a-z]{2}\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)(?:[/?#].*)?$/i
  )
  if (m) {
    const kind = m[1].toLowerCase()
    const id = m[2]
    return `spotify:${kind}:${id}`
  }
  return s
}

/** Inverse of normalizeSpotifyInput for the "open in browser" fallback. */
function spotifyUriToWebUrl(uri: string): string | null {
  const m = uri.match(/^spotify:(playlist|album|track|artist|show|episode):([A-Za-z0-9]+)$/)
  if (!m) return null
  return `https://open.spotify.com/${m[1]}/${m[2]}`
}

import { useAppState } from '../state/AppState'

interface Props {
  onOpenQuickCapture: () => void
  onOpenSearch: () => void
  onOpenDice: () => void
}

/**
 * Top bar: campaign title, Prep/Session toggle, navigation buttons.
 *
 * The mode toggle is deliberately plain — clicking it swaps modes instantly.
 * No confirm dialog. Per spec: "button-only, no shortcut."
 */
export default function TopBar({
  onOpenQuickCapture,
  onOpenSearch,
  onOpenDice
}: Props): React.ReactElement {
  const app = useAppState()
  const isSession = app.mode === 'session'
  const inCampaign = app.campaign !== null

  const NavBtn = ({
    active,
    onClick,
    children,
    title
  }: {
    active?: boolean
    onClick: () => void
    children: React.ReactNode
    title?: string
  }): React.ReactElement => (
    <button
      onClick={onClick}
      title={title}
      className={
        'rounded px-3 py-1.5 text-sm transition-colors ' +
        (active
          ? 'bg-slate-700 text-amber-200'
          : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100')
      }
    >
      {children}
    </button>
  )

  return (
    <header className="flex items-center gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <h1 className="truncate text-base font-semibold tracking-wide text-amber-200">
            {app.campaign?.title ?? 'Delta Green Handler'}
          </h1>
          {app.lastSavedAt && (
            <span className="text-[10px] text-slate-500">
              saved {new Date(app.lastSavedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {inCampaign && (
        <nav className="flex items-center gap-1">
          <NavBtn active={app.view === 'scene'} onClick={() => app.setView('scene')}>
            Scene
          </NavBtn>
          <NavBtn active={app.view === 'dashboard'} onClick={() => app.setView('dashboard')}>
            Dashboard
          </NavBtn>
          <NavBtn active={app.view === 'npcs'} onClick={() => app.setView('npcs')}>
            NPCs
          </NavBtn>
          <NavBtn active={app.view === 'pcs'} onClick={() => app.setView('pcs')}>
            PCs
          </NavBtn>
          <NavBtn active={app.view === 'handouts'} onClick={() => app.setView('handouts')}>
            Handouts
          </NavBtn>
          <div className="mx-2 h-5 w-px bg-slate-700" />
          <NavBtn onClick={onOpenSearch} title="Global search (Ctrl/Cmd+K)">
            Search
          </NavBtn>
          <NavBtn onClick={onOpenDice} title="Dice roller">
            Dice
          </NavBtn>
          <NavBtn onClick={onOpenQuickCapture} title="Quick capture note (Ctrl/Cmd+Shift+N)">
            + Note
          </NavBtn>
          <div className="mx-2 h-5 w-px bg-slate-700" />
        </nav>
      )}

      <button
        onClick={() => app.setView('settings')}
        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        title="Settings"
        aria-label="Settings"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      </button>

      {inCampaign && (
        <button
          onClick={app.leaveCampaign}
          className="rounded px-2 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          title="Close this campaign"
        >
          Close
        </button>
      )}

      <button
        onClick={() => app.setMode(isSession ? 'prep' : 'session')}
        className={
          'ml-2 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ' +
          (isSession
            ? 'bg-rose-600 text-white hover:bg-rose-500'
            : 'bg-slate-700 text-amber-200 hover:bg-slate-600')
        }
        title="Toggle between Prep Mode (edit freely) and Session Mode (read-only UI, big controls)"
      >
        {isSession ? 'Session' : 'Prep'}
      </button>
    </header>
  )
}

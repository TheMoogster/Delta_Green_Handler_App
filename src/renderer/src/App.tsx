import { useCallback, useState } from 'react'
import { useAppState } from './state/AppState'
import { platformMod, useShortcut } from './state/useShortcut'
import TopBar from './components/TopBar'
import CampaignPicker from './components/CampaignPicker'
import Sidebar from './components/Sidebar'
import SceneView from './components/SceneView'
import NpcDatabase from './components/NpcDatabase'
import PcTracker from './components/PcTracker'
import HandoutManager from './components/HandoutManager'
import Dashboard from './components/Dashboard'
import Settings from './components/Settings'
import GlobalSearch from './components/GlobalSearch'
import QuickCapture from './components/QuickCapture'
import DiceRoller from './components/DiceRoller'
import SessionExport from './components/SessionExport'
import AmbientControl from './components/AmbientControl'

export default function App(): React.ReactElement {
  const app = useAppState()
  const mod = platformMod()

  const [searchOpen, setSearchOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [diceOpen, setDiceOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)

  // Any modal being open should probably close if another opens. Keep it simple:
  // each open call closes the others to avoid stacked overlays.
  const openSearch = useCallback(() => {
    setQuickOpen(false)
    setDiceOpen(false)
    setExportOpen(false)
    setSearchOpen(true)
  }, [])
  const openQuick = useCallback(() => {
    setSearchOpen(false)
    setDiceOpen(false)
    setExportOpen(false)
    setQuickOpen(true)
  }, [])
  const openDice = useCallback(() => {
    setSearchOpen(false)
    setQuickOpen(false)
    setExportOpen(false)
    setDiceOpen(true)
  }, [])
  const openExport = useCallback(() => {
    setSearchOpen(false)
    setQuickOpen(false)
    setDiceOpen(false)
    setExportOpen(true)
  }, [])

  useShortcut(
    { key: 'k', ctrl: mod.ctrl, meta: mod.meta, allowInInputs: true },
    (e) => {
      if (!app.campaign) return
      e.preventDefault()
      openSearch()
    }
  )
  useShortcut(
    { key: 'n', ctrl: mod.ctrl, meta: mod.meta, shift: true, allowInInputs: true },
    (e) => {
      if (!app.campaign) return
      e.preventDefault()
      openQuick()
    }
  )
  useShortcut(
    { key: 'd', ctrl: mod.ctrl, meta: mod.meta, allowInInputs: true },
    (e) => {
      if (!app.campaign) return
      e.preventDefault()
      openDice()
    }
  )
  useShortcut(
    { key: 'e', ctrl: mod.ctrl, meta: mod.meta, shift: true, allowInInputs: true },
    (e) => {
      if (!app.campaign) return
      e.preventDefault()
      openExport()
    }
  )

  if (!app.ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-slate-400">
        <span className="text-sm">Loading…</span>
      </div>
    )
  }

  const showSidebar = app.campaign && (app.view === 'scene' || app.view === 'dashboard')

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      <TopBar
        onOpenQuickCapture={openQuick}
        onOpenSearch={openSearch}
        onOpenDice={openDice}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {showSidebar && <Sidebar />}

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {!app.campaign && app.view !== 'settings' && <CampaignPicker />}

          {app.view === 'settings' && <Settings />}

          {app.campaign && app.view === 'scene' && <SceneView />}
          {app.campaign && app.view === 'dashboard' && <Dashboard />}
          {app.campaign && app.view === 'npcs' && <NpcDatabase />}
          {app.campaign && app.view === 'pcs' && <PcTracker />}
          {app.campaign && app.view === 'handouts' && <HandoutManager />}
        </main>
      </div>

      {app.campaign && <AmbientControl />}

      <StatusBar onOpenExport={openExport} />

      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
      <QuickCapture open={quickOpen} onClose={() => setQuickOpen(false)} />
      <DiceRoller open={diceOpen} onClose={() => setDiceOpen(false)} />
      <SessionExport open={exportOpen} onClose={() => setExportOpen(false)} />

      {app.error && (
        <div className="pointer-events-none fixed bottom-10 right-4 z-40 max-w-sm rounded-md border border-rose-700 bg-rose-950/90 p-3 text-xs text-rose-100 shadow-xl">
          <div className="font-semibold">Last error</div>
          <div className="whitespace-pre-wrap">{app.error}</div>
        </div>
      )}
    </div>
  )
}

function StatusBar({ onOpenExport }: { onOpenExport: () => void }): React.ReactElement {
  const app = useAppState()
  return (
    <footer className="flex items-center justify-between border-t border-slate-800 bg-slate-900/80 px-3 py-1 text-[10px] text-slate-500">
      <span>
        {app.campaign ? (
          <>
            mode: <span className="text-slate-300">{app.mode}</span>
            {' · '}
            {app.lastSavedAt ? (
              <>saved {new Date(app.lastSavedAt).toLocaleTimeString()}</>
            ) : (
              <>no saves yet</>
            )}
          </>
        ) : (
          <>offline · data stays on this machine</>
        )}
      </span>
      <span className="flex items-center gap-3">
        {app.campaign && (
          <button onClick={onOpenExport} className="hover:text-amber-200">
            export recap…
          </button>
        )}
        <span className="text-slate-600">
          Ctrl/Cmd+K search · Ctrl/Cmd+Shift+N note · Ctrl/Cmd+D dice
        </span>
      </span>
    </footer>
  )
}

/**
 * App-wide state, campaign data, session state, PCs.
 *
 * Why a single context vs. separate stores: the data is small (a campaign is
 * a few dozen scenes) and everything is loaded at once when a campaign opens.
 * Splitting into smaller stores would add plumbing without real perf benefit.
 *
 * Autosave: any mutation updates local state immediately, then debounces a
 * write to disk at 300ms. If the app quits before the debounce fires, the
 * `beforeunload` handler flushes pending saves.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import type {
  AppSettings,
  Campaign,
  CampaignMeta,
  Handout,
  NPC,
  PC,
  PCsFile,
  QuickNote,
  Scene,
  SessionRecapEntry,
  SessionState,
  SfxEntry,
  Act,
  AmbientTrack
} from '../../../shared/types'
import { makeId, uniqueId } from '../utils/ids'
import { debounce } from '../utils/debounce'

export type Mode = 'prep' | 'session'
export type View =
  | 'picker'
  | 'scene'
  | 'dashboard'
  | 'npcs'
  | 'pcs'
  | 'handouts'
  | 'settings'

interface AppStateValue {
  ready: boolean
  mode: Mode
  view: View
  settings: AppSettings
  dataFolder: string
  campaignList: CampaignMeta[]
  campaignId: string | null
  campaign: Campaign | null
  sessionState: SessionState | null
  pcs: PCsFile | null
  /** Files found in <data>/audio/sfx/ at last scan. */
  availableSfxFiles: string[]
  availableAmbientFiles: string[]
  availableHandoutFiles: string[]
  lastSavedAt: string | null
  error: string | null

  // -- mode / view
  setMode(next: Mode): void
  setView(next: View): void

  // -- campaign lifecycle
  refreshCampaignList(): Promise<void>
  selectCampaign(id: string): Promise<void>
  leaveCampaign(): void
  createCampaign(title: string): Promise<void>
  deleteCampaign(id: string): Promise<void>
  rescanMedia(): Promise<void>

  // -- settings
  updateSettings(patch: Partial<AppSettings>): Promise<void>
  setDataFolder(p: string): Promise<void>

  // -- campaign mutations (Prep-only where noted)
  updateCampaignMeta(patch: Partial<Pick<Campaign, 'title' | 'prep_notes_markdown'>>): void
  addAct(title: string): string
  updateAct(id: string, patch: Partial<Act>): void
  deleteAct(id: string): void
  addScene(actId: string, title: string): string
  updateScene(id: string, patch: Partial<Scene>): void
  deleteScene(id: string): void
  moveScene(sceneId: string, toActId: string, toIndex: number): void
  addNpc(name: string): string
  updateNpc(id: string, patch: Partial<NPC>): void
  deleteNpc(id: string): void
  addHandout(title: string): string
  updateHandout(id: string, patch: Partial<Handout>): void
  deleteHandout(id: string): void
  addAmbientTrack(label: string, file: string): string
  deleteAmbientTrack(id: string): void

  // -- per-scene media / refs
  addSfxToScene(sceneId: string, label: string, file: string): void
  removeSfxFromScene(sceneId: string, sfxId: string): void
  toggleHandoutOnScene(sceneId: string, handoutId: string): void
  toggleNpcOnScene(sceneId: string, npcId: string): void

  // -- session-state mutations (usable in Session mode too)
  setActiveScene(sceneId: string | undefined): void
  toggleHandoutGiven(handoutId: string): void
  setHandoutGiven(handoutId: string, given: boolean): void
  addQuickNote(text: string, sceneId?: string): void
  deleteQuickNote(id: string): void
  addRecapEntry(text: string, sceneId?: string): void
  deleteRecapEntry(id: string): void
  setAmbient(trackId: string | undefined, volume?: number): void
  setAmbientVolume(volume: number): void

  // -- PCs
  addPc(name: string): string
  updatePc(id: string, patch: Partial<PC>): void
  deletePc(id: string): void
  adjustPcStat(
    id: string,
    stat: 'hp' | 'wp' | 'san',
    field: 'current' | 'max',
    delta: number
  ): void
  setPcStat(
    id: string,
    stat: 'hp' | 'wp' | 'san',
    field: 'current' | 'max',
    value: number
  ): void

  flushPendingSaves(): void
}

const Ctx = createContext<AppStateValue | null>(null)

export function useAppState(): AppStateValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAppState must be used inside AppStateProvider')
  return v
}

export function AppStateProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<Mode>('prep')
  const [view, setView] = useState<View>('picker')
  const [settings, setSettings] = useState<AppSettings>({})
  const [dataFolder, setDataFolderState] = useState('')
  const [campaignList, setCampaignList] = useState<CampaignMeta[]>([])
  const [campaignId, setCampaignId] = useState<string | null>(null)
  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const [sessionState, setSessionState] = useState<SessionState | null>(null)
  const [pcs, setPcs] = useState<PCsFile | null>(null)
  const [availableSfxFiles, setAvailableSfxFiles] = useState<string[]>([])
  const [availableAmbientFiles, setAvailableAmbientFiles] = useState<string[]>([])
  const [availableHandoutFiles, setAvailableHandoutFiles] = useState<string[]>([])
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // We keep the current values in refs so the debounced savers read fresh data
  // even if React has re-rendered since they were queued.
  const campaignRef = useRef<Campaign | null>(null)
  campaignRef.current = campaign
  const sessionRef = useRef<SessionState | null>(null)
  sessionRef.current = sessionState
  const pcsRef = useRef<PCsFile | null>(null)
  pcsRef.current = pcs
  const campaignIdRef = useRef<string | null>(null)
  campaignIdRef.current = campaignId

  // Debounced savers keyed by file. Recreated on campaign switch so they
  // don't fire against the wrong campaign.
  const saversRef = useRef<{
    campaign: ReturnType<typeof debounce<[]>>
    session: ReturnType<typeof debounce<[]>>
    pcs: ReturnType<typeof debounce<[]>>
  } | null>(null)

  const rebuildSavers = useCallback((id: string) => {
    saversRef.current = {
      campaign: debounce(async () => {
        const c = campaignRef.current
        if (!c || campaignIdRef.current !== id) return
        try {
          await window.api.fs.writeCampaign(id, c)
          setLastSavedAt(new Date().toISOString())
        } catch (err) {
          setError(`Save failed (campaign): ${(err as Error).message}`)
        }
      }, 300),
      session: debounce(async () => {
        const s = sessionRef.current
        if (!s || campaignIdRef.current !== id) return
        try {
          await window.api.fs.writeSessionState(id, s)
          setLastSavedAt(new Date().toISOString())
        } catch (err) {
          setError(`Save failed (session): ${(err as Error).message}`)
        }
      }, 300),
      pcs: debounce(async () => {
        const p = pcsRef.current
        if (!p || campaignIdRef.current !== id) return
        try {
          await window.api.fs.writePCs(id, p)
          setLastSavedAt(new Date().toISOString())
        } catch (err) {
          setError(`Save failed (pcs): ${(err as Error).message}`)
        }
      }, 300)
    }
  }, [])

  const queueSaveCampaign = useCallback(() => {
    saversRef.current?.campaign.call()
  }, [])
  const queueSaveSession = useCallback(() => {
    saversRef.current?.session.call()
  }, [])
  const queueSavePcs = useCallback(() => {
    saversRef.current?.pcs.call()
  }, [])

  const flushPendingSaves = useCallback(() => {
    saversRef.current?.campaign.flush()
    saversRef.current?.session.flush()
    saversRef.current?.pcs.flush()
  }, [])

  // Boot sequence: load settings, data folder, campaign list, media lists.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [s, df, cl, sfx, amb, ho] = await Promise.all([
          window.api.settings.get(),
          window.api.fs.getDataFolder(),
          window.api.fs.listCampaigns(),
          window.api.fs.listSfxFiles(),
          window.api.fs.listAmbientFiles(),
          window.api.fs.listHandoutFiles()
        ])
        if (cancelled) return
        setSettings(s)
        setDataFolderState(df)
        setCampaignList(cl)
        setAvailableSfxFiles(sfx)
        setAvailableAmbientFiles(amb)
        setAvailableHandoutFiles(ho)
        setReady(true)
      } catch (err) {
        setError(`Startup failed: ${(err as Error).message}`)
        setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Flush saves on window close.
  useEffect(() => {
    const handler = (): void => flushPendingSaves()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [flushPendingSaves])

  // ---- helpers -----------------------------------------------------------

  const refreshCampaignList = useCallback(async () => {
    const cl = await window.api.fs.listCampaigns()
    setCampaignList(cl)
  }, [])

  const rescanMedia = useCallback(async () => {
    const [sfx, amb, ho] = await Promise.all([
      window.api.fs.listSfxFiles(),
      window.api.fs.listAmbientFiles(),
      window.api.fs.listHandoutFiles()
    ])
    setAvailableSfxFiles(sfx)
    setAvailableAmbientFiles(amb)
    setAvailableHandoutFiles(ho)
  }, [])

  const selectCampaign = useCallback(
    async (id: string) => {
      flushPendingSaves()
      try {
        const [c, s, p] = await Promise.all([
          window.api.fs.readCampaign(id),
          window.api.fs.readSessionState(id),
          window.api.fs.readPCs(id)
        ])
        setCampaignId(id)
        setCampaign(c)
        setSessionState(s)
        setPcs(p)
        rebuildSavers(id)
        setView('scene')
      } catch (err) {
        setError(`Failed to open campaign: ${(err as Error).message}`)
      }
    },
    [flushPendingSaves, rebuildSavers]
  )

  const leaveCampaign = useCallback(() => {
    flushPendingSaves()
    setCampaignId(null)
    setCampaign(null)
    setSessionState(null)
    setPcs(null)
    setView('picker')
  }, [flushPendingSaves])

  const createCampaign = useCallback(
    async (title: string) => {
      const taken = new Set(campaignList.map((c) => c.id))
      const id = uniqueId(taken, title)
      await window.api.fs.createCampaign(id, title)
      await refreshCampaignList()
      await selectCampaign(id)
    },
    [campaignList, refreshCampaignList, selectCampaign]
  )

  const deleteCampaign = useCallback(
    async (id: string) => {
      if (campaignId === id) leaveCampaign()
      await window.api.fs.deleteCampaign(id)
      await refreshCampaignList()
    },
    [campaignId, leaveCampaign, refreshCampaignList]
  )

  const updateSettingsFn = useCallback(async (patch: Partial<AppSettings>) => {
    const next = await window.api.settings.update(patch)
    setSettings(next)
  }, [])

  const setDataFolder = useCallback(
    async (p: string) => {
      await window.api.fs.setDataFolder(p)
      const df = await window.api.fs.getDataFolder()
      setDataFolderState(df)
      await refreshCampaignList()
      await rescanMedia()
    },
    [refreshCampaignList, rescanMedia]
  )

  // ---- campaign mutators -------------------------------------------------

  const mutateCampaign = useCallback(
    (mut: (c: Campaign) => Campaign) => {
      setCampaign((prev) => {
        if (!prev) return prev
        const next = mut(prev)
        queueSaveCampaign()
        return next
      })
    },
    [queueSaveCampaign]
  )

  const mutateSession = useCallback(
    (mut: (s: SessionState) => SessionState) => {
      setSessionState((prev) => {
        if (!prev) return prev
        const next = mut(prev)
        queueSaveSession()
        return next
      })
    },
    [queueSaveSession]
  )

  const mutatePcs = useCallback(
    (mut: (p: PCsFile) => PCsFile) => {
      setPcs((prev) => {
        if (!prev) return prev
        const next = mut(prev)
        queueSavePcs()
        return next
      })
    },
    [queueSavePcs]
  )

  const updateCampaignMeta: AppStateValue['updateCampaignMeta'] = useCallback(
    (patch) => mutateCampaign((c) => ({ ...c, ...patch })),
    [mutateCampaign]
  )

  const addAct: AppStateValue['addAct'] = useCallback(
    (title) => {
      let newId = ''
      mutateCampaign((c) => {
        const id = uniqueId(Object.keys(c.acts), title || 'act')
        newId = id
        const act: Act = { id, title: title || 'New act', scene_order: [] }
        return {
          ...c,
          acts: { ...c.acts, [id]: act },
          act_order: [...c.act_order, id]
        }
      })
      return newId
    },
    [mutateCampaign]
  )

  const updateAct: AppStateValue['updateAct'] = useCallback(
    (id, patch) =>
      mutateCampaign((c) =>
        c.acts[id]
          ? { ...c, acts: { ...c.acts, [id]: { ...c.acts[id], ...patch } } }
          : c
      ),
    [mutateCampaign]
  )

  const deleteAct: AppStateValue['deleteAct'] = useCallback(
    (id) =>
      mutateCampaign((c) => {
        const act = c.acts[id]
        if (!act) return c
        const nextActs = { ...c.acts }
        delete nextActs[id]
        const nextScenes = { ...c.scenes }
        for (const sid of act.scene_order) delete nextScenes[sid]
        return {
          ...c,
          acts: nextActs,
          scenes: nextScenes,
          act_order: c.act_order.filter((a) => a !== id)
        }
      }),
    [mutateCampaign]
  )

  const addScene: AppStateValue['addScene'] = useCallback(
    (actId, title) => {
      let newId = ''
      mutateCampaign((c) => {
        if (!c.acts[actId]) return c
        const id = uniqueId(Object.keys(c.scenes), title || 'scene')
        newId = id
        const scene: Scene = { id, title: title || 'New scene' }
        return {
          ...c,
          scenes: { ...c.scenes, [id]: scene },
          acts: {
            ...c.acts,
            [actId]: { ...c.acts[actId], scene_order: [...c.acts[actId].scene_order, id] }
          }
        }
      })
      return newId
    },
    [mutateCampaign]
  )

  const updateScene: AppStateValue['updateScene'] = useCallback(
    (id, patch) =>
      mutateCampaign((c) =>
        c.scenes[id]
          ? { ...c, scenes: { ...c.scenes, [id]: { ...c.scenes[id], ...patch } } }
          : c
      ),
    [mutateCampaign]
  )

  const deleteScene: AppStateValue['deleteScene'] = useCallback(
    (id) =>
      mutateCampaign((c) => {
        if (!c.scenes[id]) return c
        const nextScenes = { ...c.scenes }
        delete nextScenes[id]
        const nextActs: Record<string, Act> = {}
        for (const [aid, a] of Object.entries(c.acts)) {
          nextActs[aid] = { ...a, scene_order: a.scene_order.filter((s) => s !== id) }
        }
        return { ...c, scenes: nextScenes, acts: nextActs }
      }),
    [mutateCampaign]
  )

  const moveScene: AppStateValue['moveScene'] = useCallback(
    (sceneId, toActId, toIndex) =>
      mutateCampaign((c) => {
        if (!c.scenes[sceneId] || !c.acts[toActId]) return c
        const nextActs: Record<string, Act> = {}
        for (const [aid, a] of Object.entries(c.acts)) {
          nextActs[aid] = { ...a, scene_order: a.scene_order.filter((s) => s !== sceneId) }
        }
        const target = nextActs[toActId]
        const clamped = Math.max(0, Math.min(toIndex, target.scene_order.length))
        const newOrder = [...target.scene_order]
        newOrder.splice(clamped, 0, sceneId)
        nextActs[toActId] = { ...target, scene_order: newOrder }
        return { ...c, acts: nextActs }
      }),
    [mutateCampaign]
  )

  const addNpc: AppStateValue['addNpc'] = useCallback(
    (name) => {
      let newId = ''
      mutateCampaign((c) => {
        const id = uniqueId(Object.keys(c.npcs), name || 'npc')
        newId = id
        const npc: NPC = { id, name: name || 'New NPC' }
        return { ...c, npcs: { ...c.npcs, [id]: npc } }
      })
      return newId
    },
    [mutateCampaign]
  )

  const updateNpc: AppStateValue['updateNpc'] = useCallback(
    (id, patch) =>
      mutateCampaign((c) =>
        c.npcs[id]
          ? { ...c, npcs: { ...c.npcs, [id]: { ...c.npcs[id], ...patch } } }
          : c
      ),
    [mutateCampaign]
  )

  const deleteNpc: AppStateValue['deleteNpc'] = useCallback(
    (id) =>
      mutateCampaign((c) => {
        if (!c.npcs[id]) return c
        const nextNpcs = { ...c.npcs }
        delete nextNpcs[id]
        // Also scrub from any scene.npcs lists
        const nextScenes: Record<string, Scene> = {}
        for (const [sid, s] of Object.entries(c.scenes)) {
          nextScenes[sid] = { ...s, npcs: (s.npcs ?? []).filter((n) => n !== id) }
        }
        return { ...c, npcs: nextNpcs, scenes: nextScenes }
      }),
    [mutateCampaign]
  )

  const addHandout: AppStateValue['addHandout'] = useCallback(
    (title) => {
      let newId = ''
      mutateCampaign((c) => {
        const id = uniqueId(Object.keys(c.handouts), title || 'handout')
        newId = id
        const handout: Handout = { id, title: title || 'New handout' }
        return { ...c, handouts: { ...c.handouts, [id]: handout } }
      })
      return newId
    },
    [mutateCampaign]
  )

  const updateHandout: AppStateValue['updateHandout'] = useCallback(
    (id, patch) =>
      mutateCampaign((c) =>
        c.handouts[id]
          ? { ...c, handouts: { ...c.handouts, [id]: { ...c.handouts[id], ...patch } } }
          : c
      ),
    [mutateCampaign]
  )

  const deleteHandout: AppStateValue['deleteHandout'] = useCallback(
    (id) =>
      mutateCampaign((c) => {
        if (!c.handouts[id]) return c
        const nextHandouts = { ...c.handouts }
        delete nextHandouts[id]
        // Scrub from any scene.handouts
        const nextScenes: Record<string, Scene> = {}
        for (const [sid, s] of Object.entries(c.scenes)) {
          nextScenes[sid] = { ...s, handouts: (s.handouts ?? []).filter((h) => h !== id) }
        }
        return { ...c, handouts: nextHandouts, scenes: nextScenes }
      }),
    [mutateCampaign]
  )

  const addAmbientTrack: AppStateValue['addAmbientTrack'] = useCallback(
    (label, file) => {
      let newId = ''
      mutateCampaign((c) => {
        const existing = c.ambient_tracks ?? {}
        const id = uniqueId(Object.keys(existing), label || 'ambient')
        newId = id
        const track: AmbientTrack = { id, label: label || file, file }
        return { ...c, ambient_tracks: { ...existing, [id]: track } }
      })
      return newId
    },
    [mutateCampaign]
  )

  const deleteAmbientTrack: AppStateValue['deleteAmbientTrack'] = useCallback(
    (id) =>
      mutateCampaign((c) => {
        const existing = c.ambient_tracks ?? {}
        if (!existing[id]) return c
        const next = { ...existing }
        delete next[id]
        return { ...c, ambient_tracks: next }
      }),
    [mutateCampaign]
  )

  const addSfxToScene: AppStateValue['addSfxToScene'] = useCallback(
    (sceneId, label, file) =>
      mutateCampaign((c) => {
        if (!c.scenes[sceneId]) return c
        const entry: SfxEntry = { id: makeId('sfx'), label: label || file, file }
        const nextSfx = [...(c.scenes[sceneId].sfx ?? []), entry]
        return {
          ...c,
          scenes: { ...c.scenes, [sceneId]: { ...c.scenes[sceneId], sfx: nextSfx } }
        }
      }),
    [mutateCampaign]
  )

  const removeSfxFromScene: AppStateValue['removeSfxFromScene'] = useCallback(
    (sceneId, sfxId) =>
      mutateCampaign((c) => {
        if (!c.scenes[sceneId]) return c
        const nextSfx = (c.scenes[sceneId].sfx ?? []).filter((s) => s.id !== sfxId)
        return {
          ...c,
          scenes: { ...c.scenes, [sceneId]: { ...c.scenes[sceneId], sfx: nextSfx } }
        }
      }),
    [mutateCampaign]
  )

  const toggleHandoutOnScene: AppStateValue['toggleHandoutOnScene'] = useCallback(
    (sceneId, handoutId) =>
      mutateCampaign((c) => {
        const scene = c.scenes[sceneId]
        if (!scene) return c
        const set = new Set(scene.handouts ?? [])
        if (set.has(handoutId)) set.delete(handoutId)
        else set.add(handoutId)
        return {
          ...c,
          scenes: { ...c.scenes, [sceneId]: { ...scene, handouts: [...set] } }
        }
      }),
    [mutateCampaign]
  )

  const toggleNpcOnScene: AppStateValue['toggleNpcOnScene'] = useCallback(
    (sceneId, npcId) =>
      mutateCampaign((c) => {
        const scene = c.scenes[sceneId]
        if (!scene) return c
        const set = new Set(scene.npcs ?? [])
        if (set.has(npcId)) set.delete(npcId)
        else set.add(npcId)
        return {
          ...c,
          scenes: { ...c.scenes, [sceneId]: { ...scene, npcs: [...set] } }
        }
      }),
    [mutateCampaign]
  )

  // ---- session mutators --------------------------------------------------

  const setActiveScene: AppStateValue['setActiveScene'] = useCallback(
    (sceneId) => mutateSession((s) => ({ ...s, active_scene_id: sceneId })),
    [mutateSession]
  )

  const toggleHandoutGiven: AppStateValue['toggleHandoutGiven'] = useCallback(
    (handoutId) =>
      mutateSession((s) => ({
        ...s,
        handouts_given: { ...s.handouts_given, [handoutId]: !s.handouts_given[handoutId] }
      })),
    [mutateSession]
  )

  const setHandoutGiven: AppStateValue['setHandoutGiven'] = useCallback(
    (handoutId, given) =>
      mutateSession((s) => ({
        ...s,
        handouts_given: { ...s.handouts_given, [handoutId]: given }
      })),
    [mutateSession]
  )

  const addQuickNote: AppStateValue['addQuickNote'] = useCallback(
    (text, sceneId) =>
      mutateSession((s) => {
        const entry: QuickNote = {
          id: makeId('qn'),
          at: new Date().toISOString(),
          scene_id: sceneId,
          text
        }
        return { ...s, quick_notes: [...s.quick_notes, entry] }
      }),
    [mutateSession]
  )

  const deleteQuickNote: AppStateValue['deleteQuickNote'] = useCallback(
    (id) =>
      mutateSession((s) => ({ ...s, quick_notes: s.quick_notes.filter((n) => n.id !== id) })),
    [mutateSession]
  )

  const addRecapEntry: AppStateValue['addRecapEntry'] = useCallback(
    (text, sceneId) =>
      mutateSession((s) => {
        const entry: SessionRecapEntry = {
          id: makeId('r'),
          at: new Date().toISOString(),
          scene_id: sceneId,
          text
        }
        return { ...s, recap: [...s.recap, entry] }
      }),
    [mutateSession]
  )

  const deleteRecapEntry: AppStateValue['deleteRecapEntry'] = useCallback(
    (id) => mutateSession((s) => ({ ...s, recap: s.recap.filter((r) => r.id !== id) })),
    [mutateSession]
  )

  const setAmbient: AppStateValue['setAmbient'] = useCallback(
    (trackId, volume) =>
      mutateSession((s) => ({
        ...s,
        ambient_track_id: trackId,
        ambient_volume: volume ?? s.ambient_volume
      })),
    [mutateSession]
  )

  const setAmbientVolume: AppStateValue['setAmbientVolume'] = useCallback(
    (volume) => mutateSession((s) => ({ ...s, ambient_volume: volume })),
    [mutateSession]
  )

  // ---- PC mutators -------------------------------------------------------

  const addPc: AppStateValue['addPc'] = useCallback(
    (name) => {
      let newId = ''
      mutatePcs((p) => {
        const id = uniqueId(Object.keys(p.pcs), name || 'pc')
        newId = id
        const pc: PC = {
          id,
          name: name || 'New PC',
          hp: { current: 10, max: 10 },
          wp: { current: 10, max: 10 },
          san: { current: 50, max: 50 },
          breaking_point: 45,
          bonds: []
        }
        return { order: [...p.order, id], pcs: { ...p.pcs, [id]: pc } }
      })
      return newId
    },
    [mutatePcs]
  )

  const updatePc: AppStateValue['updatePc'] = useCallback(
    (id, patch) =>
      mutatePcs((p) =>
        p.pcs[id] ? { ...p, pcs: { ...p.pcs, [id]: { ...p.pcs[id], ...patch } } } : p
      ),
    [mutatePcs]
  )

  const deletePc: AppStateValue['deletePc'] = useCallback(
    (id) =>
      mutatePcs((p) => {
        if (!p.pcs[id]) return p
        const next = { ...p.pcs }
        delete next[id]
        return { order: p.order.filter((x) => x !== id), pcs: next }
      }),
    [mutatePcs]
  )

  const adjustPcStat: AppStateValue['adjustPcStat'] = useCallback(
    (id, stat, field, delta) =>
      mutatePcs((p) => {
        const pc = p.pcs[id]
        if (!pc) return p
        const current = pc[stat] ?? { current: 0, max: 0 }
        const next = { ...current, [field]: (current[field] ?? 0) + delta }
        return { ...p, pcs: { ...p.pcs, [id]: { ...pc, [stat]: next } } }
      }),
    [mutatePcs]
  )

  const setPcStat: AppStateValue['setPcStat'] = useCallback(
    (id, stat, field, value) =>
      mutatePcs((p) => {
        const pc = p.pcs[id]
        if (!pc) return p
        const current = pc[stat] ?? { current: 0, max: 0 }
        const next = { ...current, [field]: value }
        return { ...p, pcs: { ...p.pcs, [id]: { ...pc, [stat]: next } } }
      }),
    [mutatePcs]
  )

  const value = useMemo<AppStateValue>(
    () => ({
      ready,
      mode,
      view,
      settings,
      dataFolder,
      campaignList,
      campaignId,
      campaign,
      sessionState,
      pcs,
      availableSfxFiles,
      availableAmbientFiles,
      availableHandoutFiles,
      lastSavedAt,
      error,
      setMode,
      setView,
      refreshCampaignList,
      selectCampaign,
      leaveCampaign,
      createCampaign,
      deleteCampaign,
      rescanMedia,
      updateSettings: updateSettingsFn,
      setDataFolder,
      updateCampaignMeta,
      addAct,
      updateAct,
      deleteAct,
      addScene,
      updateScene,
      deleteScene,
      moveScene,
      addNpc,
      updateNpc,
      deleteNpc,
      addHandout,
      updateHandout,
      deleteHandout,
      addAmbientTrack,
      deleteAmbientTrack,
      addSfxToScene,
      removeSfxFromScene,
      toggleHandoutOnScene,
      toggleNpcOnScene,
      setActiveScene,
      toggleHandoutGiven,
      setHandoutGiven,
      addQuickNote,
      deleteQuickNote,
      addRecapEntry,
      deleteRecapEntry,
      setAmbient,
      setAmbientVolume,
      addPc,
      updatePc,
      deletePc,
      adjustPcStat,
      setPcStat,
      flushPendingSaves
    }),
    [
      ready,
      mode,
      view,
      settings,
      dataFolder,
      campaignList,
      campaignId,
      campaign,
      sessionState,
      pcs,
      availableSfxFiles,
      availableAmbientFiles,
      availableHandoutFiles,
      lastSavedAt,
      error,
      refreshCampaignList,
      selectCampaign,
      leaveCampaign,
      createCampaign,
      deleteCampaign,
      rescanMedia,
      updateSettingsFn,
      setDataFolder,
      updateCampaignMeta,
      addAct,
      updateAct,
      deleteAct,
      addScene,
      updateScene,
      deleteScene,
      moveScene,
      addNpc,
      updateNpc,
      deleteNpc,
      addHandout,
      updateHandout,
      deleteHandout,
      addAmbientTrack,
      deleteAmbientTrack,
      addSfxToScene,
      removeSfxFromScene,
      toggleHandoutOnScene,
      toggleNpcOnScene,
      setActiveScene,
      toggleHandoutGiven,
      setHandoutGiven,
      addQuickNote,
      deleteQuickNote,
      addRecapEntry,
      deleteRecapEntry,
      setAmbient,
      setAmbientVolume,
      addPc,
      updatePc,
      deletePc,
      adjustPcStat,
      setPcStat,
      flushPendingSaves
    ]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

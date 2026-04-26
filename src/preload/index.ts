import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  AppSettings,
  Campaign,
  CampaignMeta,
  PCsFile,
  SessionState
} from '../shared/types'

/**
 * Narrow, typed API surface exposed to the renderer. Channel names here mirror
 * `src/main/ipc.ts`. The renderer sees this as `window.api`.
 */
const api = {
  fs: {
    ensureFolders: (): Promise<void> => ipcRenderer.invoke('fs.ensureFolders'),
    getDataFolder: (): Promise<string> => ipcRenderer.invoke('fs.getDataFolder'),
    setDataFolder: (p: string): Promise<string> => ipcRenderer.invoke('fs.setDataFolder', p),
    listCampaigns: (): Promise<CampaignMeta[]> => ipcRenderer.invoke('fs.listCampaigns'),
    createCampaign: (id: string, title: string): Promise<Campaign> =>
      ipcRenderer.invoke('fs.createCampaign', id, title),
    deleteCampaign: (id: string): Promise<void> => ipcRenderer.invoke('fs.deleteCampaign', id),
    readCampaign: (id: string): Promise<Campaign> => ipcRenderer.invoke('fs.readCampaign', id),
    writeCampaign: (id: string, data: Campaign): Promise<void> =>
      ipcRenderer.invoke('fs.writeCampaign', id, data),
    readSessionState: (id: string): Promise<SessionState> =>
      ipcRenderer.invoke('fs.readSessionState', id),
    writeSessionState: (id: string, data: SessionState): Promise<void> =>
      ipcRenderer.invoke('fs.writeSessionState', id, data),
    readPCs: (id: string): Promise<PCsFile> => ipcRenderer.invoke('fs.readPCs', id),
    writePCs: (id: string, data: PCsFile): Promise<void> =>
      ipcRenderer.invoke('fs.writePCs', id, data),
    writeRecap: (campaignId: string, markdown: string): Promise<string> =>
      ipcRenderer.invoke('fs.writeRecap', campaignId, markdown),
    listSfxFiles: (): Promise<string[]> => ipcRenderer.invoke('fs.listSfxFiles'),
    listAmbientFiles: (): Promise<string[]> => ipcRenderer.invoke('fs.listAmbientFiles'),
    listHandoutFiles: (): Promise<string[]> => ipcRenderer.invoke('fs.listHandoutFiles'),
    mediaExists: (kind: 'sfx' | 'ambient' | 'handouts', rel: string): Promise<boolean> =>
      ipcRenderer.invoke('fs.mediaExists', kind, rel),
    resolveMediaUrl: (kind: 'sfx' | 'ambient' | 'handouts', rel: string): Promise<string> =>
      ipcRenderer.invoke('fs.resolveMediaUrl', kind, rel)
  },
  shell: {
    openExternal: (uri: string): Promise<void> =>
      ipcRenderer.invoke('shell.openExternal', uri),
    openHandout: (rel: string): Promise<void> => ipcRenderer.invoke('shell.openHandout', rel),
    revealInFolder: (target: string): Promise<void> =>
      ipcRenderer.invoke('shell.revealInFolder', target)
  },
  dialog: {
    pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog.pickFolder')
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke('settings.get'),
    update: (patch: Partial<AppSettings>): Promise<AppSettings> =>
      ipcRenderer.invoke('settings.update', patch)
  },
  app: {
    getUserDataFolder: (): Promise<string> => ipcRenderer.invoke('app.getUserDataFolder')
  }
}

export type Api = typeof api

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // Context isolation is always enabled in our main.ts BrowserWindow config;
  // this branch exists only as a safety net for ad-hoc debug windows.
  ;(window as unknown as { electron: typeof electronAPI }).electron = electronAPI
  ;(window as unknown as { api: Api }).api = api
}

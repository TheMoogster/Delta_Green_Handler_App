/**
 * IPC handlers.
 *
 * Channel naming: dot-separated, namespaced by concern.
 *   fs.*       — file system reads/writes
 *   shell.*    — OS shell actions (open URIs, reveal files)
 *   dialog.*   — native dialogs
 *
 * Every handler is registered here in one place so the surface area is easy
 * to audit. The preload script exposes only what's listed in channels.ts.
 */

import { ipcMain, shell, dialog, BrowserWindow } from 'electron'
import * as path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Campaign, PCsFile, SessionState, AppSettings } from '../shared/types'
import {
  listCampaigns,
  createCampaign,
  deleteCampaign,
  readCampaign,
  writeCampaign,
  readSessionState,
  writeSessionState,
  readPCs,
  writePCs,
  listSfxFiles,
  listAmbientFiles,
  listHandoutFiles,
  resolveMediaPath,
  mediaExists,
  getDataFolder,
  setDataFolder,
  ensureFolders,
  writeRecap
} from './fs-store'
import { getSettings, updateSettings } from './settings'

export function registerIpc(): void {
  ipcMain.handle('fs.ensureFolders', async () => {
    await ensureFolders()
  })

  ipcMain.handle('fs.getDataFolder', () => getDataFolder())

  ipcMain.handle('fs.setDataFolder', async (_e, newPath: string) => {
    await setDataFolder(newPath)
    return getDataFolder()
  })

  ipcMain.handle('fs.listCampaigns', () => listCampaigns())

  ipcMain.handle('fs.createCampaign', async (_e, id: string, title: string) => {
    return createCampaign(id, title)
  })

  ipcMain.handle('fs.deleteCampaign', async (_e, id: string) => {
    await deleteCampaign(id)
  })

  ipcMain.handle('fs.readCampaign', (_e, id: string) => readCampaign(id))
  ipcMain.handle('fs.writeCampaign', async (_e, id: string, data: Campaign) => {
    await writeCampaign(id, data)
  })

  ipcMain.handle('fs.readSessionState', (_e, id: string) => readSessionState(id))
  ipcMain.handle('fs.writeSessionState', async (_e, id: string, data: SessionState) => {
    await writeSessionState(id, data)
  })

  ipcMain.handle('fs.readPCs', (_e, id: string) => readPCs(id))
  ipcMain.handle('fs.writePCs', async (_e, id: string, data: PCsFile) => {
    await writePCs(id, data)
  })

  ipcMain.handle('fs.writeRecap', async (_e, campaignId: string, markdown: string) => {
    const absPath = await writeRecap(campaignId, markdown)
    return absPath
  })

  ipcMain.handle('fs.listSfxFiles', () => listSfxFiles())
  ipcMain.handle('fs.listAmbientFiles', () => listAmbientFiles())
  ipcMain.handle('fs.listHandoutFiles', () => listHandoutFiles())

  ipcMain.handle(
    'fs.mediaExists',
    async (_e, kind: 'sfx' | 'ambient' | 'handouts', rel: string) => mediaExists(kind, rel)
  )

  /**
   * Returns a file:// URL the renderer can use in <audio>/<img> tags for
   * local media. We never send raw file contents over IPC — that would be
   * slow and would lose streaming.
   */
  ipcMain.handle(
    'fs.resolveMediaUrl',
    (_e, kind: 'sfx' | 'ambient' | 'handouts', rel: string) => {
      const abs = resolveMediaPath(kind, rel)
      return pathToFileURL(abs).toString()
    }
  )

  /**
   * Open a handout file in the OS's default viewer. Used by the handout
   * checklist's "open" button.
   */
  ipcMain.handle('shell.openHandout', async (_e, rel: string) => {
    const abs = resolveMediaPath('handouts', rel)
    await shell.openPath(abs)
  })

  /**
   * Reveal a file in the OS file manager. Used by the "open data folder"
   * button in settings.
   */
  ipcMain.handle('shell.revealInFolder', (_e, target: string) => {
    shell.showItemInFolder(target)
  })

  /**
   * Open any external URI (Spotify, http, mailto). For Spotify this triggers
   * the Spotify desktop app. Safety: we only allow known prefixes so a rogue
   * campaign.json can't exfiltrate via file:// URIs.
   */
  ipcMain.handle('shell.openExternal', async (_e, uri: string) => {
    const allowedPrefixes = ['spotify:', 'https://', 'http://', 'mailto:']
    if (!allowedPrefixes.some((p) => uri.startsWith(p))) {
      throw new Error(`Refusing to open URI with disallowed scheme: ${uri}`)
    }
    await shell.openExternal(uri)
  })

  ipcMain.handle('dialog.pickFolder', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Select data folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle('settings.get', () => getSettings())
  ipcMain.handle('settings.update', (_e, patch: Partial<AppSettings>) => updateSettings(patch))

  ipcMain.handle('app.getUserDataFolder', () => {
    // For the "where is my stuff" hint in Settings — the default location even
    // if the user has overridden data_folder.
    return path.dirname(getDataFolder())
  })
}

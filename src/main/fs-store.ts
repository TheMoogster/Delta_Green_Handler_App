/**
 * File I/O for campaign data.
 *
 * Guarantees:
 *  - Atomic writes: write to <path>.tmp, fsync, rename over target. If the app
 *    crashes mid-write, either the old or the new file is intact; never partial.
 *  - Rolling backups: on every write, we also copy the previous contents of the
 *    file into <dataFolder>/.backups/<relpath>.<ts>.bak and prune to the last 10.
 *  - Missing fields default gracefully via `with*Defaults` helpers.
 *  - All paths are resolved against the active data folder returned by
 *    `getDataFolder()`; never accept absolute paths from the renderer.
 */

import { app } from 'electron'
import { promises as fsp, constants as fsc } from 'node:fs'
import { existsSync } from 'node:fs'
import * as path from 'node:path'
import {
  Campaign,
  CampaignMeta,
  PCsFile,
  SessionState,
  withCampaignDefaults,
  withPCsDefaults,
  withSessionDefaults
} from '../shared/types'
import { getSettings, updateSettings } from './settings'

const DEFAULT_SUBFOLDER = 'DeltaGreenGM'
const MAX_BACKUPS_PER_FILE = 10

function defaultDataFolder(): string {
  return path.join(app.getPath('userData'), DEFAULT_SUBFOLDER)
}

export function getDataFolder(): string {
  const override = getSettings().data_folder
  return override && override.length > 0 ? override : defaultDataFolder()
}

export async function setDataFolder(newPath: string): Promise<void> {
  await fsp.mkdir(newPath, { recursive: true })
  updateSettings({ data_folder: newPath })
  await ensureFolders()
}

export async function ensureFolders(): Promise<void> {
  const root = getDataFolder()
  await fsp.mkdir(root, { recursive: true })
  await fsp.mkdir(path.join(root, 'campaigns'), { recursive: true })
  await fsp.mkdir(path.join(root, 'handouts'), { recursive: true })
  await fsp.mkdir(path.join(root, 'audio', 'sfx'), { recursive: true })
  await fsp.mkdir(path.join(root, 'audio', 'ambient'), { recursive: true })
  await fsp.mkdir(path.join(root, '.backups'), { recursive: true })
}

function campaignDir(id: string): string {
  return path.join(getDataFolder(), 'campaigns', id)
}

async function readJsonSafe<T>(filepath: string): Promise<Partial<T> | undefined> {
  try {
    const raw = await fsp.readFile(filepath, 'utf8')
    return JSON.parse(raw) as Partial<T>
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return undefined
    // Any other read error (corrupt JSON, permission) bubbles up so the UI
    // can show it; we do not silently lose data by returning defaults.
    throw err
  }
}

async function atomicWriteJson(filepath: string, data: unknown): Promise<void> {
  await fsp.mkdir(path.dirname(filepath), { recursive: true })

  // Backup previous contents first (best-effort: ignore ENOENT for new files).
  try {
    const previous = await fsp.readFile(filepath)
    await writeBackup(filepath, previous)
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') throw err
  }

  const tmp = filepath + '.tmp'
  const payload = JSON.stringify(data, null, 2)

  const fh = await fsp.open(tmp, 'w', 0o644)
  try {
    await fh.writeFile(payload, 'utf8')
    // Force bytes to disk before rename; without this, a power loss between
    // rename and disk flush could leave the new file empty/zero-length.
    await fh.sync()
  } finally {
    await fh.close()
  }
  await fsp.rename(tmp, filepath)
}

async function writeBackup(originalPath: string, previousContents: Buffer): Promise<void> {
  const root = getDataFolder()
  const rel = path.relative(root, originalPath).replace(/[\\/]/g, '__')
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  const backupDir = path.join(root, '.backups')
  await fsp.mkdir(backupDir, { recursive: true })
  const backupPath = path.join(backupDir, `${rel}.${ts}.bak`)
  await fsp.writeFile(backupPath, previousContents)
  await pruneBackups(backupDir, rel)
}

async function pruneBackups(backupDir: string, relPrefix: string): Promise<void> {
  const entries = await fsp.readdir(backupDir).catch(() => [] as string[])
  const mine = entries
    .filter((f) => f.startsWith(relPrefix + '.') && f.endsWith('.bak'))
    .sort() // timestamps embedded, lexicographic sort = chronological
  const excess = mine.length - MAX_BACKUPS_PER_FILE
  if (excess <= 0) return
  const toDelete = mine.slice(0, excess)
  await Promise.all(toDelete.map((f) => fsp.unlink(path.join(backupDir, f)).catch(() => {})))
}

// ---------------------------------------------------------------------------
// Campaign discovery
// ---------------------------------------------------------------------------

export async function listCampaigns(): Promise<CampaignMeta[]> {
  await ensureFolders()
  const dir = path.join(getDataFolder(), 'campaigns')
  const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])
  const results: CampaignMeta[] = []
  for (const e of entries) {
    if (!e.isDirectory()) continue
    const campaignPath = path.join(dir, e.name, 'campaign.json')
    const raw = await readJsonSafe<Campaign>(campaignPath)
    if (raw && raw.id && raw.title) {
      results.push({
        id: raw.id,
        title: raw.title,
        last_saved_at: raw.last_saved_at,
        schema_version: raw.schema_version
      })
    } else {
      // Folder without a campaign.json — surface the id so the UI can decide.
      results.push({ id: e.name, title: e.name })
    }
  }
  results.sort((a, b) => a.title.localeCompare(b.title))
  return results
}

export async function createCampaign(id: string, title: string): Promise<Campaign> {
  const safeId = id.replace(/[^a-z0-9-_]/gi, '-').toLowerCase()
  const dir = campaignDir(safeId)
  if (existsSync(dir)) {
    throw new Error(`Campaign '${safeId}' already exists`)
  }
  await fsp.mkdir(dir, { recursive: true })
  const campaign = withCampaignDefaults({ id: safeId, title })
  await writeCampaign(safeId, campaign)
  await writeSessionState(safeId, withSessionDefaults(undefined))
  await writePCs(safeId, withPCsDefaults(undefined))
  return campaign
}

export async function deleteCampaign(id: string): Promise<void> {
  // Move the folder to .backups/ rather than truly deleting, so a misclick
  // is recoverable. Keep it simple — no UI surface yet, but safer default.
  const src = campaignDir(id)
  if (!existsSync(src)) return
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  const dest = path.join(getDataFolder(), '.backups', `campaign__${id}__${ts}`)
  await fsp.mkdir(path.dirname(dest), { recursive: true })
  await fsp.rename(src, dest)
}

// ---------------------------------------------------------------------------
// Read / write campaign files
// ---------------------------------------------------------------------------

export async function readCampaign(id: string): Promise<Campaign> {
  const fp = path.join(campaignDir(id), 'campaign.json')
  const raw = await readJsonSafe<Campaign>(fp)
  if (!raw || !raw.id || !raw.title) {
    // Folder exists but file missing/unreadable; return a skeleton so the UI
    // can at least show something. The first write will create the file.
    return withCampaignDefaults({ id, title: id })
  }
  return withCampaignDefaults(raw as Partial<Campaign> & Pick<Campaign, 'id' | 'title'>)
}

export async function writeCampaign(id: string, data: Campaign): Promise<void> {
  const fp = path.join(campaignDir(id), 'campaign.json')
  const stamped: Campaign = { ...data, last_saved_at: new Date().toISOString() }
  await atomicWriteJson(fp, stamped)
}

export async function readSessionState(id: string): Promise<SessionState> {
  const fp = path.join(campaignDir(id), 'session-state.json')
  const raw = await readJsonSafe<SessionState>(fp)
  return withSessionDefaults(raw)
}

export async function writeSessionState(id: string, data: SessionState): Promise<void> {
  const fp = path.join(campaignDir(id), 'session-state.json')
  await atomicWriteJson(fp, data)
}

export async function readPCs(id: string): Promise<PCsFile> {
  const fp = path.join(campaignDir(id), 'pcs.json')
  const raw = await readJsonSafe<PCsFile>(fp)
  return withPCsDefaults(raw)
}

export async function writePCs(id: string, data: PCsFile): Promise<void> {
  const fp = path.join(campaignDir(id), 'pcs.json')
  await atomicWriteJson(fp, data)
}

// ---------------------------------------------------------------------------
// Media file helpers
// ---------------------------------------------------------------------------

export async function listSfxFiles(): Promise<string[]> {
  const dir = path.join(getDataFolder(), 'audio', 'sfx')
  const entries = await fsp.readdir(dir).catch(() => [])
  return entries.filter((f) => !f.startsWith('.'))
}

export async function listAmbientFiles(): Promise<string[]> {
  const dir = path.join(getDataFolder(), 'audio', 'ambient')
  const entries = await fsp.readdir(dir).catch(() => [])
  return entries.filter((f) => !f.startsWith('.'))
}

export async function listHandoutFiles(): Promise<string[]> {
  const dir = path.join(getDataFolder(), 'handouts')
  const entries = await fsp.readdir(dir).catch(() => [])
  return entries.filter((f) => !f.startsWith('.'))
}

export async function writeRecap(campaignId: string, markdown: string): Promise<string> {
  const dir = path.join(campaignDir(campaignId), 'recaps')
  await fsp.mkdir(dir, { recursive: true })
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = `recap-${ts}.md`
  const abs = path.join(dir, filename)
  await fsp.writeFile(abs, markdown, 'utf8')
  return abs
}

/** Resolve a relative media path to an absolute OS path, constrained to data root. */
export function resolveMediaPath(kind: 'sfx' | 'ambient' | 'handouts', rel: string): string {
  const root = getDataFolder()
  const base =
    kind === 'handouts' ? path.join(root, 'handouts') : path.join(root, 'audio', kind)
  const abs = path.resolve(base, rel)
  // Guard against "../" escapes.
  if (!abs.startsWith(path.resolve(base))) {
    throw new Error('Path escapes media folder')
  }
  return abs
}

export async function mediaExists(kind: 'sfx' | 'ambient' | 'handouts', rel: string): Promise<boolean> {
  try {
    const abs = resolveMediaPath(kind, rel)
    await fsp.access(abs, fsc.R_OK)
    return true
  } catch {
    return false
  }
}

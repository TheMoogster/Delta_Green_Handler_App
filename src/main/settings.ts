/**
 * App-level settings (data folder location, SFX volume).
 *
 * Stored in Electron's userData folder (NOT the configurable data folder),
 * so that "where is the data folder" itself has a fixed, findable location.
 * One file: <userData>/settings.json
 */

import { app } from 'electron'
import { promises as fsp } from 'node:fs'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import * as path from 'node:path'
import type { AppSettings } from '../shared/types'

let cache: AppSettings | null = null

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

export function getSettings(): AppSettings {
  if (cache) return cache
  try {
    const raw = readFileSync(settingsPath(), 'utf8')
    cache = JSON.parse(raw) as AppSettings
  } catch {
    cache = {}
  }
  return cache
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next: AppSettings = { ...getSettings(), ...patch }
  cache = next
  const fp = settingsPath()
  mkdirSync(path.dirname(fp), { recursive: true })
  // Synchronous + plain write; settings are tiny and we update them rarely.
  writeFileSync(fp, JSON.stringify(next, null, 2), 'utf8')
  return next
}

export async function readSettingsAsync(): Promise<AppSettings> {
  try {
    const raw = await fsp.readFile(settingsPath(), 'utf8')
    cache = JSON.parse(raw) as AppSettings
  } catch {
    cache = {}
  }
  return cache
}

/**
 * Shared data types.
 *
 * Design rules:
 *  - Every collection member has a stable string `id` so rename-safe refs work.
 *  - Fields are mostly optional; the app must default missing fields gracefully.
 *    Adding a field to the type does not require a migration.
 *  - This file is imported from both the main process and the renderer.
 */

export type ID = string

export interface SfxEntry {
  id: ID
  label: string
  file: string // relative to <data>/audio/sfx/ (e.g. "phone.mp3")
}

export interface Scene {
  id: ID
  title: string
  notes_markdown?: string
  spotify_uri?: string
  sfx?: SfxEntry[]
  handouts?: ID[]
  npcs?: ID[]
  tags?: string[]
}

export interface Act {
  id: ID
  title: string
  scene_order: ID[]
}

export interface NPC {
  id: ID
  name: string
  description?: string
  /** Free-form stat block markdown (STR/DEX/CON etc; GM writes whatever they want). */
  stats_markdown?: string
  notes_markdown?: string
  tags?: string[]
}

export interface Handout {
  id: ID
  title: string
  /** Relative path under <data>/handouts/ for the file the players see. */
  file?: string
  /** GM-only notes — never shown to players. */
  gm_notes_markdown?: string
  /**
   * Hidden content the GM can reveal to themselves on re-read. Useful for the
   * "this handout means X, and Y, and also references Z" interpretation notes
   * that only make sense once the players have seen the physical object.
   */
  reveal_markdown?: string
  tags?: string[]
}

export interface PC {
  id: ID
  name: string
  player?: string
  profession?: string
  hp?: { current: number; max: number }
  wp?: { current: number; max: number }
  san?: { current: number; max: number }
  breaking_point?: number
  bonds?: Array<{ id: ID; name: string; score: number }>
  notes_markdown?: string
}

export interface AmbientTrack {
  id: ID
  label: string
  /** Relative path under <data>/audio/ambient/ */
  file: string
}

export interface CampaignMeta {
  id: ID
  title: string
  /** ISO timestamp of last write, written by fs-store on every save. */
  last_saved_at?: string
  schema_version?: number
}

/** Everything in campaign.json (prep-time data). */
export interface Campaign extends CampaignMeta {
  act_order: ID[]
  acts: Record<ID, Act>
  scenes: Record<ID, Scene>
  npcs: Record<ID, NPC>
  handouts: Record<ID, Handout>
  ambient_tracks?: Record<ID, AmbientTrack>
  /** GM-global prep notes not tied to any scene. */
  prep_notes_markdown?: string
}

export interface QuickNote {
  id: ID
  at: string // ISO timestamp
  scene_id?: ID
  text: string
}

export interface SessionRecapEntry {
  id: ID
  at: string
  scene_id?: ID
  text: string
}

/** Everything in session-state.json (changes during play). */
export interface SessionState {
  active_scene_id?: ID
  /** Map of handout id -> whether the players have it. Cumulative across sessions. */
  handouts_given: Record<ID, boolean>
  quick_notes: QuickNote[]
  /** Session-level recap entries (things that happened, decisions, dice results). */
  recap: SessionRecapEntry[]
  /** Currently playing ambient track id, if any. Persists across sessions. */
  ambient_track_id?: ID
  ambient_volume?: number // 0..1
}

/** Everything in pcs.json. */
export interface PCsFile {
  order: ID[]
  pcs: Record<ID, PC>
}

export interface AppSettings {
  data_folder?: string
  /** Soundboard master volume 0..1. */
  sfx_volume?: number
}

/** Defaults applied after reading from disk. Never mutates input. */
export function withCampaignDefaults(
  input: Partial<Campaign> & Pick<Campaign, 'id' | 'title'>
): Campaign {
  return {
    id: input.id,
    title: input.title,
    last_saved_at: input.last_saved_at,
    schema_version: input.schema_version ?? 1,
    act_order: input.act_order ?? [],
    acts: input.acts ?? {},
    scenes: input.scenes ?? {},
    npcs: input.npcs ?? {},
    handouts: input.handouts ?? {},
    ambient_tracks: input.ambient_tracks ?? {},
    prep_notes_markdown: input.prep_notes_markdown ?? ''
  }
}

export function withSessionDefaults(input: Partial<SessionState> | undefined): SessionState {
  return {
    active_scene_id: input?.active_scene_id,
    handouts_given: input?.handouts_given ?? {},
    quick_notes: input?.quick_notes ?? [],
    recap: input?.recap ?? [],
    ambient_track_id: input?.ambient_track_id,
    ambient_volume: input?.ambient_volume ?? 0.4
  }
}

export function withPCsDefaults(input: Partial<PCsFile> | undefined): PCsFile {
  return {
    order: input?.order ?? [],
    pcs: input?.pcs ?? {}
  }
}

# Delta Green Handler

Personal GM tool for running the Delta Green campaign *Impossible Landscapes*. Single-user desktop app. Players never see it.

See [`DECISIONS.md`](./DECISIONS.md) for architectural choices and rationale.

## Quick start

```bash
npm install       # once
npm run dev       # launches Electron window with HMR
```

The first launch creates the data folder at `%APPDATA%\deltagreen-handler\DeltaGreenGM\` (Windows) or `~/Library/Application Support/deltagreen-handler/DeltaGreenGM/` (macOS). You can change this in the in-app Settings screen.

## Stack

- Electron + React 19 + TypeScript
- Tailwind CSS v4 (via `@tailwindcss/vite`)
- Tiptap v3 + `tiptap-markdown` for WYSIWYG notes (stored as markdown on disk)
- Howler.js for local SFX and ambient audio
- Vite 7 + `electron-vite` for dev/build
- `electron-builder` for packaging (NSIS for Windows, DMG for macOS)

## Scripts

```bash
npm run dev           # Start Electron with HMR
npm run build         # Compile main, preload, renderer to out/
npm run preview       # Run the compiled build without packaging
npm run typecheck     # tsc --noEmit for both main/preload and renderer
npm run package:win   # Build + produce Windows installer in dist/
npm run package:mac   # Build + produce macOS .dmg in dist/
```

## Keyboard shortcuts

| Shortcut                  | Action                           |
| ------------------------- | -------------------------------- |
| `Ctrl/Cmd + K`            | Global search                    |
| `Ctrl/Cmd + Shift + N`    | Quick-capture note               |
| `Ctrl/Cmd + D`            | Dice roller                      |
| `Ctrl/Cmd + Shift + E`    | Session recap export             |

There is no shortcut for Prep/Session mode toggle — use the button in the top-right.

## Modes

- **Prep Mode** (default): Full edit access. Add acts/scenes, write notes, define NPCs, add handouts, link Spotify playlists, attach SFX, tag everything.
- **Session Mode**: Editing of campaign structure is disabled. Audio/handout/PC controls remain active since you adjust them during play. Buttons are bigger.

The toggle is a single button top-right. No confirmation, no shortcut — click once to flip.

## Data layout

Everything lives under your data folder (set in Settings → Data folder). Default: Electron's `userData` directory.

```
<data-folder>/
├── campaigns/<campaign-id>/
│   ├── campaign.json        acts, scenes, NPCs, handouts, ambient tracks
│   ├── session-state.json   active scene, handouts given, quick notes, recap
│   ├── pcs.json             PC sheets
│   └── recaps/              saved markdown recap exports
├── handouts/                scanned images, PDFs (opened via OS default viewer)
├── audio/
│   ├── sfx/                 one-shot sound effects (mp3/ogg/wav)
│   └── ambient/             looping ambient tracks
└── .backups/                rolling backups (last 10 per file)
```

- **Atomic writes**: every save writes to `<file>.tmp`, fsyncs, then renames. A crash mid-save can never corrupt your data.
- **Rolling backups**: the last 10 versions of each file are kept in `.backups/`. Manually restore by copying the `.bak` contents back over the live file.
- **Autosave**: every meaningful change triggers a debounced save within 300ms.

## Workflow: how to use the app

1. **Create a campaign** from the launcher screen. Name it whatever.
2. **In Prep Mode**: add acts, add scenes under them, write notes in the WYSIWYG editor, link Spotify URIs (right-click a playlist in Spotify → Share → Copy Spotify URI), tag scenes, define NPCs and handouts, attach SFX to scenes.
3. **Drop files**: put audio mp3/ogg/wav into `<data-folder>/audio/sfx/`, handout images/PDFs into `<data-folder>/handouts/`, ambient loops into `<data-folder>/audio/ambient/`. Click "rescan" in the app to pick them up.
4. **Before a session**: create your PCs in the PC tracker. Set HP/WP/SAN maxes.
5. **Run a session**: flip the mode toggle to Session. Click a scene in the sidebar to make it active. Audio, handouts, NPC refs all visible. Use quick-capture (Ctrl/Cmd+Shift+N) for on-the-fly notes. Use dice roller (Ctrl/Cmd+D) — every roll is added to the session recap automatically.
6. **After the session**: export the recap (`Ctrl/Cmd+Shift+E`), save to `campaigns/<id>/recaps/`, copy to clipboard for Discord/OneNote.
7. **Session state is cumulative**: handouts you gave in session 1 are still marked "given" in session 2. To reset, just uncheck them or delete quick notes manually.

## Features

### Phase 1
- [x] App shell with Prep Mode / Session Mode toggle
- [x] Campaign picker on launch
- [x] Act/Scene sidebar with tag filter
- [x] Scene view: notes, audio, handout checklist, NPC refs
- [x] Spotify URI handoff per scene
- [x] Per-scene SFX soundboard (multiple simultaneous plays)
- [x] JSON persistence with atomic writes + rolling backups

### Phase 2
- [x] NPC database with scene back-references
- [x] PC tracker: HP/WP/SAN bars, Breaking Point, bonds, quick SAN loss buttons
- [x] Handout manager: checklist, GM notes, reveal-on-reread hidden field
- [x] Global search across notes, NPCs, scenes, handouts, quick notes
- [x] Quick-capture note with global keyboard shortcut

### Phase 3
- [x] Between-scenes dashboard (current scene, PC vitals, handouts status, recent notes)
- [x] DG percentile dice roller (skill check + lethality + generic) with success tiers
- [x] Session recap markdown export (copy to clipboard + save to campaign)
- [x] Ambient audio layer (separate looping track under SFX and Spotify)

## What isn't built

- **Drag-to-reorder scenes**: the underlying action exists, just no DnD UI. Use "+ new scene" and "delete" for now.
- **Scene-to-scene links**: the Dashboard's "Likely next scenes" uses tag overlap + act order as a heuristic.
- **PDF viewer in-app**: by design, handouts open in your OS default viewer.
- **Player-visible UI**: by design — this is GM-only.
- **Cloud sync**: point the data folder at a Dropbox/OneDrive folder if you want sync; no built-in.

## Troubleshooting

- **SFX button is greyed out / struck through**: the file referenced doesn't exist in `audio/sfx/`. Drop the file into that folder and click "rescan" on the scene.
- **Spotify button disabled**: no URI set, or URI doesn't start with `spotify:`. Get a proper URI from Spotify → right-click → Share → Copy Spotify URI.
- **Save failed message in the bottom-right**: disk full or permission problem. Check the data folder is writable.
- **Want to restore from a backup**: close the app, go to `<data-folder>/.backups/`, find the `<filename>.<timestamp>.bak` you want, copy its contents over the live file, relaunch.

## Project layout

```
src/
├── main/              Electron main process
├── preload/           contextBridge surface
├── shared/            types shared between main and renderer
└── renderer/          React app (Vite + Tailwind)

electron.vite.config.ts
electron-builder.yml
DECISIONS.md           architectural decision log
```

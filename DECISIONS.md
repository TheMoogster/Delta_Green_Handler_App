# Architectural Decisions

Running log of non-obvious choices and why they were made. Newest entries at the top.

---

## 2026-04-23 — Phase 1, 2, 3 features

### What shipped

Built everything in the original spec in one session (you were going to bed). All three phases, plus the foundation (types, IPC, fs-store, autosave, settings).

### State management: single React context + `useState` hooks

Weighed `useReducer`, Zustand, Jotai. Chose a single `AppStateProvider` context with plain `useState` + `useCallback` action functions for one reason: the data is small (≤ a few hundred scenes per campaign) and every mutation goes through typed actions anyway. A reducer would have produced a 400-line switch statement for the same expressiveness; Zustand would have been another dep without a concrete perf problem to solve.

Actions always build new objects (spread) rather than mutating in place. Slightly more allocations, but React's `===` reconciliation is happy and time-travel debugging would Just Work if we ever add it.

The context's `value` is memoised over the full list of state + callbacks; every callback is `useCallback`'d. With React 19's compiler this is mostly belt-and-braces.

### Autosave: debounced writes per file

Three independent debouncers — one each for `campaign.json`, `session-state.json`, `pcs.json`. 300ms trailing edge. Separate debouncers because a rapid series of edits to e.g. scene notes shouldn't delay a "handout given" save queued in parallel.

On `beforeunload` we flush all pending saves synchronously via the debouncers' `flush()`. Combined with atomic writes (see fs-store), this makes a mid-typing quit safe: either the old or the new content persists, never partial.

### fs-store atomic writes

Pattern: write to `<path>.tmp` → `fh.sync()` (force bytes to disk) → `rename()` over target. Without the `fsync`, a power failure between rename and filesystem flush can leave a zero-byte file — one of the most common "my save got corrupted" failure modes.

On every write we also copy the *previous* contents into `.backups/<mangled-path>.<iso-ts>.bak` and prune to the last 10. So even if autosave writes broken JSON (shouldn't, since we `JSON.stringify` an in-memory object that was already valid), you can always fall back one step.

Deleting a campaign moves its folder into `.backups/campaign__<id>__<ts>/` instead of truly deleting it. Misclick-safe.

### IPC surface: one file, typed both sides

All handlers live in `src/main/ipc.ts`. All renderer callers live in `src/preload/index.ts` as typed functions on `window.api`. Same TypeScript types (`src/shared/types.ts`) are used on both sides, so adding a field to `Campaign` doesn't need a schema migration — just add it to the interface and it flows both ways.

`shell.openExternal` is filtered to an allow-list of URI schemes (`spotify:`, `https:`, `http:`, `mailto:`). A malicious/corrupted campaign.json can't jam a `file:///` URL through it to exfiltrate files.

### WYSIWYG: Tiptap v3 + tiptap-markdown

Uses `StarterKit` + `Markdown` extension. `html: false` on the Markdown config so raw HTML inside notes JSON never executes. On save we call `editor.storage.markdown.getMarkdown()` — so disk stays human-readable.

The same `NotesEditor` component is used for scene notes, NPC notes, handout GM notes, handout reveal, and PC notes. `editable` prop toggles it between Prep and Session mode; Tiptap's `setEditable()` keeps the same DOM instead of swapping components.

### Dice: separated from the random-number source

`src/renderer/src/utils/dice.ts` is a pure module: `rollSkill`, `rollLethality`, `rollDice(expr)`. Tests would be trivial if we add them later. The DiceRoller UI just wraps these and pipes results into `session.recap` so the GM has a paper trail.

Delta Green's crit/fumble rules have edge cases (01, 100, matching doubles); those are handled in `rollSkill` and explicitly documented in the module docstring.

### Search: substring, no index

`components/GlobalSearch.tsx` does `.toLowerCase().includes(needle)` across scene titles/notes/tags, NPC fields, handout fields, and quick notes. No Fuse.js, no lunr. For campaign-sized data (dozens–hundreds of items) this is O(n) per keystroke and finishes in sub-millisecond time. Revisit if you build a massive campaign.

Hits ranked by insertion order (scenes → NPCs → handouts → notes). Could weight by match position later; not needed yet.

### Ambient audio: session-state-backed, one Howl at a time

The current ambient track + volume live in `session-state.json`. If you close the app mid-scene with rain playing, re-opening resumes the track at the saved volume (but it re-starts from 0:00 since we don't persist playback position — that would be a marginal feature for a lot of code).

Only one ambient Howl at a time, looping, html5-streaming so we don't load minutes-long tracks into memory. SFX can overlap with ambient and with each other; that's the whole point of the soundboard.

### Component shape decisions

- Scene view is **two columns on wide screens**, stacking on narrow. Notes on the left (big), audio + handouts + NPC refs on the right (sidebar). This hits the "everything visible without scrolling at session time" requirement on a laptop.
- Session Mode makes the Spotify/SFX buttons bigger (`large` prop), but doesn't resize the whole UI. Resizing everything would have doubled component complexity for marginal ergonomic gain.
- Handouts and NPCs each have **two views**: a compact scene-panel view (`HandoutChecklist`, `NpcRefs`) for on-stage use, and a full-editor view (`HandoutManager`, `NpcDatabase`) for deep work. Same data, same actions, different density.
- Modals (Search, QuickCapture, DiceRoller, SessionExport) are mutually exclusive — opening one closes the others. Simpler than a stack manager.

### Keyboard shortcuts

`Ctrl/Cmd + K` — global search (works inside text inputs too)
`Ctrl/Cmd + Shift + N` — quick-capture note
`Ctrl/Cmd + D` — dice roller
`Ctrl/Cmd + Shift + E` — session export

Implemented via `src/renderer/src/state/useShortcut.ts`. Auto-detects `Ctrl` on Windows/Linux vs `Cmd` on macOS. No shortcut for the mode toggle (per your decision).

### Things deliberately NOT built

- **Scene-to-scene links** (related_scenes): Phase 1 decision said defer to Phase 2, but Phase 2 priorities (NPC DB, PCs, handouts, search, quick capture) took precedence. The "Likely next scenes" card on the Dashboard uses tag overlap + act ordering as a heuristic instead, which covers most of what scene links would.
- **Drag-to-reorder scenes**: `moveScene` action exists and works, but there's no drag-drop UI yet. Use "+ new scene in act" and "delete" for now. Easy to add `react-dnd` later; didn't want the dep.
- **PDF.js**: handouts open in your OS's default viewer via `shell.openPath`. Per your earlier decision.
- **Tests**: no test runner. Types + small surface. If something breaks twice, we add `vitest`.
- **Custom NPC stat fields**: NPC stats are a free-form markdown textarea. No structured fields (STR/DEX/HP/WP etc. as typed columns) because DG uses vary by supplement, and every GM has their own shorthand.

---

## 2026-04-23 — Phase 0: Project scaffold

### Stack confirmed

- **Electron + React + TypeScript + Tailwind CSS v4** — per spec.
- **JSON files on disk** — no database.
- **Howler.js** — per-scene soundboard + ambient layer.
- **Spotify via `shell.openExternal()`** — no OAuth, no API.
- **Tiptap v3 + tiptap-markdown** — WYSIWYG notes, markdown on disk.

### Scaffold: `electron-vite`

Chose `electron-vite` over Electron Forge's Vite template and a hand-rolled Vite + electron-builder setup. Clean main/preload/renderer split, fast HMR, `electron-builder` under the hood.

### Pinned versions: Vite 7, `@vitejs/plugin-react` 5

`electron-vite@5` peers on Vite `^5 || ^6 || ^7`. Latest Vite (8) and `@vitejs/plugin-react` (6) don't satisfy that. Re-align when `electron-vite` bumps its peer.

### Tailwind v4 via `@tailwindcss/vite`

Single `@import "tailwindcss";` in `main.css`. No `tailwind.config.js`, no PostCSS config.

### Security defaults

- `contextIsolation: true`, `nodeIntegration: false`.
- Strict CSP in `index.html` — `'self'` only for scripts, inline only for styles (Tailwind dev needs it).
- `setWindowOpenHandler` routes `window.open` to `shell.openExternal`.

### File layout

```
src/
├── main/          Electron main process (window, IPC, file I/O)
│   ├── index.ts           app lifecycle, BrowserWindow
│   ├── ipc.ts             all IPC handlers
│   ├── fs-store.ts        atomic reads/writes, backups
│   └── settings.ts        app-level prefs
├── preload/       contextBridge surface
├── shared/        shared types (both main and renderer)
│   └── types.ts           Campaign, Scene, NPC, PC, Handout, SessionState
└── renderer/      React app
    └── src/
        ├── App.tsx
        ├── state/
        │   ├── AppState.tsx       context + actions + autosave
        │   └── useShortcut.ts     keyboard shortcut hook
        ├── components/            (16 components)
        ├── utils/
        │   ├── ids.ts             slugify, uniqueId
        │   ├── dice.ts            DG rolls (pure)
        │   └── debounce.ts
        └── assets/main.css
```

### Decisions from clarifying round

| Topic                  | Choice                                                          |
| ---------------------- | --------------------------------------------------------------- |
| Scaffold               | `electron-vite`                                                 |
| Platforms              | Windows + macOS                                                 |
| Handout viewer         | External (`shell.openPath`) — no bundled PDF.js                 |
| Data folder            | `app.getPath('userData')` default; configurable in settings     |
| Session state          | Cumulative across sessions; manual reset only                   |
| Campaign model         | Campaign picker on launch, even with one entry                  |
| Editor                 | Tiptap WYSIWYG; persists as markdown                            |
| Prep/Session toggle    | Button in top bar; no shortcut                                  |
| Scene structure        | Flat list per act + tag array + tag filter                      |
| Import                 | None — paste notes, move handout files manually                 |

# Collab whiteboard — design notes for agents

Single-page collaborative whiteboard: open a board by URL, optional display name, real-time sync over WebSocket, JSON persistence on disk. No accounts.

## Stack

- **Runtime / server:** Bun (`bun run src/server.ts`)
- **Client:** React 19, TypeScript, no bundler in repo (Bun serves `index.html` + in dev resolves TS/TSX)
- **Check:** `bun run typecheck` (`tsc --noEmit`)

## Repository layout

| Area | Path |
|------|------|
| HTTP + WebSocket server | `src/server.ts` |
| Board JSON + backups | `src/server/persistence.ts` |
| WS rooms / broadcast | `src/server/rooms.ts` |
| Shared types + WS shapes | `src/shared/protocol.ts` |
| React shell + routing | `src/client/App.tsx` |
| Main canvas UI (large) | `src/client/components/WhiteboardCanvas.tsx` |
| WS hook + undo stacks | `src/client/useBoardWs.ts` |
| History / patch helpers | `src/client/boardHistory.ts`, `boardUtils.ts` |
| Clipboard | `src/client/boardClipboard.ts` |
| Tool dock float prefs | `src/client/toolDockPrefs.ts` |
| i18n | `src/client/i18n/` (`messages.ts` EN + FR, `context.tsx`, `LanguageSwitcher.tsx`) |
| Global styles | `src/client/styles.css` |
| Data (gitignored) | `data/boards/*.json`, `data/boards/backups/<boardId>/rev-*.json` |

## Routing (client)

- `/` — home: new board (random UUID), language switcher
- `/board/<id>` — live board; `id` must match `BOARD_ID_RE` in `protocol.ts`
- `/board/<id>/backup/<revision>` — read-only view of a server backup checkpoint (integer revision)
- Name gate: first visit asks for display name; stored in `localStorage` (`STORAGE_NAME_KEY`)

## Server model

- **In-memory** `Map<boardId, PersistedBoard>` mirrors loaded state; `getBoardState` loads from disk on first use.
- **Ops:** `add` / `update` / `delete` on elements; each successful op increments `revision` by 1.
- **Persistence:** debounced save (~350ms) per board via `scheduleSave` → atomic write to `data/boards/<id>.json`.
- **WebSocket:** `GET /ws?boardId=…` — on open, client receives `snapshot { revision, elements }`; `op` messages apply server-side, broadcast `patch { revision, op }`; `cursor` broadcasts peer cursors.
- **Promote backup:** `POST /api/boards/:id/promote-backup` `{ revision }` replaces live state from backup file, bumps revision, saves, broadcasts **full `snapshot`** so all clients reset.
- **Duplicate:** `POST /api/boards/:id/duplicate` → new UUID file + memory entry.
- **Backups list / read:** `GET /api/boards/:id/backups`, `GET /api/boards/:id/backups/:rev`.
- **Backup writes:** on each op, if `revision > 0` and `revision % 100 === 0`, snapshot written to `data/boards/backups/<id>/rev-<revision>.json`.

## Board elements (`protocol.ts`)

Types: `rect`, `postit`, `text`, `pen`, `image`. Common fields: `x,y,w,h,z`, optional `locked`.

- **Rect / postit:** inner text, typography, placement, optional `linkUrl`
- **Text:** single-line style `input` in UI
- **Pen:** normalized `points` in 0..1 inside bbox
- **Image:** `src` data URL or https; optional `linkUrl`

## Client architecture

- **`useBoardWs`:** live mode opens WS; optional `readOnlySnapshot` skips WS, fills state from JSON, no-ops `sendOp` / undo / redo / cursors.
- **`WhiteboardCanvas`:** pan/zoom viewport, world transform, selection, marquee, drag/resize, tools, attributes bar, tool dock, bird’s-eye, status line, backup modal, read-only top bar when `readOnlyBackup` prop set.
- **Undo/redo:** client maintains inverse ops; server is source of truth; stacks cleared on `snapshot`.

## Visual / UX design

### Theme (CSS variables, `styles.css`)

- Dark UI: `--bg`, `--panel`, `--border`, `--text`, `--muted`
- Accents: `--accent`, `--accent-2`; `--danger` for errors
- **Grid:** 24px board grid; snap preference in `localStorage`
- **Typography:** DM Sans (Google Fonts import); board default stacks also reference DM Sans in TS constants
- **Tool dock:** fixed left, `--tool-dock-width: 64px`, frosted panel, non-floating by default; optional float with drag + dock button (`toolDockPrefs`)

### Tool dock (sections, top → bottom)

1. Drag handle (+ dock-left when floating)
2. **Tools:** icon-only square buttons (`toolBtn toolDockToolBtn`) — select, post-it, rect, text, pen, snap, zoom-to-fit
3. **Board:** “Past backups…” uses `toolDockBoardBtn` (icon + small caption); **Duplicate** is icon-only (`toolDockToolBtn` + busy spinner class)
4. **Language**
5. **History:** undo/redo icon buttons

Read-only backup route: dock shrinks to Board link + zoom + language (no creation/history).

### Attributes bar (selection)

Floating toolbar above selection; **main row:** shape colors, text color, link URL, lock, toggles for subpanels.

**Subpanels** (toggle buttons, `attrToolbarSubpanel`): Font (family + size), Placement (H/V text), Layers (z-order + align/distribute grid). i18n: `dock.subpanel*`, `backup.*`.

### Read-only backup bar

Fixed top strip (`backupReadOnlyBar`): left = banner copy (`backup.readOnlyBanner`); right = **restore** icon-only primary button (`IconRestoreToLive` / spinner), **Live board** text link. Restore uses `confirm()` with `backup.promoteConfirm`.

### Board item text fields

- Scrollbars hidden on in-board `textarea` / `input` (`elTextArea`, `elTextInput` classes).
- Blurred: line-clamp + ellipsis (computed lines from box height); focused: `overflow-y: auto` with hidden scrollbar for long post-it/rect text. Text tool: `nowrap` + ellipsis when blurred.

### Icons

Inline SVG components in `WhiteboardCanvas.tsx` (stroke 2, round caps where needed): tools, snap, zoom, align grid, lock, backup history, duplicate, restore (arrow-up), busy spinner, etc. Dock tool buttons: 22×22px SVG in square hit targets.

### Modals / overlays

- Backup picker: `backupModalBackdrop` / `backupModal`, list links to `/board/:id/backup/:rev`
- Home / name cards: `homeCard` centered layout

### Status line

Bottom-left: live/connecting, board id, display name, revision; read-only shows `backup.statusReadOnly`.

## i18n

- Locales: `en`, `fr`; keys in `EN_MESSAGES` / `FR_MESSAGES`; `MessageKey` = keys of EN
- Add any new user-facing string to **both** tables
- `LanguageSwitcher` in home cards and tool dock

## Conventions for changes

- Prefer **small, focused diffs**; `WhiteboardCanvas.tsx` is already very large — new features may still land there unless you split deliberately.
- **Protocol / persistence shapes:** update `protocol.ts` and migrate mentally for old JSON on disk (optional fields).
- **New HTTP routes:** add in `server.ts` `fetch` before 404; validate `boardId` with `sanitizeBoardId`.
- **User strings:** `messages.ts` EN + FR; no hardcoded UI copy in JSX except dev-only.
- **Generated / local test scripts:** user preference is `testing_scripts/` (untracked); not for committed E2E unless asked.

## Security / deployment notes (inherent design)

- No auth; anyone with board URL can edit (and call backup/duplicate/promote APIs). Suitable only for trusted networks or low-stakes use.

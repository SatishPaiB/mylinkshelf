# CLAUDE.md — MyLinkShelf (Chrome Extension)

> Working name: **MyLinkShelf**. Rename freely; update `manifest.json` `name` too.

## What this project is

A Chrome extension (also works in Edge, Brave and other Chromium browsers) that replaces browser bookmarks with a
**searchable, categorized link library**.

- Click the toolbar icon on any page (YouTube video, blog post, docs, anything) → a popup opens with the
  page's URL and title already filled in.
- Pick an existing **category** or type a new one (created on save).
- Add a **one-line description** and optional **tags** — these are what search runs on later.
- Save → stored locally in the browser.
- A full-page **Library** (opened from the popup) shows all categories and links, with instant search.

Phase 2 (NOT in scope now): a companion website + cloud sync. Design the data model so it can be synced later,
but do not build any server, auth or network code.

The full feature spec lives in `specs/` — read `specs/000-product-spec.md` before starting any feature.

## Tech stack (keep it this simple)

| Concern | Choice | Why |
|---|---|---|
| Extension platform | **Manifest V3** | Required by Chrome for all new extensions |
| Language | **Plain JavaScript (ES modules)** + JSDoc type comments | No build step: load the folder directly in Chrome |
| UI | Plain HTML + CSS (CSS variables, light/dark via `prefers-color-scheme`) | No framework needed at this size |
| Storage | **`chrome.storage.local`** + `unlimitedStorage` permission | Persistent, async, works in popup, pages and service worker |
| Tests | **Vitest** (dev-only, for `src/lib/` pure logic) | Only reason `package.json` exists |
| Lint/format | ESLint + Prettier (dev-only) | |

**Do not** add React, TypeScript, Vite, Webpack, Tailwind, or any runtime npm dependency unless the user asks.
Everything the browser loads must be files in `src/` — no CDN scripts (MV3 forbids remote code anyway).

### Why `chrome.storage.local` and not `window.localStorage`
`localStorage` is synchronous, capped at ~5 MB, and unavailable in the MV3 service worker.
`chrome.storage.local` is the extension's proper "browser local storage". **Never use `localStorage`.**

## Project structure

```
mylinkshelf/
├── CLAUDE.md
├── manifest.json               # MV3 manifest — entry point Chrome reads
├── package.json                # dev tooling only (vitest, eslint, prettier)
├── src/
│   ├── popup/                  # Quick-save UI (opens on toolbar click)
│   │   ├── popup.html
│   │   ├── popup.css
│   │   └── popup.js
│   ├── library/                # Full-tab page: browse, search, edit, delete
│   │   ├── library.html
│   │   ├── library.css
│   │   └── library.js
│   ├── background/
│   │   └── service-worker.js   # context menu, keyboard shortcut, install/migration hooks
│   ├── lib/                    # Pure logic — NO DOM access here, fully unit-tested
│   │   ├── storage.js          # the ONLY module that touches chrome.storage
│   │   ├── models.js           # createLink(), createCategory(), validation, JSDoc typedefs
│   │   ├── search.js           # search/filter/rank links
│   │   ├── url.js              # normalizeUrl(), getDomain(), detectType(), youtubeId()
│   │   ├── categorize.js       # suggestCategory() from domain/type
│   │   └── io.js               # export/import JSON
│   ├── shared/
│   │   ├── base.css            # design tokens (colors, spacing, fonts) shared by both UIs
│   │   └── ui.js               # tiny DOM helpers (el(), toast(), escapeHtml())
│   └── assets/icons/           # icon-16.png, icon-32.png, icon-48.png, icon-128.png
├── specs/                      # spec-driven development: one file per feature
│   ├── 000-product-spec.md
│   └── NNN-feature-name.md
└── tests/
    └── lib/                    # *.test.js mirroring src/lib/
```

Rules:
- UI files (`popup/`, `library/`) call functions in `src/lib/`. They never call `chrome.storage` directly.
- `src/lib/storage.js` is the single gateway to persistence — so Phase 2 sync only has to change one file.
- `src/lib/*` (except `storage.js`) must be pure functions with no `chrome.*` or DOM use, so Vitest can run them in Node.
- Mock `chrome.storage` in tests with a small in-memory fake in `tests/helpers/chrome-mock.js`.

## manifest.json baseline

```json
{
  "manifest_version": 3,
  "name": "MyLinkShelf",
  "version": "0.1.0",
  "description": "Save links into categories with a one-line description, then search them later.",
  "action": { "default_popup": "src/popup/popup.html", "default_icon": { "16": "src/assets/icons/icon-16.png", "32": "src/assets/icons/icon-32.png" } },
  "background": { "service_worker": "src/background/service-worker.js", "type": "module" },
  "permissions": ["storage", "unlimitedStorage", "activeTab", "contextMenus"],
  "commands": { "_execute_action": { "suggested_key": { "default": "Ctrl+Shift+S", "mac": "Command+Shift+S" } } },
  "icons": { "16": "src/assets/icons/icon-16.png", "48": "src/assets/icons/icon-48.png", "128": "src/assets/icons/icon-128.png" }
}
```

Permissions policy: request the minimum. `activeTab` gives the current tab's URL/title when the user clicks the
icon — do **not** request `"tabs"` or `"<all_urls>"` host permissions without asking the user first.

## Data model (store schema v1)

Stored in `chrome.storage.local` under these keys:

```js
{
  schemaVersion: 1,
  categories: { [id]: Category },   // object keyed by id for O(1) lookup
  links:      { [id]: Link }
}

/** @typedef {Object} Category
 * @property {string} id          // crypto.randomUUID()
 * @property {string} name        // unique, case-insensitive ("YouTube" == "youtube")
 * @property {string} color       // hex, auto-assigned from a palette
 * @property {number} createdAt   // Date.now()
 * @property {number} updatedAt
 */

/** @typedef {Object} Link
 * @property {string}   id
 * @property {string}   url            // as captured
 * @property {string}   normalizedUrl  // for duplicate detection (see url.js)
 * @property {string}   title          // page title, editable
 * @property {string}   description    // one line, max 200 chars
 * @property {string}   categoryId
 * @property {string[]} tags           // lowercase, trimmed, deduped
 * @property {string}   domain         // "youtube.com"
 * @property {"video"|"article"|"repo"|"doc"|"other"} type
 * @property {string=}  favIconUrl
 * @property {string=}  thumbnailUrl   // e.g. YouTube: https://i.ytimg.com/vi/<id>/hqdefault.jpg
 * @property {"unread"|"done"} status  // "have I gone through this link?"
 * @property {boolean}  pinned
 * @property {number}   createdAt
 * @property {number}   updatedAt
 * @property {number=}  deletedAt      // soft delete (tombstone) — helps future sync
 */
```

- IDs are always `crypto.randomUUID()`; never use array indexes as IDs.
- Every write sets `updatedAt`. Deletes set `deletedAt` (soft delete); a "Trash" view can purge later.
  Tombstones + `updatedAt` are what make Phase 2 sync possible without a rewrite.
- Any schema change bumps `schemaVersion` and adds a migration in `storage.js` run from `chrome.runtime.onInstalled`.

## Key behaviours to preserve

- **Capture:** popup reads the active tab via `chrome.tabs.query({ active: true, currentWindow: true })`.
  If the URL is `chrome://`, `edge://`, the Web Store, or a `file://` URL, show "This page can't be saved" — don't crash.
- **Category picker:** type-ahead over existing categories (case-insensitive). If the typed name doesn't exist,
  show "Create category “X”" as the option. `suggestCategory()` pre-selects a likely category
  (e.g. youtube.com → the user's "Videos"/"YouTube" category if it exists, otherwise just a suggestion).
- **Duplicates:** if `normalizedUrl` already exists, the popup shows "Already saved in <Category>" and offers
  Edit instead of creating a second copy.
- **Search** (in `search.js`): case-insensitive, matches across title, description, tags, domain, category name.
  Multiple words = all must match (AND). Support `#tag` and `cat:name` filters. Rank: title > tags > description > domain.
  Must feel instant for 10,000 links — no network, debounce input ~100 ms.
- **Data safety:** local storage is wiped if the extension is uninstalled. Export/Import JSON is a core feature,
  not a nice-to-have.

## Security rules

- Never inject user data with `innerHTML`. Use `textContent` or the `el()` helper. Titles from web pages are untrusted.
- Only open links with `chrome.tabs.create({ url })` after checking the scheme is `http:` or `https:`.
- No inline `<script>` or `onclick=` attributes — MV3's CSP blocks them. Use `addEventListener` in module files.
- No `eval`, no remote scripts, no analytics.

## Commands

```bash
npm install          # dev tools only
npm test             # vitest run
npm run lint         # eslint src tests
npm run format       # prettier --write .
```

### Running the extension (manual)
1. Open `chrome://extensions`, turn on **Developer mode** (top right).
2. Click **Load unpacked** and select the project root (the folder with `manifest.json`).
3. Pin the extension from the puzzle-piece menu. After code changes, click the ↻ reload icon on its card
   (popup/library changes just need the popup or tab reopened; service worker changes need the reload).
4. Debug: right-click the popup → Inspect. Service worker: "Inspect views: service worker" on the extension card.

## How to work in this repo (spec-driven)

1. Every feature starts as `specs/NNN-name.md` with: Goal, User stories, Acceptance criteria (checkboxes),
   UI notes, Data changes, Out of scope. Don't implement anything not in an approved spec.
2. Implement `src/lib/` logic first with tests, then wire UI.
3. A feature is done when: all acceptance criteria are ticked, `npm test` and `npm run lint` pass,
   and it was checked manually via "Load unpacked".
4. Keep functions small; prefer clear names over comments. Add JSDoc to every exported function.
5. Commit per feature: `feat(popup): quick save with category picker` (Conventional Commits).

## Style

- 2-space indent, single quotes, semicolons (Prettier defaults otherwise).
- Popup width 380px, max height 560px. Library is responsive (sidebar of categories + results list).
- Accessibility: every input has a label, full keyboard flow in the popup (Tab order: category → description →
  tags → Save; Enter saves; Esc closes), visible focus rings.

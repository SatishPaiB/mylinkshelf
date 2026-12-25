# MyLinkShelf

**Save any link — YouTube videos, blogs, articles, docs — into categories with a one-line description and tags, then find it instantly with search.**
A smarter alternative to browser bookmarks. All data stays in your browser.

> ✅ **Status:** v1.0.0 — all Phase 1 features complete. Install via the Chrome Web Store or load unpacked for development.

---

## Why

Browser bookmarks become a dumping ground: no notes, weak search, and no way to tell what you've already watched or read.
MyLinkShelf fixes that:

- 🗂️ **Categories** – every link lives on a shelf (Videos, Tutorials, Recipes…)
- ✍️ **One-line description + tags** – remember *why* you saved it
- 🔍 **Instant search** – across titles, descriptions, tags, sites and categories
- ✅ **Unread / Done** – track what you've gone through
- 🔒 **Private by design** – no account, no server, no tracking

## Features (v1)

| | |
|---|---|
| **Quick save** | Click the toolbar icon (or `Ctrl+Shift+S`) — URL and title are filled in automatically |
| **Smart categories** | Pick an existing category or type a new one; site-based suggestions (e.g. YouTube → Videos) |
| **Duplicate check** | Warns if a link is already saved and offers to edit it instead |
| **Library page** | Full-tab view with category sidebar, cards, edit, pin, delete and sort |
| **Powerful search** | Filters like `#tag`, `cat:videos`, `site:youtube.com`, `is:unread` |
| **Right-click save** | Save any link on a page without opening it |
| **Backup** | Export / import all your data as JSON |

## Tech stack

- Chrome Extension **Manifest V3**
- Plain **JavaScript (ES modules)**, HTML and CSS — no framework, no build step
- **`chrome.storage.local`** for storage
- **Vitest**, ESLint and Prettier for development

Works in Chrome and other Chromium browsers (Edge, Brave, Arc, Opera).

## Getting started (development)

**Prerequisites:** [Node.js LTS](https://nodejs.org), [Git](https://git-scm.com), Google Chrome.

```bash
git clone https://github.com/SatishPaiB/mylinkshelf.git
cd mylinkshelf
npm install
```

**Load the extension in Chrome**

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select the `mylinkshelf` folder
4. Pin **MyLinkShelf** from the puzzle-piece menu

After code changes, click ↻ on the extension card and reopen the popup.

**Scripts**

```bash
npm test          # run unit tests
npm run lint      # check code style
npm run format    # auto-format code
```

## Project structure

```
mylinkshelf/
├── manifest.json        # Extension entry point
├── src/
│   ├── popup/           # Quick-save popup
│   ├── library/         # Full-page library & search
│   ├── background/      # Service worker (shortcuts, context menu)
│   ├── lib/             # Storage, search, URL & category logic
│   ├── shared/          # Shared styles and UI helpers
│   └── assets/icons/
├── specs/               # Feature specs (spec-driven development)
├── tests/               # Unit tests
└── CLAUDE.md            # Project guide for Claude Code
```

## Roadmap

- [x] **M1** Project skeleton
- [x] **M2** Quick-save popup
- [x] **M3** Library page
- [x] **M4** Search
- [x] **M5** Backup & shortcuts
- [ ] **Phase 2** Companion website & cross-device sync

## Privacy

MyLinkShelf stores everything locally in your browser using `chrome.storage.local`.
No data is sent to any server. Uninstalling the extension deletes your data, so use **Export** to keep a backup.

## License

Copyright © 2026 Satish Pai B. All rights reserved.
This is proprietary software; see [LICENSE](LICENSE).

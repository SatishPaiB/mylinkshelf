# 000 — Product Spec: MyLinkShelf v1

## Problem
Browser bookmarks are a dumping ground: no descriptions, weak search, no sense of "have I watched/read this yet".
I want to save YouTube videos, blog posts and any other link with a category and a one-line note, and find them again by searching.

## Users
Just me, on one browser, for now. Phase 2 adds a website + sync across devices.

## Features by milestone
Each milestone becomes its own spec file (`specs/00N-*.md`) before implementation.

### M1 — Skeleton (`001-skeleton.md`)
- [ ] `manifest.json`, icons, empty popup and library pages load via "Load unpacked" with no console errors.
- [ ] `storage.js` with `getAll()`, `saveLink()`, `updateLink()`, `deleteLink()`, `upsertCategory()`, schema v1 init on install.
- [ ] Vitest runs with a `chrome.storage` mock.

### M2 — Quick save popup (`002-quick-save.md`)
- [ ] Clicking the icon opens the popup with current tab's URL, title and favicon pre-filled (title editable).
- [ ] Category field: type-ahead list of existing categories; selecting one assigns it.
- [ ] If the typed name doesn't exist, offer "Create category “X”"; created on save.
- [ ] A suggested category is pre-selected based on the site (YouTube → Videos, github.com → Code, etc.) when one exists.
- [ ] One-line description (max 200 chars, counter shown) and optional comma-separated tags.
- [ ] Save writes to storage, shows "Saved ✓", closes after ~1s.
- [ ] Saving the same URL again shows "Already saved in <Category>" with an Edit option instead of duplicating.
- [ ] Unsupported pages (`chrome://`, Web Store, etc.) show a friendly message.
- [ ] Keyboard: Ctrl/Cmd+Shift+S opens the popup; Enter saves; Esc closes.
- [ ] "Open Library" button in the popup opens the library in a new tab.

### M3 — Library page (`003-library.md`)
- [ ] Sidebar lists categories with link counts, plus "All", "Unread", "Pinned".
- [ ] Main area shows links as cards: favicon/thumbnail, title, description, tags, domain, date, category chip.
- [ ] Click a card opens the link in a new tab.
- [ ] Toggle status unread/done ("I've gone through this"), pin/unpin.
- [ ] Edit link (title, description, category, tags) and delete (with undo toast).
- [ ] Rename, recolor and delete categories (deleting asks where to move its links).
- [ ] Sort: newest, oldest, title A–Z.

### M4 — Search (`004-search.md`)
- [ ] Single search box at the top of the library; results update as you type.
- [ ] Matches title, description, tags, domain and category name; case-insensitive; multiple words = AND.
- [ ] Filters: `#tag`, `cat:name`, `is:unread`, `is:done`, `site:youtube.com`.
- [ ] Matching text highlighted in results.
- [ ] `/` focuses search; arrow keys + Enter open results.
- [ ] Under 50 ms for 10,000 links.

### M5 — Safety & convenience (`005-backup-and-shortcuts.md`)
- [ ] Export all data to a JSON file; import JSON (merge by id, newest `updatedAt` wins).
- [ ] Right-click a link anywhere → "Save link to MyLinkShelf" (saves the link target, not the current page).
- [ ] Reminder in the library if no export has been done in 30 days.

## Future ideas (not scheduled)
- Auto-fetch the page's meta description to pre-fill the description field.
- "Watch later" queue view and YouTube video duration.
- Bulk import from Chrome bookmarks (needs `bookmarks` permission).
- Omnibox search: type `lv <words>` in the address bar to search saved links.
- Phase 2: website + sync via a backend (Supabase/Firebase) — `storage.js` is the swap point.

## Out of scope for v1
Accounts, cloud sync, sharing, mobile, AI features, any network requests.

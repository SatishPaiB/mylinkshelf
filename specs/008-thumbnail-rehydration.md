# Spec 008 — Thumbnail Re-hydration After Import

## Goal

After a CSV import (reinstall scenario or bulk-add), links should show meaningful thumbnails
and favicons rather than the generic placeholder, without requiring any broad host permissions.

## Background

Thumbnails are captured at **save time** (spec 006) via `chrome.scripting.executeScript` on the
active tab. After a CSV import the tab is unavailable, so spec 007's CSV format now includes
`thumbnailUrl` to cover the common case. This spec handles the remaining gaps:

1. Importing a CSV from an older export (before the `thumbnailUrl` column existed).
2. YouTube links where `thumbnailUrl` can be re-derived without any network call.
3. Favicons: `favIconUrl` from Chrome is usually a `data:` URI (not in CSV). After reinstall,
   Chrome's favicon cache for previously visited URLs is still present on disk.

## User stories

- As a user, after importing a CSV, YouTube videos immediately show their thumbnail — I don't
  need to re-save them.
- As a user, after importing a CSV, every link shows the site favicon (via Chrome's local cache)
  instead of the generic 🔗 placeholder, even if `favIconUrl` wasn't stored.
- As a user, the re-hydration is silent — no progress indicator, no extra click needed.

## Acceptance criteria

- [ ] After a CSV import, for each newly imported link that has no `thumbnailUrl`:
  - If the URL is a YouTube/youtu.be URL, `thumbnailUrl` is set to `hqdefault.jpg` via
    `youtubeThumbnailUrl()` and saved to storage before the library re-renders.
  - Other URLs: no change to storage (they will rely on the favicon fallback below).
- [ ] The library card uses `chrome://favicon2/?pageUrl=<url>&size=32` as a live favicon source
  when `link.favIconUrl` is absent or fails to load. This reads Chrome's favicon cache with no
  network request.
- [ ] `"favicons"` is added to the `permissions` array in `manifest.json` (required for
  `chrome://favicon2/` to be accessible from extension pages).
- [ ] The favicon fallback still degrades gracefully to the 🔗 emoji if `chrome://favicon2/`
  returns nothing (e.g. Chrome has no cached favicon for that URL).
- [ ] Re-hydration runs only on the newly imported links, not on all links in the store.
- [ ] `npm test` and `npm run lint` continue to pass.

## Implementation notes

### YouTube re-hydration (synchronous, no network)

In `mergeCsvImport()` (io.js): when building a link object, if `thumbnailUrl` is still empty
after reading the CSV column, call `youtubeThumbnailUrl(record.url)` as a fallback.
Result is stored directly in the merged store before it is written to `chrome.storage`.

### Favicon fallback (display-time, no storage change)

In `library.js` card renderer: when `link.favIconUrl` is falsy, construct
`chrome://favicon2/?pageUrl=${encodeURIComponent(link.url)}&size=32` and use it as the `<img>`
`src`. Attach an `error` handler that falls back to the 🔗 `<span>` as before.

## Permissions change

```json
"permissions": ["storage", "unlimitedStorage", "activeTab", "contextMenus", "scripting", "favicons"]
```

The `favicons` permission gives extension pages (including the library tab) read-only access to
Chrome's internal favicon store. It does not grant network access and shows no warning to users
during install.

## Files changed

| File | Change |
|---|---|
| `manifest.json` | Add `"favicons"` permission |
| `src/lib/io.js` | In `mergeCsvImport`: derive YouTube `thumbnailUrl` as fallback |
| `src/library/library.js` | Card renderer: `chrome://favicon2/` fallback for missing favicon |

## Out of scope

- Re-fetching OG thumbnails for non-YouTube links (requires `<all_urls>` host permission).
- Running re-hydration on JSON imports (JSON already preserves `thumbnailUrl` / `favIconUrl`).
- Storing the derived `chrome://favicon2/` URL back into the link record.
- Any UI for triggering a manual thumbnail refresh.

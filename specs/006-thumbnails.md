# 006 — Thumbnails: Visual Previews for Saved Links

## Goal

Make the Library more visually scannable by showing a relevant thumbnail for each saved link.
Thumbnails are captured at **save time** (not at display time) and stored in `Link.thumbnailUrl`.
Every link gets _something_ — either a real image or a styled placeholder — so the grid never looks broken.

---

## User stories

- As a user, when I browse my Library I can see a small visual for each link so I can recognise it faster than reading the title alone.
- As a user, YouTube videos show the video thumbnail so I know exactly which video I saved.
- As a user, blog posts show the article's hero image so I can tell articles apart at a glance.
- As a user, music tracks/albums show the artwork so the library feels like a music shelf.
- As a user, GitHub repos show the repository's social preview card.
- As a user, links where no image was found show a tidy placeholder (category color + domain initial) so the layout stays consistent.

---

## Acceptance criteria

- [ ] At save time, `thumbnailUrl` is populated for the link before it is written to storage.
- [ ] YouTube links always resolve to `hqdefault.jpg` (via `youtubeId()` in `url.js`; no network permission needed).
- [ ] Non-YouTube links: a content script runs on the active tab (using `activeTab` + `scripting`) to extract an OG/Twitter image; the first valid `https://` URL found is stored.
- [ ] If extraction fails or returns nothing, `thumbnailUrl` is left `undefined` (the placeholder renders client-side; nothing is stored for it).
- [ ] Library cards render a compact 16:9 thumbnail on the **right side** of the existing horizontal card layout (between the content column and the action buttons). Real image: `<img>` with `loading="lazy"`. Missing image: CSS placeholder (category color background, 2-letter domain initial centred in white).
- [ ] The thumbnail is a fixed-width block (~112 × 63 px) that never changes the card height or shifts any existing elements.
- [ ] Existing links saved before this feature show the placeholder (graceful degradation; no migration needed).
- [ ] New `scripting` permission is added to `manifest.json`; the existing `activeTab` permission already grants temporary host access when the popup is open — no `<all_urls>` needed.
- [ ] Thumbnail fetching errors are silent (never shown to the user, only `console.warn`'d).
- [ ] `npm test` and `npm run lint` continue to pass.

---

## Thumbnail strategy by link type

| Category / type | `detectType()` result | Source | How |
|---|---|---|---|
| YouTube video | `video` + domain `youtube.com` / `youtu.be` | `i.ytimg.com` CDN | Construct URL from `youtubeId()` — no fetch, no permissions |
| Spotify / Apple Music / SoundCloud / Bandcamp | `video` or `other` | `og:image` meta tag | Content script on active tab |
| Blog / news article | `article` | `og:image` → `twitter:image` → first `<img>` ≥ 200 × 200 | Content script on active tab |
| GitHub repo | `repo` | `og:image` (GitHub generates social cards automatically) | Content script on active tab |
| Documentation page | `doc` | `og:image` → `apple-touch-icon` → large favicon | Content script on active tab |
| Reddit post | `other` | `og:image` | Content script on active tab |
| Twitter / X post | `other` | `og:image` | Content script on active tab |
| Product / shopping | `other` | `og:image` | Content script on active tab |
| Anything else | any | Placeholder | No fetch; rendered via CSS |

### Placeholder design (CSS-only, no image stored)

```
┌──────────────────────────────┐
│                              │  background: category color (or #6b7280 if none)
│           YT                 │  letter: first 2 chars of domain, uppercase, white, 2 rem
│                              │
└──────────────────────────────┘
```

---

## Extraction logic (content script snippet)

A tiny inline function injected via `chrome.scripting.executeScript` on the active tab:

```js
// runs inside the page — returns the best thumbnail URL or null
() => {
  const og = document.querySelector('meta[property="og:image"]')?.content;
  const tw = document.querySelector('meta[name="twitter:image"]')?.content;
  if (og?.startsWith('https://')) return og;
  if (tw?.startsWith('https://')) return tw;
  // fallback: first large enough <img>
  for (const img of document.images) {
    if (img.naturalWidth >= 200 && img.naturalHeight >= 200 && img.src.startsWith('https://'))
      return img.src;
  }
  return null;
}
```

Only `https://` URLs are accepted — no `data:`, `blob:`, or `http://` images stored.

---

## UI notes

### Library card layout (updated)

The existing horizontal layout is preserved. The thumbnail is inserted between the content column and the action buttons:

```
┌──────────────────────────────────────────────────┐
│  🔗  Title                       [thumb] Edit    │
│      description…                       Mark done│
│      #tag  #tag  domain · date          Pin      │
│      [Category]  ○ unread               Delete   │
└──────────────────────────────────────────────────┘
```

- Thumbnail block: fixed `width: 112px; aspect-ratio: 16/9` (~63 px tall). `flex-shrink: 0`.
- `object-fit: cover` so tall images don't distort.
- Placeholder: same 112 × 63 box, category color background, 2-letter domain initial in white.
- No change to card height, padding, or any existing element.

### Popup (save flow)

No visible change. Thumbnail extraction happens silently in the background after the user clicks Save.
A failure never blocks saving.

---

## Data changes

No schema change. `Link.thumbnailUrl` already exists in schema v1 (marked optional `string=`).

---

## Permissions change

Add `"scripting"` to the `permissions` array in `manifest.json`:

```json
"permissions": ["storage", "unlimitedStorage", "activeTab", "contextMenus", "scripting"]
```

`activeTab` already grants temporary host permissions for the page that triggered the action (the popup opening), so `scripting` alone is sufficient — no broad host permissions needed.

---

## Files changed

| File | Change |
|---|---|
| `manifest.json` | Add `"scripting"` permission |
| `src/lib/url.js` | `extractThumbnailUrl(tab)` — calls `chrome.scripting.executeScript`; wraps YouTube shortcut |
| `src/popup/popup.js` | Call `extractThumbnailUrl()` after user hits Save; store result in link before writing |
| `src/library/library.css` | Thumbnail container styles; placeholder CSS |
| `src/library/library.js` | Render thumbnail `<img>` or placeholder in card template |
| `tests/lib/url.test.js` | Unit tests for YouTube URL construction; mock `extractThumbnailUrl` |

---

## Out of scope

- Fetching thumbnails for already-saved links (no background job; would need `<all_urls>` permission).
- Storing multiple thumbnail candidates or allowing the user to pick one.
- Video player previews or animated thumbnails.
- Thumbnail refresh / re-fetch on edit.
- Any thumbnail for `chrome://`, `file://`, or Web Store pages (these are blocked at capture anyway).

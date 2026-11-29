# Implementation Plan — 006 Thumbnails

Spec: `specs/006-thumbnails.md`
Status: Ready to implement

---

## Pre-flight observations (from reading the codebase)

1. **YouTube thumbnail already works.**
   `popup.js` lines 279–280 already construct `i.ytimg.com` URLs from `youtubeId()`.
   That logic stays but gets extracted into a named helper so it's testable.

2. **`thumbnailUrl` field already exists in the data model.**
   Schema v1 in `models.js` already declares `thumbnailUrl` as an optional string. No migration needed.

3. **`chrome.scripting` is NOT in `manifest.json` yet.**
   Current: `["storage", "unlimitedStorage", "activeTab", "contextMenus"]`
   Required: add `"scripting"`.

4. **CLAUDE.md rule: `src/lib/` must be pure (no `chrome.*`).**
   The spec draft put `extractThumbnailUrl` in `url.js` — that would break the purity rule.
   Correct placement: the `chrome.scripting.executeScript` call lives in `popup.js` as a local async helper.
   Only the pure URL-to-thumbnail mapping (`youtubeThumbnailUrl`) goes into `url.js`.

5. **`buildCard()` in `library.js` already renders favicon but has no thumbnail section.**
   The thumbnail block is inserted at the top of the `<article>` before the favicon/content row.

---

## Steps (implement in this order)

### Step 1 — `manifest.json`: add `scripting` permission

**File:** `manifest.json`
**Change:** Add `"scripting"` to the `permissions` array.

```json
"permissions": ["storage", "unlimitedStorage", "activeTab", "contextMenus", "scripting"]
```

**Why first:** every step that calls `chrome.scripting` will fail silently until this is in place.
Reload the extension after this change.

---

### Step 2 — `src/lib/url.js`: add `youtubeThumbnailUrl()`

**File:** `src/lib/url.js`
**Change:** Export a new pure function below `youtubeId()`.

```js
/**
 * Returns the hqdefault thumbnail URL for a YouTube link, or null for all other URLs.
 * @param {string} rawUrl
 * @returns {string|null}
 */
export function youtubeThumbnailUrl(rawUrl) {
  const id = youtubeId(rawUrl);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}
```

**Why:** extracts the inline string construction from `popup.js` into a testable, named function.
The existing `youtubeId()` already has full test coverage so this is a thin, safe wrapper.

---

### Step 3 — `tests/lib/url.test.js`: tests for `youtubeThumbnailUrl()`

**File:** `tests/lib/url.test.js`
**Change:** Import `youtubeThumbnailUrl` and add a `describe` block.

Test cases to cover:

| Input | Expected output |
|---|---|
| `https://www.youtube.com/watch?v=dQw4w9WgXcQ` | `https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg` |
| `https://youtu.be/dQw4w9WgXcQ` | `https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg` |
| `https://www.youtube.com/shorts/abcd1234` | `https://i.ytimg.com/vi/abcd1234/hqdefault.jpg` |
| `https://github.com/user/repo` | `null` |
| `https://medium.com/article` | `null` |

Run `npm test` after this step — all existing + new tests must pass.

---

### Step 4 — `src/popup/popup.js`: OG extraction + wire into save flow

**File:** `src/popup/popup.js`

#### 4a. Add `extractOgImage(tabId)` helper (above `handleSave`)

```js
/**
 * Runs a content script on the tab to extract an og:image / twitter:image URL.
 * Returns the first https:// URL found, or null on failure.
 * @param {number} tabId
 * @returns {Promise<string|null>}
 */
async function extractOgImage(tabId) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const og = document.querySelector('meta[property="og:image"]')?.content;
        const tw = document.querySelector('meta[name="twitter:image"]')?.content;
        if (og?.startsWith('https://')) return og;
        if (tw?.startsWith('https://')) return tw;
        for (const img of document.images) {
          if (img.naturalWidth >= 200 && img.naturalHeight >= 200 && img.src.startsWith('https://'))
            return img.src;
        }
        return null;
      },
    });
    return typeof result === 'string' ? result : null;
  } catch (err) {
    console.warn('[thumbnail] extractOgImage failed:', err.message);
    return null;
  }
}
```

#### 4b. Update `handleSave()` — replace the existing thumbnail lines

**Current code (lines 279–280):**
```js
const videoId = youtubeId(rawUrl);
const thumbnailUrl = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined;
```

**Replace with:**
```js
import { youtubeThumbnailUrl } from '../lib/url.js';   // add to top-of-file imports

// inside handleSave():
const thumbnailUrl =
  youtubeThumbnailUrl(rawUrl) ??
  (await extractOgImage(currentTab.id)) ??
  undefined;
```

**Why `??` not `||`:** `youtubeThumbnailUrl` returns `null` (not empty string), so nullish coalescing is correct.
`extractOgImage` only runs when YouTube returns null — avoids a scripting round-trip for YouTube links.

Also update the import line at the top of `popup.js`:
```js
import { normalizeUrl, getDomain, detectType, isUnsupportedPage, youtubeId, youtubeThumbnailUrl } from '../lib/url.js';
```
(Remove the now-redundant `youtubeId` usage for thumbnail construction; `youtubeId` can stay if used elsewhere — check usages.)

---

### Step 5 — `src/library/library.css`: thumbnail styles

**File:** `src/library/library.css`
**Change:** Add compact thumbnail styles. The card's existing horizontal `display: flex` layout is **not changed** — the thumbnail sits between the content column and the action buttons as a fixed-width block.

```css
/* ── Thumbnails ───────────────────────────────────────────── */
.link-card__thumbnail {
  width: 112px;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--color-border);
  flex-shrink: 0;
  align-self: flex-start;
}

.link-card__thumbnail-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.link-card__thumbnail-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
  font-weight: 700;
  color: #fff;
  letter-spacing: 0.05em;
  user-select: none;
  /* background set inline from cat.color */
}
```

**Notes:**
- Fixed `width: 112px` with `aspect-ratio: 16/9` → ~63 px tall.
- `align-self: flex-start` so it doesn't stretch to the card's full height.
- Placeholder `background` is set inline from `cat.color`, fallback `#6b7280`.

---

### Step 6 — `src/library/library.js`: render thumbnail in `buildCard()`

**File:** `src/library/library.js`
**Change:** Insert thumbnail block at the top of `buildCard()`, before the `faviconEl` / `content` rows.

#### Derive the domain initial

```js
// 2-letter placeholder text: first 2 chars of domain, uppercase
const placeholderText = (link.domain || '?').replace(/^www\./, '').slice(0, 2).toUpperCase();
const placeholderBg = cat?.color || '#6b7280';
```

#### Build thumbnail element

```js
let thumbnailEl;
if (link.thumbnailUrl) {
  const img = el('img', {
    className: 'link-card__thumbnail-img',
    src: link.thumbnailUrl,
    alt: '',
    loading: 'lazy',
  });
  img.addEventListener('error', () => {
    // swap to placeholder if the image fails to load
    img.replaceWith(makePlaceholder(placeholderText, placeholderBg));
  });
  thumbnailEl = el('div', { className: 'link-card__thumbnail' }, img);
} else {
  thumbnailEl = el('div', { className: 'link-card__thumbnail' },
    makePlaceholder(placeholderText, placeholderBg)
  );
}
```

#### Helper `makePlaceholder` (top of file, outside `buildCard`)

```js
function makePlaceholder(text, bgColor) {
  return el('div', {
    className: 'link-card__thumbnail-placeholder',
    textContent: text,
    style: { background: bgColor },
  });
}
```

#### Wire into `article`

Insert `thumbnailEl` between `content` and `actions` to preserve the existing horizontal layout:

```js
article.append(faviconEl, content, thumbnailEl, actions);
```

No `.link-card__body` wrapper needed — the card's existing `display: flex` row handles alignment.

---

## Testing checklist

After all steps:

- [ ] `npm test` — all existing tests pass + new `youtubeThumbnailUrl` tests pass
- [ ] `npm run lint` — no errors
- [ ] Manual: reload extension via chrome://extensions
- [ ] Save a YouTube video → Library card shows the video thumbnail
- [ ] Save a GitHub repo page → Library card shows GitHub's social preview card
- [ ] Save a Medium/blog article → Library card shows og:image if present
- [ ] Save a page with no OG image → Library card shows domain-initial placeholder
- [ ] Save a Spotify/SoundCloud URL → Library card shows album art
- [ ] Existing saved links (pre-feature) → all show placeholder, no crashes
- [ ] Image load failure (broken URL) → gracefully falls back to placeholder, no broken-image icon

---

## File change summary

| File | Type of change |
|---|---|
| `manifest.json` | Add `"scripting"` to permissions |
| `src/lib/url.js` | Add `youtubeThumbnailUrl()` export |
| `tests/lib/url.test.js` | Add `youtubeThumbnailUrl` describe block |
| `src/popup/popup.js` | Add `extractOgImage()`, update import, update `handleSave()` |
| `src/library/library.css` | Add thumbnail + placeholder CSS rules |
| `src/library/library.js` | Update `buildCard()` to prepend thumbnail, add `makePlaceholder()` |

**No schema change. No migration. No new npm packages.**

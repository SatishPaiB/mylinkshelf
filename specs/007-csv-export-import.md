# Spec 007 — CSV Export / Import

## Goal

Let non-technical users export their links to a spreadsheet-friendly CSV file and import them back.
Existing JSON export/import is unchanged.

## User stories

- As a non-technical user I can click **Export CSV** and open the downloaded file in Excel or Google Sheets.
- As a user I can edit the CSV in a spreadsheet, then import it back via **Import CSV** to update or bulk-add links.
- As a user, importing a CSV that was exported from MyLinkShelf creates no duplicates.
- As a user, if a category name in the CSV doesn't exist yet, it is created automatically on import.

## Acceptance criteria

- [ ] **Export CSV** button appears in the sidebar I/O section below Export JSON.
- [ ] Clicking it downloads `mylinkshelf-YYYY-MM-DD.csv` with correct RFC 4180 encoding.
- [ ] The first row is the header: `title,url,description,category,tags,type,status,pinned`.
- [ ] Soft-deleted (tombstoned) links are excluded from the export.
- [ ] Tags are stored as a pipe-separated string inside the tags column (`tag1|tag2`).
- [ ] The `category` column uses the category's human-readable name, not its UUID.
- [ ] Fields containing commas, double quotes, or newlines are properly double-quote–escaped.
- [ ] **Import CSV** button (file picker accepting `.csv`) appears in the sidebar I/O section.
- [ ] Clicking Import CSV and selecting a valid file merges records into the store.
- [ ] Import requires at minimum `url` and `title` columns (others are optional).
- [ ] On import, category names are matched case-insensitively; unmatched names create a new category.
- [ ] Rows with duplicate `normalizedUrl` values (against existing links) are skipped, not duplicated.
- [ ] A toast summarises: links imported, categories created, duplicates skipped, rows with errors.
- [ ] Invalid `type` values fall back to `other`; invalid `status` values fall back to `unread`.
- [ ] `thumbnailUrl` column is included in export and restored on import.
- [ ] `favIconUrl` column is included in export only when the stored value is an `https://` URL (data: URIs are skipped).
- [ ] `npm test` passes (new CSV functions have unit tests).

## CSV column spec

| Column       | Required | Notes |
|--------------|----------|-------|
| title        | Yes      | Page title, editable |
| url          | Yes      | Original URL |
| description  | No       | Max 200 chars |
| category     | No       | Category name; created on import if new |
| tags         | No       | Pipe-separated: `design|css|reference` |
| type         | No       | `video`, `article`, `repo`, `doc`, `other`; defaults to `other` |
| status       | No       | `unread`, `done`; defaults to `unread` |
| pinned       | No       | `true` or `false`; defaults to `false` |
| thumbnailUrl | No       | Full `https://` thumbnail URL; restored as-is on import |
| favIconUrl   | No       | Only exported if stored value starts with `https://` (data: URIs are skipped to keep CSV size reasonable); restored as-is on import |

Extra columns in an imported CSV are ignored.
Adding `thumbnailUrl` makes export → reinstall → import lossless for thumbnail images.
YouTube thumbnails that are missing after import are auto-derived from the video URL — no network call needed (see spec 008).

## UI notes

- Both Export CSV and Import CSV sit in `sidebar__io` alongside the existing JSON buttons.
- Toast on export: "Data exported as CSV".
- Toast on import success: "Imported N links, created M categories, skipped K duplicates."
- Toast on import with row errors: warning-level, same message plus "(X rows had errors)".
- Toast on import failure (bad CSV, missing required columns): error-level with reason.

## Data changes

- No schema change.
- No new storage keys.
- `src/lib/io.js` gains: `exportToCsv`, `parseCsvImport`, `mergeCsvImport`, `downloadCsv`,
  `makeCsvExportFilename` and two internal helpers (`csvField`, `parseCsvRows`).
- `io.js` now imports `createLink`, `createCategory` from `models.js` and `normalizeUrl`, `getDomain`
  from `url.js` — all pure, no circular dependency.

## Out of scope

- Auto-detecting format on import (user picks JSON vs CSV explicitly).
- Exporting categories separately (categories are embedded as names in each link row).
- Supporting other spreadsheet formats (.xlsx, .ods).
- Exporting/importing thumbnails or favicons.

/**
 * Export and import utilities for MyLinkShelf data.
 * downloadJson / downloadCsv are DOM-touching — call only from library.js.
 */

import { createLink, createCategory } from './models.js';
import { normalizeUrl, getDomain, youtubeThumbnailUrl } from './url.js';

/**
 * @typedef {Object} ExportEnvelope
 * @property {number} schemaVersion
 * @property {string} exportedAt
 * @property {number} linkCount
 * @property {number} categoryCount
 * @property {{ [id: string]: import('./models.js').Category }} categories
 * @property {{ [id: string]: import('./models.js').Link }} links
 */

/**
 * @typedef {Object} ImportResult
 * @property {import('./models.js').Link[]} links
 * @property {import('./models.js').Category[]} categories
 * @property {string[]} errors
 * @property {boolean} ok
 * @property {number} schemaVersion
 */

/**
 * Serialize the store to a JSON string with export metadata.
 * @param {import('./models.js').Store} store
 * @returns {string}
 */
export function exportToJson(store) {
  const links = Object.values(store.links ?? {});
  const categories = Object.values(store.categories ?? {});
  /** @type {ExportEnvelope} */
  const envelope = {
    schemaVersion: store.schemaVersion ?? 1,
    exportedAt: new Date().toISOString(),
    linkCount: links.length,
    categoryCount: categories.length,
    categories: store.categories ?? {},
    links: store.links ?? {},
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * Parse and validate an imported JSON string.
 * Validates each link/category individually; collects non-fatal errors.
 * @param {string} json
 * @returns {ImportResult}
 */
export function parseImport(json) {
  /** @type {ImportResult} */
  const result = { links: [], categories: [], errors: [], ok: false, schemaVersion: 1 };

  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch (e) {
    result.errors.push(`Invalid JSON: ${e.message}`);
    return result;
  }

  result.ok = true;
  result.schemaVersion = parsed.schemaVersion ?? 1;

  // Parse categories
  const rawCategories = parsed.categories;
  if (rawCategories && typeof rawCategories === 'object') {
    for (const [id, cat] of Object.entries(rawCategories)) {
      if (!cat || typeof cat !== 'object') {
        result.errors.push(`Category ${id}: not an object, skipped.`);
        continue;
      }
      if (!cat.id || !cat.name) {
        result.errors.push(`Category ${id}: missing id or name, skipped.`);
        continue;
      }
      result.categories.push(cat);
    }
  }

  // Parse links
  const rawLinks = parsed.links;
  if (rawLinks && typeof rawLinks === 'object') {
    for (const [id, link] of Object.entries(rawLinks)) {
      if (!link || typeof link !== 'object') {
        result.errors.push(`Link ${id}: not an object, skipped.`);
        continue;
      }
      if (!link.id || !link.url || !link.title) {
        result.errors.push(`Link ${id}: missing id, url, or title, skipped.`);
        continue;
      }
      result.links.push(link);
    }
  }

  return result;
}

/**
 * Merge imported data into an existing store.
 * Conflict resolution: highest updatedAt wins.
 * Never removes existing records.
 * Returns a new store object (does not mutate existing).
 * @param {import('./models.js').Store} existing
 * @param {ImportResult} imported
 * @returns {import('./models.js').Store}
 */
export function mergeImport(existing, imported) {
  const categories = { ...(existing.categories ?? {}) };
  const links = { ...(existing.links ?? {}) };

  for (const cat of imported.categories) {
    const existing_ = categories[cat.id];
    if (!existing_ || (cat.updatedAt ?? 0) >= (existing_.updatedAt ?? 0)) {
      categories[cat.id] = cat;
    }
  }

  for (const link of imported.links) {
    const existing_ = links[link.id];
    if (!existing_ || (link.updatedAt ?? 0) >= (existing_.updatedAt ?? 0)) {
      links[link.id] = link;
    }
  }

  return { schemaVersion: existing.schemaVersion ?? 1, categories, links };
}

/**
 * Trigger a browser download of a JSON file.
 * Creates a Blob URL, clicks a hidden anchor, then revokes the URL.
 * NOTE: DOM-touching; call only from UI code (library.js).
 * @param {string} json
 * @param {string} filename
 */
export function downloadJson(json, filename) {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generate an export filename with the current date.
 * @returns {string} e.g. "mylinkshelf-2026-11-28.json"
 */
export function makeExportFilename() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `mylinkshelf-${yyyy}-${mm}-${dd}.json`;
}

// ── CSV export / import ───────────────────────────────────────────────────────

/** Column order for CSV export/import. */
const CSV_HEADERS = ['title', 'url', 'description', 'category', 'tags', 'type', 'status', 'pinned', 'thumbnailUrl', 'favIconUrl'];

/**
 * Escape one CSV field value per RFC 4180.
 * @param {string|boolean|number} val
 * @returns {string}
 */
function csvField(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\r') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

/**
 * Parse a CSV string into an array of rows, each an array of field strings.
 * Handles quoted fields (embedded commas, newlines, escaped double quotes).
 * @param {string} csv
 * @returns {string[][]}
 */
function parseCsvRows(csv) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < csv.length) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') { // escaped double-quote inside quoted field
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        field += ch;
        i++;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === ',') {
        row.push(field);
        field = '';
        i++;
      } else if (ch === '\r') {
        if (csv[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else {
        field += ch;
        i++;
      }
    }
  }
  if (row.length || field) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * Serialize the store to a CSV string.
 * Soft-deleted (tombstoned) links are excluded.
 * Tags are pipe-separated within their column.
 * @param {import('./models.js').Store} store
 * @returns {string}
 */
export function exportToCsv(store) {
  const categories = store.categories ?? {};
  const links = Object.values(store.links ?? {}).filter(l => !l.deletedAt);
  const rows = [CSV_HEADERS];
  for (const link of links) {
    rows.push([
      link.title ?? '',
      link.url ?? '',
      link.description ?? '',
      categories[link.categoryId]?.name ?? '',
      (link.tags ?? []).join('|'),
      link.type ?? 'other',
      link.status ?? 'unread',
      String(link.pinned ?? false),
      link.thumbnailUrl ?? '',
      // Skip data: URIs to keep CSV size manageable; https:// favicons are fine
      (link.favIconUrl?.startsWith('https://') ? link.favIconUrl : ''),
    ]);
  }
  return rows.map(r => r.map(csvField).join(',')).join('\r\n');
}

/**
 * @typedef {Object} CsvRecord
 * @property {string} url
 * @property {string} title
 * @property {string} description
 * @property {string} categoryName
 * @property {string[]} tags
 * @property {import('./models.js').LinkType} type
 * @property {import('./models.js').LinkStatus} status
 * @property {boolean} pinned
 * @property {string|undefined} thumbnailUrl
 * @property {string|undefined} favIconUrl
 */

/**
 * @typedef {Object} CsvImportResult
 * @property {CsvRecord[]} records
 * @property {string[]} errors
 * @property {boolean} ok
 */

const VALID_TYPES = new Set(['video', 'article', 'repo', 'doc', 'other']);
const VALID_STATUSES = new Set(['unread', 'done']);

/**
 * Parse and validate a CSV string for import.
 * Requires at minimum "url" and "title" columns; all others are optional.
 * @param {string} csv
 * @returns {CsvImportResult}
 */
export function parseCsvImport(csv) {
  /** @type {CsvImportResult} */
  const result = { records: [], errors: [], ok: false };

  let allRows;
  try {
    allRows = parseCsvRows(csv.trim());
  } catch (e) {
    result.errors.push(`CSV parse error: ${e.message}`);
    return result;
  }

  if (allRows.length < 2) {
    result.errors.push('No data rows found in CSV.');
    return result;
  }

  const headers = allRows[0].map(h => h.trim().toLowerCase());
  const urlIdx = headers.indexOf('url');
  const titleIdx = headers.indexOf('title');

  if (urlIdx === -1) {
    result.errors.push('CSV is missing required "url" column.');
    return result;
  }
  if (titleIdx === -1) {
    result.errors.push('CSV is missing required "title" column.');
    return result;
  }

  result.ok = true;

  const descIdx = headers.indexOf('description');
  const catIdx = headers.indexOf('category');
  const tagsIdx = headers.indexOf('tags');
  const typeIdx = headers.indexOf('type');
  const statusIdx = headers.indexOf('status');
  const pinnedIdx = headers.indexOf('pinned');
  const thumbIdx = headers.indexOf('thumbnailurl');
  const faviconIdx = headers.indexOf('faviconurl');

  for (let i = 1; i < allRows.length; i++) {
    const row = allRows[i];
    if (row.length === 1 && !row[0].trim()) continue; // skip truly blank lines

    const url = (row[urlIdx] ?? '').trim();
    const title = (row[titleIdx] ?? '').trim();
    if (!url || !title) {
      result.errors.push(`Row ${i + 1}: missing url or title — skipped.`);
      continue;
    }

    const rawTags = tagsIdx !== -1 ? (row[tagsIdx] ?? '') : '';
    const tags = rawTags.split('|').map(t => t.trim().toLowerCase()).filter(Boolean);

    const rawType = typeIdx !== -1 ? (row[typeIdx] ?? '').trim() : '';
    const type = /** @type {import('./models.js').LinkType} */ (VALID_TYPES.has(rawType) ? rawType : 'other');

    const rawStatus = statusIdx !== -1 ? (row[statusIdx] ?? '').trim() : '';
    const status = /** @type {import('./models.js').LinkStatus} */ (VALID_STATUSES.has(rawStatus) ? rawStatus : 'unread');

    const pinnedStr = pinnedIdx !== -1 ? (row[pinnedIdx] ?? '').trim().toLowerCase() : '';

    const rawThumb = thumbIdx !== -1 ? (row[thumbIdx] ?? '').trim() : '';
    const rawFavicon = faviconIdx !== -1 ? (row[faviconIdx] ?? '').trim() : '';

    result.records.push({
      url,
      title,
      description: descIdx !== -1 ? (row[descIdx] ?? '').trim() : '',
      categoryName: catIdx !== -1 ? (row[catIdx] ?? '').trim() : '',
      tags,
      type,
      status,
      pinned: pinnedStr === 'true',
      thumbnailUrl: rawThumb || undefined,
      favIconUrl: rawFavicon || undefined,
    });
  }

  return result;
}

/**
 * @typedef {Object} CsvMergeResult
 * @property {import('./models.js').Store} store
 * @property {number} added
 * @property {number} skipped
 * @property {string[]} categoriesCreated
 */

/**
 * Merge CSV import records into an existing store.
 * Category names are matched case-insensitively; new names create a new category.
 * Duplicate URLs (by normalizedUrl against active links) are skipped.
 * @param {import('./models.js').Store} existing
 * @param {CsvImportResult} csvResult
 * @returns {CsvMergeResult}
 */
export function mergeCsvImport(existing, csvResult) {
  const categories = { ...(existing.categories ?? {}) };
  const links = { ...(existing.links ?? {}) };

  // Build name → category map (case-insensitive)
  /** @type {{ [lower: string]: import('./models.js').Category }} */
  const catByName = {};
  for (const cat of Object.values(categories)) {
    catByName[cat.name.toLowerCase()] = cat;
  }

  // Build normalizedUrl set for active links (no tombstones)
  const existingNormUrls = new Set(
    Object.values(links).filter(l => !l.deletedAt).map(l => l.normalizedUrl),
  );

  let added = 0;
  let skipped = 0;
  const categoriesCreated = [];

  for (const record of csvResult.records) {
    const normUrl = normalizeUrl(record.url);
    if (existingNormUrls.has(normUrl)) {
      skipped++;
      continue;
    }

    // Find or create category
    let cat = null;
    if (record.categoryName) {
      const key = record.categoryName.toLowerCase();
      if (catByName[key]) {
        cat = catByName[key];
      } else {
        cat = createCategory({ name: record.categoryName }, Object.values(categories));
        categories[cat.id] = cat;
        catByName[key] = cat;
        categoriesCreated.push(record.categoryName);
      }
    }

    // thumbnailUrl: use CSV value if present, else derive YouTube thumbnail as fallback
    const thumbnailUrl = record.thumbnailUrl || youtubeThumbnailUrl(record.url) || undefined;

    const link = {
      ...createLink({
        url: record.url,
        normalizedUrl: normUrl,
        title: record.title,
        description: record.description,
        categoryId: cat?.id ?? '',
        tags: record.tags,
        domain: getDomain(record.url),
        type: record.type,
        thumbnailUrl,
        favIconUrl: record.favIconUrl,
      }),
      status: record.status,
      pinned: record.pinned,
    };

    links[link.id] = link;
    existingNormUrls.add(normUrl);
    added++;
  }

  return {
    store: { schemaVersion: existing.schemaVersion ?? 1, categories, links },
    added,
    skipped,
    categoriesCreated,
  };
}

/**
 * Trigger a browser download of a CSV file.
 * NOTE: DOM-touching; call only from UI code (library.js).
 * @param {string} csv
 * @param {string} filename
 */
export function downloadCsv(csv, filename) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generate a CSV export filename with the current date.
 * @returns {string} e.g. "mylinkshelf-2026-11-28.csv"
 */
export function makeCsvExportFilename() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `mylinkshelf-${yyyy}-${mm}-${dd}.csv`;
}

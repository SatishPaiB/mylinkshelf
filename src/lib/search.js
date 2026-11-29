/**
 * Search, filter, and rank logic for MyLinkShelf.
 * Pure functions — no DOM, no chrome.* API calls.
 * Must handle 10,000 links in under 50 ms.
 */

/**
 * @typedef {Object} SearchDocument
 * @property {import('./models.js').Link} link
 * @property {string} categoryName
 * @property {string} titleLower
 * @property {string} descLower
 * @property {string[]} tagsLower
 * @property {string} domainLower
 * @property {string} categoryNameLower
 */

/**
 * @typedef {Object} ParsedQuery
 * @property {string[]} words
 * @property {string[]} tags
 * @property {string|null} category
 * @property {'unread'|'done'|null} status
 * @property {string|null} site
 * @property {'newest'|'oldest'|'title'} sort
 */

/**
 * @typedef {Object} MatchRanges
 * @property {[number, number][]} [title]
 * @property {[number, number][]} [description]
 * @property {[number, number][]} [domain]
 */

/**
 * @typedef {Object} SearchResult
 * @property {import('./models.js').Link} link
 * @property {string} categoryName
 * @property {number} score
 * @property {MatchRanges} highlights
 */

const SCORE_TITLE    = 10;
const SCORE_TAGS     = 8;
const SCORE_DESC     = 5;
const SCORE_DOMAIN   = 3;
const SCORE_CATEGORY = 2;

/**
 * Build a flat array of search documents from raw store data.
 * Excludes soft-deleted links. Pre-lowercases all text fields.
 * Call once when the library loads; re-call after any write.
 * @param {{ [id: string]: import('./models.js').Link }} links
 * @param {{ [id: string]: import('./models.js').Category }} categories
 * @returns {SearchDocument[]}
 */
export function buildSearchIndex(links, categories) {
  const docs = [];
  for (const link of Object.values(links)) {
    if (link.deletedAt) continue;
    const categoryName = categories[link.categoryId]?.name ?? 'Uncategorized';
    docs.push({
      link,
      categoryName,
      titleLower: (link.title ?? '').toLowerCase(),
      descLower: (link.description ?? '').toLowerCase(),
      tagsLower: (link.tags ?? []).map((t) => t.toLowerCase()),
      domainLower: (link.domain ?? '').toLowerCase(),
      categoryNameLower: categoryName.toLowerCase(),
    });
  }
  return docs;
}

/**
 * Parse a raw query string into structured tokens.
 * @param {string} raw
 * @returns {ParsedQuery}
 */
export function parseQuery(raw) {
  /** @type {ParsedQuery} */
  const result = { words: [], tags: [], category: null, status: null, site: null, sort: 'newest' };
  if (!raw || !raw.trim()) return result;

  for (const token of raw.trim().split(/\s+/)) {
    if (token.startsWith('#')) {
      const tag = token.slice(1).toLowerCase();
      if (tag) result.tags.push(tag);
    } else if (token.toLowerCase().startsWith('cat:')) {
      result.category = token.slice(4).toLowerCase() || null;
    } else if (token.toLowerCase() === 'is:unread') {
      result.status = 'unread';
    } else if (token.toLowerCase() === 'is:done') {
      result.status = 'done';
    } else if (token.toLowerCase().startsWith('site:')) {
      result.site = token.slice(5).toLowerCase() || null;
    } else if (token.toLowerCase().startsWith('sort:')) {
      const s = token.slice(5).toLowerCase();
      if (s === 'oldest' || s === 'title') result.sort = s;
    } else {
      result.words.push(token.toLowerCase());
    }
  }
  return result;
}

/**
 * Filter and rank search documents.
 * @param {SearchDocument[]} index
 * @param {ParsedQuery} query
 * @returns {SearchResult[]}
 */
export function searchLinks(index, query) {
  const hasFilters =
    query.words.length > 0 ||
    query.tags.length > 0 ||
    query.category !== null ||
    query.status !== null ||
    query.site !== null;

  const results = [];

  for (const doc of index) {
    // Status filter
    if (query.status && doc.link.status !== query.status) continue;

    // Site filter
    if (query.site && !doc.domainLower.includes(query.site)) continue;

    // Category filter
    if (query.category && !doc.categoryNameLower.includes(query.category)) continue;

    // Tag filter — all specified tags must be present
    if (query.tags.length > 0) {
      const allTagsMatch = query.tags.every((t) => doc.tagsLower.includes(t));
      if (!allTagsMatch) continue;
    }

    // Word filter + scoring
    let score = 0;
    /** @type {MatchRanges} */
    const highlights = {};

    if (query.words.length > 0) {
      let allWordsMatch = true;
      for (const word of query.words) {
        let wordMatched = false;

        const titleRanges = findMatchRanges(doc.titleLower, word);
        if (titleRanges.length > 0) {
          score += SCORE_TITLE;
          highlights.title = mergeRanges([...(highlights.title ?? []), ...titleRanges]);
          wordMatched = true;
        }

        const tagMatch = doc.tagsLower.some((t) => t.includes(word));
        if (tagMatch) {
          score += SCORE_TAGS;
          wordMatched = true;
        }

        const descRanges = findMatchRanges(doc.descLower, word);
        if (descRanges.length > 0) {
          score += SCORE_DESC;
          highlights.description = mergeRanges([...(highlights.description ?? []), ...descRanges]);
          wordMatched = true;
        }

        const domainRanges = findMatchRanges(doc.domainLower, word);
        if (domainRanges.length > 0) {
          score += SCORE_DOMAIN;
          highlights.domain = mergeRanges([...(highlights.domain ?? []), ...domainRanges]);
          wordMatched = true;
        }

        const catRanges = findMatchRanges(doc.categoryNameLower, word);
        if (catRanges.length > 0) {
          score += SCORE_CATEGORY;
          wordMatched = true;
        }

        if (!wordMatched) { allWordsMatch = false; break; }
      }
      if (!allWordsMatch) continue;
    }

    results.push({ link: doc.link, categoryName: doc.categoryName, score, highlights });
  }

  // Sort results
  return sortResults(results, query.sort, hasFilters);
}

/**
 * Sort search results.
 * @param {SearchResult[]} results
 * @param {'newest'|'oldest'|'title'} sort
 * @param {boolean} hasFilters - if true, sort by score first
 * @returns {SearchResult[]}
 */
function sortResults(results, sort, hasFilters) {
  return results.sort((a, b) => {
    // If filtering, rank by score first
    if (hasFilters && a.score !== b.score) return b.score - a.score;

    if (sort === 'oldest') return a.link.createdAt - b.link.createdAt;
    if (sort === 'title') return a.link.title.localeCompare(b.link.title);
    // newest (default)
    return b.link.createdAt - a.link.createdAt;
  });
}

/**
 * Find all non-overlapping match positions of a word in a field string.
 * Both field and word must already be lowercased.
 * @param {string} field
 * @param {string} word
 * @returns {[number, number][]} array of [start, end] (exclusive end)
 */
export function findMatchRanges(field, word) {
  if (!field || !word) return [];
  const ranges = [];
  let start = 0;
  while (start < field.length) {
    const idx = field.indexOf(word, start);
    if (idx === -1) break;
    ranges.push([idx, idx + word.length]);
    start = idx + word.length;
  }
  return ranges;
}

/**
 * Merge overlapping or adjacent ranges and sort by start position.
 * @param {[number, number][]} ranges
 * @returns {[number, number][]}
 */
function mergeRanges(ranges) {
  if (ranges.length === 0) return ranges;
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const last = merged[merged.length - 1];
    if (ranges[i][0] <= last[1]) {
      last[1] = Math.max(last[1], ranges[i][1]);
    } else {
      merged.push(ranges[i]);
    }
  }
  return merged;
}

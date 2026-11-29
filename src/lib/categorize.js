/**
 * Category suggestion logic based on domain and link type.
 * Pure functions — no DOM, no chrome.* API calls.
 */

/**
 * @typedef {Object} DomainSuggestion
 * @property {string} categoryName
 * @property {import('./models.js').LinkType} type
 */

/** @type {{ [domain: string]: DomainSuggestion }} */
export const DOMAIN_SUGGESTIONS = {
  'youtube.com':          { categoryName: 'Videos',   type: 'video' },
  'youtu.be':             { categoryName: 'Videos',   type: 'video' },
  'vimeo.com':            { categoryName: 'Videos',   type: 'video' },
  'twitch.tv':            { categoryName: 'Videos',   type: 'video' },
  'loom.com':             { categoryName: 'Videos',   type: 'video' },
  'github.com':           { categoryName: 'Code',     type: 'repo' },
  'gitlab.com':           { categoryName: 'Code',     type: 'repo' },
  'bitbucket.org':        { categoryName: 'Code',     type: 'repo' },
  'codepen.io':           { categoryName: 'Code',     type: 'repo' },
  'codesandbox.io':       { categoryName: 'Code',     type: 'repo' },
  'stackblitz.com':       { categoryName: 'Code',     type: 'repo' },
  'stackoverflow.com':    { categoryName: 'Code',     type: 'article' },
  'stackexchange.com':    { categoryName: 'Code',     type: 'article' },
  'npmjs.com':            { categoryName: 'Code',     type: 'doc' },
  'mdn.mozilla.org':      { categoryName: 'Docs',     type: 'doc' },
  'developer.mozilla.org': { categoryName: 'Docs',   type: 'doc' },
  'docs.google.com':      { categoryName: 'Docs',     type: 'doc' },
  'notion.so':            { categoryName: 'Docs',     type: 'doc' },
  'dev.to':               { categoryName: 'Articles', type: 'article' },
  'medium.com':           { categoryName: 'Articles', type: 'article' },
  'substack.com':         { categoryName: 'Articles', type: 'article' },
  'hashnode.com':         { categoryName: 'Articles', type: 'article' },
  'reddit.com':           { categoryName: 'Articles', type: 'article' },
  'news.ycombinator.com': { categoryName: 'Articles', type: 'article' },
  'twitter.com':          { categoryName: 'Social',   type: 'other' },
  'x.com':                { categoryName: 'Social',   type: 'other' },
  'linkedin.com':         { categoryName: 'Social',   type: 'other' },
};

/** Type-based fallback suggestions when domain is not in map */
const TYPE_SUGGESTIONS = {
  video:   'Videos',
  repo:    'Code',
  doc:     'Docs',
  article: 'Articles',
};

/**
 * Suggest a category based on domain and type.
 * Returns a matching existing category or null.
 * @param {string} domain
 * @param {import('./models.js').LinkType} type
 * @param {import('./models.js').Category[]} existingCategories
 * @returns {import('./models.js').Category|null}
 */
export function suggestCategory(domain, type, existingCategories) {
  const suggestion = DOMAIN_SUGGESTIONS[domain];
  if (suggestion) {
    const match = findMatchingCategory(suggestion.categoryName, existingCategories);
    if (match) return match;
  }

  // Type-based fallback
  const fallbackName = TYPE_SUGGESTIONS[type];
  if (fallbackName) {
    return findMatchingCategory(fallbackName, existingCategories);
  }

  return null;
}

/**
 * Returns the suggested category name for a domain (without requiring existing categories).
 * Used to show "Create category X" in the popup when no match exists.
 * @param {string} domain
 * @param {import('./models.js').LinkType} type
 * @returns {string|null}
 */
export function getSuggestedName(domain, type) {
  const suggestion = DOMAIN_SUGGESTIONS[domain];
  if (suggestion) return suggestion.categoryName;
  return TYPE_SUGGESTIONS[type] ?? null;
}

/**
 * Find an existing category that best matches a suggested name.
 * Uses case-insensitive exact match first, then substring match.
 * @param {string} suggestionName
 * @param {import('./models.js').Category[]} existingCategories
 * @returns {import('./models.js').Category|null}
 */
export function findMatchingCategory(suggestionName, existingCategories) {
  const lower = suggestionName.toLowerCase();
  // Exact case-insensitive match
  for (const cat of existingCategories) {
    if (cat.name.toLowerCase() === lower) return cat;
  }
  // Substring match — suggestion name appears in category name
  for (const cat of existingCategories) {
    if (cat.name.toLowerCase().includes(lower)) return cat;
  }
  return null;
}

/**
 * Data models, constructors, and validation for MyLinkShelf.
 * Pure functions — no DOM, no chrome.* API calls.
 */

/** @typedef {'video'|'article'|'repo'|'doc'|'other'} LinkType */
/** @typedef {'unread'|'done'} LinkStatus */

/**
 * @typedef {Object} Category
 * @property {string} id
 * @property {string} name
 * @property {string} color  - hex e.g. "#4f46e5"
 * @property {number} createdAt
 * @property {number} updatedAt
 */

/**
 * @typedef {Object} Link
 * @property {string} id
 * @property {string} url
 * @property {string} normalizedUrl
 * @property {string} title
 * @property {string} description
 * @property {string} categoryId
 * @property {string[]} tags
 * @property {string} domain
 * @property {LinkType} type
 * @property {string} [favIconUrl]
 * @property {string} [thumbnailUrl]
 * @property {LinkStatus} status
 * @property {boolean} pinned
 * @property {number} createdAt
 * @property {number} updatedAt
 * @property {number} [deletedAt]
 */

/**
 * @typedef {Object} Store
 * @property {number} schemaVersion
 * @property {{ [id: string]: Category }} categories
 * @property {{ [id: string]: Link }} links
 */

/** Category color palette — 10 distinct accessible colors */
export const CATEGORY_COLORS = [
  '#4f46e5', // indigo
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ef4444', // red
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#14b8a6', // teal
  '#f97316', // orange
  '#06b6d4', // cyan
];

/**
 * Create a new Link with defaults. Does not save to storage.
 * @param {{ url: string; normalizedUrl: string; title: string; categoryId: string; domain: string; type: LinkType; description?: string; tags?: string[]; favIconUrl?: string; thumbnailUrl?: string }} fields
 * @returns {Link}
 */
export function createLink(fields) {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    url: fields.url,
    normalizedUrl: fields.normalizedUrl,
    title: fields.title,
    description: fields.description ?? '',
    categoryId: fields.categoryId,
    tags: fields.tags ?? [],
    domain: fields.domain,
    type: fields.type,
    favIconUrl: fields.favIconUrl,
    thumbnailUrl: fields.thumbnailUrl,
    status: 'unread',
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Create a new Category with defaults. Does not save to storage.
 * @param {{ name: string; color?: string }} fields
 * @param {Category[]} [existingCategories]
 * @returns {Category}
 */
export function createCategory(fields, existingCategories = []) {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name: fields.name,
    color: fields.color ?? pickCategoryColor(existingCategories),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Validate a Link. Returns error strings (empty array = valid).
 * @param {Partial<Link>} link
 * @returns {string[]}
 */
export function validateLink(link) {
  const errors = [];
  if (!link.url || typeof link.url !== 'string' || !link.url.trim()) {
    errors.push('URL is required.');
  }
  if (!link.title || typeof link.title !== 'string' || !link.title.trim()) {
    errors.push('Title is required.');
  }
  if (!link.categoryId || typeof link.categoryId !== 'string' || !link.categoryId.trim()) {
    errors.push('Category is required.');
  }
  if (link.description && link.description.length > 200) {
    errors.push('Description must be 200 characters or fewer.');
  }
  if (link.tags !== undefined && !Array.isArray(link.tags)) {
    errors.push('Tags must be an array.');
  }
  return errors;
}

/**
 * Validate a Category. Returns error strings (empty array = valid).
 * @param {Partial<Category>} category
 * @returns {string[]}
 */
export function validateCategory(category) {
  const errors = [];
  if (!category.name || typeof category.name !== 'string' || !category.name.trim()) {
    errors.push('Category name is required.');
  }
  if (category.name && category.name.length > 100) {
    errors.push('Category name must be 100 characters or fewer.');
  }
  return errors;
}

/**
 * Parse a raw tags string into a normalized, deduped, sorted array.
 * @param {string} raw - e.g. "React, Node.js,  CSS"
 * @returns {string[]} - e.g. ["css", "node.js", "react"]
 */
export function parseTags(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const seen = new Set();
  const result = [];
  for (const tag of raw.split(',')) {
    const normalized = tag.trim().toLowerCase();
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result.sort();
}

/**
 * Pick a category color from the palette that is least used in existing categories.
 * @param {Category[]} existingCategories
 * @returns {string} hex color
 */
export function pickCategoryColor(existingCategories) {
  const usageCount = new Map(CATEGORY_COLORS.map((c) => [c, 0]));
  for (const cat of existingCategories) {
    if (usageCount.has(cat.color)) {
      usageCount.set(cat.color, usageCount.get(cat.color) + 1);
    }
  }
  let minCount = Infinity;
  let picked = CATEGORY_COLORS[0];
  for (const [color, count] of usageCount) {
    if (count < minCount) {
      minCount = count;
      picked = color;
    }
  }
  return picked;
}

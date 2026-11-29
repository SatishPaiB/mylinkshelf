/**
 * Single gateway to chrome.storage.local for MyLinkShelf.
 * All other modules must call these functions — never chrome.storage directly.
 */

const STORE_KEY = 'mls_v1';
const META_KEY = 'mls_meta';
const SCHEMA_VERSION = 1;

/**
 * Returns the default empty store.
 * @returns {import('./models.js').Store}
 */
function defaultStore() {
  return { schemaVersion: SCHEMA_VERSION, categories: {}, links: {} };
}

/**
 * Initialize storage with an empty store if none exists.
 * Also handles schema migrations in future versions.
 * Run from chrome.runtime.onInstalled.
 * @returns {Promise<void>}
 */
export async function initStorage() {
  const data = await chrome.storage.local.get(STORE_KEY);
  if (!data[STORE_KEY]) {
    await chrome.storage.local.set({ [STORE_KEY]: defaultStore() });
    return;
  }
  const store = data[STORE_KEY];
  // Migration hook — bump SCHEMA_VERSION and add migrations here as needed
  if (store.schemaVersion < SCHEMA_VERSION) {
    store.schemaVersion = SCHEMA_VERSION;
    await chrome.storage.local.set({ [STORE_KEY]: store });
  }
}

/**
 * Load the entire store.
 * @returns {Promise<import('./models.js').Store>}
 */
export async function getAll() {
  const data = await chrome.storage.local.get(STORE_KEY);
  return data[STORE_KEY] ?? defaultStore();
}

/**
 * Save a new Link. Throws if a link with the same id already exists.
 * @param {import('./models.js').Link} link
 * @returns {Promise<void>}
 */
export async function saveLink(link) {
  const store = await getAll();
  if (store.links[link.id]) {
    throw new Error(`Link ${link.id} already exists.`);
  }
  store.links[link.id] = link;
  await chrome.storage.local.set({ [STORE_KEY]: store });
}

/**
 * Update an existing Link. Merges patch into the existing object and sets updatedAt.
 * @param {string} id
 * @param {Partial<import('./models.js').Link>} patch
 * @returns {Promise<import('./models.js').Link>}
 */
export async function updateLink(id, patch) {
  const store = await getAll();
  if (!store.links[id]) throw new Error(`Link ${id} not found.`);
  store.links[id] = { ...store.links[id], ...patch, updatedAt: Date.now() };
  await chrome.storage.local.set({ [STORE_KEY]: store });
  return store.links[id];
}

/**
 * Soft-delete a Link (sets deletedAt, never removes from storage).
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteLink(id) {
  await updateLink(id, { deletedAt: Date.now() });
}

/**
 * Restore a soft-deleted link (clears deletedAt). Used by the undo-delete toast.
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function restoreLink(id) {
  const store = await getAll();
  if (!store.links[id]) throw new Error(`Link ${id} not found.`);
  const { deletedAt: _ignored, ...rest } = store.links[id];
  store.links[id] = { ...rest, updatedAt: Date.now() };
  await chrome.storage.local.set({ [STORE_KEY]: store });
}

/**
 * Create or update a Category.
 * @param {import('./models.js').Category} category
 * @returns {Promise<import('./models.js').Category>}
 */
export async function upsertCategory(category) {
  const store = await getAll();
  store.categories[category.id] = { ...category, updatedAt: Date.now() };
  await chrome.storage.local.set({ [STORE_KEY]: store });
  return store.categories[category.id];
}

/**
 * Delete a Category and optionally move its links to another category.
 * @param {string} categoryId
 * @param {string|null} moveToId
 * @returns {Promise<void>}
 */
export async function deleteCategory(categoryId, moveToId) {
  const store = await getAll();
  if (!store.categories[categoryId]) throw new Error(`Category ${categoryId} not found.`);
  delete store.categories[categoryId];
  const now = Date.now();
  for (const link of Object.values(store.links)) {
    if (link.categoryId === categoryId && !link.deletedAt) {
      link.categoryId = moveToId ?? '';
      link.updatedAt = now;
    }
  }
  await chrome.storage.local.set({ [STORE_KEY]: store });
}

/**
 * Find the first active (non-deleted) Link matching normalizedUrl.
 * O(n) scan; acceptable for duplicate detection on save.
 * @param {string} normalizedUrl
 * @returns {Promise<import('./models.js').Link|null>}
 */
export async function findLinkByUrl(normalizedUrl) {
  const store = await getAll();
  for (const link of Object.values(store.links)) {
    if (!link.deletedAt && link.normalizedUrl === normalizedUrl) {
      return link;
    }
  }
  return null;
}

/**
 * Replace the entire store (used for import-merge).
 * @param {import('./models.js').Store} store
 * @returns {Promise<void>}
 */
export async function replaceStore(store) {
  await chrome.storage.local.set({ [STORE_KEY]: store });
}

/**
 * Record the timestamp of the last JSON export.
 * @returns {Promise<void>}
 */
export async function recordExport() {
  const data = await chrome.storage.local.get(META_KEY);
  const meta = data[META_KEY] ?? {};
  meta.lastExportAt = Date.now();
  await chrome.storage.local.set({ [META_KEY]: meta });
}

/**
 * Get the timestamp of the last export, or null if never exported.
 * @returns {Promise<number|null>}
 */
export async function getLastExportTime() {
  const data = await chrome.storage.local.get(META_KEY);
  return data[META_KEY]?.lastExportAt ?? null;
}

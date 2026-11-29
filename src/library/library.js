/**
 * Library page — browse, search, edit, delete links and categories.
 * Implements M3 (library), M4 (search), and M5 (export/import, reminder).
 */

import {
  getAll, saveLink, updateLink, deleteLink, restoreLink,
  upsertCategory, deleteCategory, replaceStore,
  recordExport, getLastExportTime,
} from '../lib/storage.js';
import { createCategory, parseTags, validateLink, validateCategory, CATEGORY_COLORS } from '../lib/models.js';
import { buildSearchIndex, parseQuery, searchLinks } from '../lib/search.js';
import {
  exportToJson, parseImport, mergeImport, downloadJson, makeExportFilename,
  exportToCsv, parseCsvImport, mergeCsvImport, downloadCsv, makeCsvExportFilename,
} from '../lib/io.js';
import { el, toast, renderWithHighlights, debounce, trapFocus } from '../shared/ui.js';
import { isSupportedUrl } from '../lib/url.js';

// ── State ─────────────────────────────────────────────────────────────────────
const state = {
  store: null,
  index: [],
  selectedCategoryId: null, // null = All
  filter: 'all',            // 'all' | 'unread' | 'pinned'
  sortBy: 'newest',
  query: '',
  editingLinkId: null,
  editingCategoryId: null,
};

// ── DOM refs ──────────────────────────────────────────────────────────────────
const searchInput = document.getElementById('search-input');
const categoryList = document.getElementById('category-list');
const cardsContainer = document.getElementById('cards-container');
const emptyState = document.getElementById('empty-state');
const noResultsState = document.getElementById('no-results-state');
const resultCount = document.getElementById('result-count');
const mainHeading = document.getElementById('main-heading');
const sortSelect = document.getElementById('sort-select');
const countAll = document.getElementById('count-all');
const countUnread = document.getElementById('count-unread');
const countPinned = document.getElementById('count-pinned');

// Edit link modal
const editModalOverlay = document.getElementById('edit-modal-overlay');
const editLinkForm = document.getElementById('edit-link-form');
const editLinkId = document.getElementById('edit-link-id');
const editTitle = document.getElementById('edit-title');
const editDescription = document.getElementById('edit-description');
const editDescCount = document.getElementById('edit-desc-count');
const editCategory = document.getElementById('edit-category');
const editTags = document.getElementById('edit-tags');
const editFormError = document.getElementById('edit-form-error');
const editModalClose = document.getElementById('edit-modal-close');
const editCancelBtn = document.getElementById('edit-cancel-btn');

// Edit category modal
const catModalOverlay = document.getElementById('cat-modal-overlay');
const editCategoryForm = document.getElementById('edit-category-form');
const editCatId = document.getElementById('edit-cat-id');
const editCatName = document.getElementById('edit-cat-name');
const catColorPicker = document.getElementById('cat-color-picker');
const catFormError = document.getElementById('cat-form-error');
const catModalClose = document.getElementById('cat-modal-close');
const catCancelBtn = document.getElementById('cat-cancel-btn');
const deleteCatBtn = document.getElementById('delete-cat-btn');

// Delete category confirmation modal
const deleteCatModalOverlay = document.getElementById('delete-cat-modal-overlay');
const deletingCatName = document.getElementById('deleting-cat-name');
const moveToCategory = document.getElementById('move-to-category');
const deleteCatCancelBtn = document.getElementById('delete-cat-cancel-btn');
const confirmDeleteCatBtn = document.getElementById('confirm-delete-cat-btn');

// Add category modal
const addCatModalOverlay = document.getElementById('add-cat-modal-overlay');
const addCategoryForm = document.getElementById('add-category-form');
const newCatName = document.getElementById('new-cat-name');
const newCatColorPicker = document.getElementById('new-cat-color-picker');
const addCatFormError = document.getElementById('add-cat-form-error');
const addCatModalClose = document.getElementById('add-cat-modal-close');
const addCatCancelBtn = document.getElementById('add-cat-cancel-btn');
const addCategoryBtn = document.getElementById('add-category-btn');

// Export / Import
const exportBtn = document.getElementById('export-btn');
const importFileInput = document.getElementById('import-file-input');
const exportCsvBtn = document.getElementById('export-csv-btn');
const importCsvInput = document.getElementById('import-csv-input');
const exportBanner = document.getElementById('export-banner');
const bannerExportBtn = document.getElementById('banner-export-btn');
const bannerDismissBtn = document.getElementById('banner-dismiss-btn');

// ── Load & render ─────────────────────────────────────────────────────────────
async function loadAndRender() {
  state.store = await getAll();
  state.index = buildSearchIndex(state.store.links, state.store.categories);
  render();
}

function render() {
  const allLinks = Object.values(state.store.links).filter((l) => !l.deletedAt);
  const pinned = allLinks.filter((l) => l.pinned);
  const unread = allLinks.filter((l) => l.status === 'unread');

  // Update sidebar counts
  countAll.textContent = allLinks.length;
  countUnread.textContent = unread.length;
  countPinned.textContent = pinned.length;

  // Render category sidebar
  renderCategorySidebar(allLinks);

  // Filter state → query prefix
  let baseQuery = state.query;
  if (state.filter === 'unread') baseQuery = `is:unread ${baseQuery}`.trim();
  if (state.filter === 'pinned') {
    // pinned filter is not in parseQuery so we handle it separately
  }
  baseQuery = `sort:${state.sortBy} ${baseQuery}`.trim();

  let parsed = parseQuery(baseQuery);

  // Category filter
  let results = searchLinks(state.index, parsed);

  // Additional pinned filter (not a parseQuery token)
  if (state.filter === 'pinned') results = results.filter((r) => r.link.pinned);

  // Category sidebar selection
  if (state.selectedCategoryId) {
    results = results.filter((r) => r.link.categoryId === state.selectedCategoryId);
  }

  // Update heading
  if (state.selectedCategoryId) {
    mainHeading.textContent = state.store.categories[state.selectedCategoryId]?.name ?? 'Category';
  } else if (state.filter === 'unread') {
    mainHeading.textContent = 'Unread';
  } else if (state.filter === 'pinned') {
    mainHeading.textContent = 'Pinned';
  } else {
    mainHeading.textContent = 'All Links';
  }

  // Result count
  resultCount.textContent = results.length > 0 ? `${results.length} link${results.length !== 1 ? 's' : ''}` : '';

  // Render cards
  renderCards(results, allLinks.length === 0);
}

function renderCategorySidebar(allLinks) {
  categoryList.innerHTML = '';
  const categories = Object.values(state.store.categories).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  for (const cat of categories) {
    const count = allLinks.filter((l) => l.categoryId === cat.id).length;
    const isActive = state.selectedCategoryId === cat.id;

    const item = el('li', { className: `sidebar__cat-item${isActive ? ' active' : ''}` });
    if (isActive) item.setAttribute('aria-current', 'true');

    const dot = el('span', { className: 'sidebar__cat-dot', style: { background: cat.color } });
    const name = el('span', { className: 'sidebar__cat-name', textContent: cat.name });
    const countEl = el('span', { className: 'sidebar__cat-count', textContent: String(count) });
    const editEl = el('button', {
      className: 'sidebar__cat-edit btn btn-ghost',
      type: 'button',
      'aria-label': `Edit ${cat.name}`,
      textContent: '✎',
    });

    editEl.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditCategoryModal(cat.id);
    });

    item.append(dot, name, countEl, editEl);
    item.addEventListener('click', () => {
      state.selectedCategoryId = cat.id;
      state.filter = 'all';
      updateFilterButtons();
      render();
    });

    categoryList.appendChild(item);
  }
}

function updateFilterButtons() {
  document.querySelectorAll('.sidebar__filter-btn').forEach((btn) => {
    const isActive =
      (state.selectedCategoryId === null && btn.dataset.filter === state.filter) ||
      (state.selectedCategoryId !== null && false);
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-current', isActive ? 'true' : 'false');
  });
}

function renderCards(results, isEmpty) {
  cardsContainer.innerHTML = '';

  emptyState.hidden = !isEmpty || state.query !== '';
  noResultsState.hidden = !(!isEmpty && results.length === 0);

  for (const result of results) {
    cardsContainer.appendChild(buildCard(result));
  }
}

function makePlaceholder(text, bgColor) {
  return el('div', {
    className: 'link-card__thumbnail-placeholder',
    textContent: text,
    style: { background: bgColor },
  });
}

function buildCard(result) {
  const { link, categoryName, highlights } = result;
  const cat = state.store.categories[link.categoryId];
  const article = el('article', {
    className: `link-card${link.pinned ? ' link-card--pinned' : ''}`,
    'data-link-id': link.id,
    role: 'listitem',
  });

  // Thumbnail
  const placeholderText = (link.domain || '?').replace(/^www\./, '').slice(0, 2).toUpperCase();
  const placeholderBg = cat?.color || '#6b7280';
  let thumbnailEl;
  if (link.thumbnailUrl) {
    const img = el('img', {
      className: 'link-card__thumbnail-img',
      src: link.thumbnailUrl,
      alt: '',
      loading: 'lazy',
    });
    img.addEventListener('error', () => {
      img.replaceWith(makePlaceholder(placeholderText, placeholderBg));
    });
    thumbnailEl = el('div', { className: 'link-card__thumbnail' });
    thumbnailEl.appendChild(img);
  } else {
    thumbnailEl = el('div', { className: 'link-card__thumbnail' });
    thumbnailEl.appendChild(makePlaceholder(placeholderText, placeholderBg));
  }

  // Favicon — use stored URL if present, else Chrome's local favicon cache, else emoji
  const faviconSrc = link.favIconUrl ||
    `chrome://favicon2/?pageUrl=${encodeURIComponent(link.url)}&size=32`;
  const faviconEl = el('img', {
    className: 'link-card__favicon',
    src: faviconSrc,
    alt: '',
    width: '20',
    height: '20',
  });
  faviconEl.addEventListener('error', () => {
    faviconEl.replaceWith(el('span', { className: 'link-card__favicon-placeholder', textContent: '🔗' }));
  });

  // Content
  const content = el('div', { className: 'link-card__content' });

  // Title (link)
  const titleLink = document.createElement('a');
  titleLink.className = 'link-card__title';
  titleLink.href = isSupportedUrl(link.url) ? link.url : '#';
  titleLink.target = '_blank';
  titleLink.rel = 'noopener noreferrer';
  if (highlights.title?.length) {
    renderWithHighlights(titleLink, link.title, highlights.title);
  } else {
    titleLink.textContent = link.title;
  }
  titleLink.addEventListener('click', (e) => {
    if (!isSupportedUrl(link.url)) { e.preventDefault(); return; }
    // Chrome opens in new tab via target=_blank
  });

  content.appendChild(el('div', { className: 'link-card__title-row' }, titleLink));

  // Description
  if (link.description) {
    const descEl = el('p', { className: 'link-card__description' });
    if (highlights.description?.length) {
      renderWithHighlights(descEl, link.description, highlights.description);
    } else {
      descEl.textContent = link.description;
    }
    content.appendChild(descEl);
  }

  // Meta row
  const meta = el('div', { className: 'link-card__meta' });

  // Category chip
  if (cat) {
    const chip = el('span', {
      className: 'category-chip',
      style: { background: cat.color },
      textContent: cat.name,
    });
    meta.appendChild(chip);
  }

  // Domain
  if (link.domain) {
    const domainEl = el('span', { className: 'link-card__domain' });
    if (highlights.domain?.length) {
      renderWithHighlights(domainEl, link.domain, highlights.domain);
    } else {
      domainEl.textContent = link.domain;
    }
    meta.appendChild(domainEl);
  }

  // Status badge
  const statusBadge = el('span', {
    className: `status-badge status-badge--${link.status}`,
    textContent: link.status === 'unread' ? 'Unread' : 'Done',
  });
  meta.appendChild(statusBadge);

  // Date
  const dateEl = el('span', {
    className: 'link-card__date',
    textContent: formatDate(link.createdAt),
  });
  meta.appendChild(dateEl);

  // Tags
  if (link.tags?.length) {
    const tagsEl = el('div', { className: 'link-card__tags' });
    for (const tag of link.tags) {
      tagsEl.appendChild(el('span', { className: 'tag-chip', textContent: `#${tag}` }));
    }
    meta.appendChild(tagsEl);
  }

  content.appendChild(meta);

  // Action buttons
  const actions = el('div', { className: 'link-card__actions' });

  const editBtn = el('button', {
    type: 'button',
    className: 'btn link-card__action-btn',
    'aria-label': 'Edit link',
    textContent: 'Edit',
  });
  editBtn.addEventListener('click', () => openEditLinkModal(link.id));

  const statusBtn = el('button', {
    type: 'button',
    className: `btn link-card__action-btn${link.status === 'done' ? ' link-card__action-btn--active' : ''}`,
    'aria-label': link.status === 'unread' ? 'Mark as done' : 'Mark as unread',
    textContent: link.status === 'unread' ? 'Mark done' : 'Mark unread',
  });
  statusBtn.addEventListener('click', () => toggleStatus(link.id, link.status));

  const pinBtn = el('button', {
    type: 'button',
    className: `btn link-card__action-btn${link.pinned ? ' link-card__action-btn--active' : ''}`,
    'aria-label': link.pinned ? 'Unpin' : 'Pin',
    textContent: link.pinned ? 'Unpin' : 'Pin',
  });
  pinBtn.addEventListener('click', () => togglePin(link.id, link.pinned));

  const deleteBtn = el('button', {
    type: 'button',
    className: 'btn link-card__action-btn link-card__action-btn--danger',
    'aria-label': 'Delete link',
    textContent: 'Delete',
  });
  deleteBtn.addEventListener('click', () => handleDeleteLink(link.id));

  actions.append(editBtn, statusBtn, pinBtn, deleteBtn);
  article.append(faviconEl, content, thumbnailEl, actions);
  return article;
}

function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// ── Link actions ──────────────────────────────────────────────────────────────
async function toggleStatus(id, currentStatus) {
  const newStatus = currentStatus === 'unread' ? 'done' : 'unread';
  await updateLink(id, { status: newStatus });
  await loadAndRender();
}

async function togglePin(id, currentPinned) {
  await updateLink(id, { pinned: !currentPinned });
  await loadAndRender();
}

async function handleDeleteLink(id) {
  await deleteLink(id);
  await loadAndRender();
  toast('Link deleted', 'info', 5000, {
    label: 'Undo',
    onClick: async () => {
      await restoreLink(id);
      await loadAndRender();
    },
  });
}

// ── Edit link modal ───────────────────────────────────────────────────────────
function openEditLinkModal(linkId) {
  const link = state.store.links[linkId];
  if (!link) return;

  editLinkId.value = linkId;
  editTitle.value = link.title;
  editDescription.value = link.description || '';
  editDescCount.textContent = `${editDescription.value.length} / 200`;
  editTags.value = (link.tags || []).join(', ');

  // Populate category select
  editCategory.innerHTML = '';
  for (const cat of Object.values(state.store.categories)) {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = cat.name;
    if (cat.id === link.categoryId) opt.selected = true;
    editCategory.appendChild(opt);
  }

  editFormError.hidden = true;
  editModalOverlay.hidden = false;
  editTitle.focus();
  state.editingLinkId = linkId;
  trapFocus(editModalOverlay);
}

function closeEditLinkModal() {
  editModalOverlay.hidden = true;
  state.editingLinkId = null;
}

editModalClose.addEventListener('click', closeEditLinkModal);
editCancelBtn.addEventListener('click', closeEditLinkModal);
editModalOverlay.addEventListener('click', (e) => { if (e.target === editModalOverlay) closeEditLinkModal(); });

editDescription.addEventListener('input', () => {
  editDescCount.textContent = `${editDescription.value.length} / 200`;
});

editLinkForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  editFormError.hidden = true;

  const id = editLinkId.value;
  const title = editTitle.value.trim();
  const description = editDescription.value.trim();
  const categoryId = editCategory.value;
  const tags = parseTags(editTags.value);

  const errors = validateLink({ url: 'https://x.com', title, categoryId, description, tags });
  if (errors.length) {
    editFormError.textContent = errors[0];
    editFormError.hidden = false;
    return;
  }

  await updateLink(id, { title, description, categoryId, tags });
  closeEditLinkModal();
  await loadAndRender();
  toast('Link updated', 'success');
});

// ── Edit category modal ───────────────────────────────────────────────────────
let selectedCatColor = CATEGORY_COLORS[0];

function openEditCategoryModal(categoryId) {
  const cat = state.store.categories[categoryId];
  if (!cat) return;

  editCatId.value = categoryId;
  editCatName.value = cat.name;
  selectedCatColor = cat.color;
  renderColorPicker(catColorPicker, cat.color, (color) => { selectedCatColor = color; });

  catFormError.hidden = true;
  catModalOverlay.hidden = false;
  editCatName.focus();
  state.editingCategoryId = categoryId;
  trapFocus(catModalOverlay);
}

function closeEditCategoryModal() {
  catModalOverlay.hidden = true;
  state.editingCategoryId = null;
}

catModalClose.addEventListener('click', closeEditCategoryModal);
catCancelBtn.addEventListener('click', closeEditCategoryModal);
catModalOverlay.addEventListener('click', (e) => { if (e.target === catModalOverlay) closeEditCategoryModal(); });

editCategoryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  catFormError.hidden = true;

  const id = editCatId.value;
  const name = editCatName.value.trim();
  const errors = validateCategory({ name });
  if (errors.length) {
    catFormError.textContent = errors[0];
    catFormError.hidden = false;
    return;
  }

  const existing = state.store.categories[id];
  await upsertCategory({ ...existing, name, color: selectedCatColor });
  closeEditCategoryModal();
  await loadAndRender();
  toast('Category updated', 'success');
});

// Delete category → show move modal
deleteCatBtn.addEventListener('click', () => {
  const id = editCatId.value;
  const cat = state.store.categories[id];
  if (!cat) return;

  deletingCatName.textContent = cat.name;

  // Populate move-to select
  moveToCategory.innerHTML = '<option value="">Leave without category</option>';
  for (const c of Object.values(state.store.categories)) {
    if (c.id === id) continue;
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    moveToCategory.appendChild(opt);
  }

  closeEditCategoryModal();
  deleteCatModalOverlay.hidden = false;
});

deleteCatCancelBtn.addEventListener('click', () => { deleteCatModalOverlay.hidden = true; });

confirmDeleteCatBtn.addEventListener('click', async () => {
  const id = editCatId.value;
  const moveToId = moveToCategory.value || null;
  deleteCatModalOverlay.hidden = true;
  if (state.selectedCategoryId === id) state.selectedCategoryId = null;
  await deleteCategory(id, moveToId);
  await loadAndRender();
  toast('Category deleted', 'info');
});

// ── Add category modal ────────────────────────────────────────────────────────
let newSelectedColor = CATEGORY_COLORS[0];

addCategoryBtn.addEventListener('click', () => {
  newCatName.value = '';
  newSelectedColor = CATEGORY_COLORS[0];
  renderColorPicker(newCatColorPicker, newSelectedColor, (color) => { newSelectedColor = color; });
  addCatFormError.hidden = true;
  addCatModalOverlay.hidden = false;
  newCatName.focus();
  trapFocus(addCatModalOverlay);
});

addCatModalClose.addEventListener('click', () => { addCatModalOverlay.hidden = true; });
addCatCancelBtn.addEventListener('click', () => { addCatModalOverlay.hidden = true; });
addCatModalOverlay.addEventListener('click', (e) => { if (e.target === addCatModalOverlay) addCatModalOverlay.hidden = true; });

addCategoryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  addCatFormError.hidden = true;
  const name = newCatName.value.trim();
  const errors = validateCategory({ name });
  if (errors.length) {
    addCatFormError.textContent = errors[0];
    addCatFormError.hidden = false;
    return;
  }
  const cat = createCategory({ name, color: newSelectedColor }, Object.values(state.store.categories));
  await upsertCategory(cat);
  addCatModalOverlay.hidden = true;
  await loadAndRender();
  toast(`Category "${name}" created`, 'success');
});

// ── Color picker ──────────────────────────────────────────────────────────────
function renderColorPicker(container, currentColor, onChange) {
  container.innerHTML = '';
  for (const color of CATEGORY_COLORS) {
    const swatch = el('button', {
      type: 'button',
      className: `color-swatch${color === currentColor ? ' selected' : ''}`,
      style: { background: color },
      'aria-label': color,
      'aria-pressed': color === currentColor ? 'true' : 'false',
    });
    swatch.addEventListener('click', () => {
      container.querySelectorAll('.color-swatch').forEach((s) => {
        s.classList.remove('selected');
        s.setAttribute('aria-pressed', 'false');
      });
      swatch.classList.add('selected');
      swatch.setAttribute('aria-pressed', 'true');
      onChange(color);
    });
    container.appendChild(swatch);
  }
}

// ── Search (M4) ───────────────────────────────────────────────────────────────
const debouncedSearch = debounce(() => {
  state.query = searchInput.value;
  render();
}, 100);

searchInput.addEventListener('input', debouncedSearch);

// "/" focuses search
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.matches('input, textarea, select')) {
    e.preventDefault();
    searchInput.focus();
  }
  if (e.key === 'Escape') {
    if (!editModalOverlay.hidden) closeEditLinkModal();
    else if (!catModalOverlay.hidden) closeEditCategoryModal();
    else if (!deleteCatModalOverlay.hidden) deleteCatModalOverlay.hidden = true;
    else if (!addCatModalOverlay.hidden) addCatModalOverlay.hidden = true;
    else if (searchInput === document.activeElement) {
      searchInput.value = '';
      state.query = '';
      render();
    }
  }
});

// Sort
sortSelect.addEventListener('change', () => {
  state.sortBy = sortSelect.value;
  render();
});

// Filter buttons
document.querySelectorAll('.sidebar__filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.filter = btn.dataset.filter;
    state.selectedCategoryId = null;
    document.querySelectorAll('.sidebar__filter-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-current', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-current', 'true');
    render();
  });
});

// ── Export / Import (M5) ──────────────────────────────────────────────────────
exportBtn.addEventListener('click', async () => {
  const json = exportToJson(state.store);
  downloadJson(json, makeExportFilename());
  await recordExport();
  exportBanner.hidden = true;
  toast('Data exported', 'success');
});

importFileInput.addEventListener('change', async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    const text = e.target.result;
    const result = parseImport(text);
    if (!result.ok) {
      toast('Import failed: invalid JSON file.', 'error', 6000);
      return;
    }
    const merged = mergeImport(state.store, result);
    await replaceStore(merged);
    await loadAndRender();
    const msg = `Imported ${result.links.length} links and ${result.categories.length} categories.`;
    const errMsg = result.errors.length ? ` (${result.errors.length} records skipped)` : '';
    toast(msg + errMsg, result.errors.length ? 'warning' : 'success', 6000);
  };
  reader.readAsText(file);
  importFileInput.value = ''; // reset for re-import
});

exportCsvBtn.addEventListener('click', async () => {
  const csv = exportToCsv(state.store);
  downloadCsv(csv, makeCsvExportFilename());
  await recordExport();
  exportBanner.hidden = true;
  toast('Data exported as CSV', 'success');
});

importCsvInput.addEventListener('change', async () => {
  const file = importCsvInput.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    const text = e.target.result;
    const csvResult = parseCsvImport(text);
    if (!csvResult.ok) {
      toast(`Import failed: ${csvResult.errors[0]}`, 'error', 6000);
      return;
    }
    const { store: merged, added, skipped, categoriesCreated } = mergeCsvImport(state.store, csvResult);
    await replaceStore(merged);
    await loadAndRender();
    let msg = `Imported ${added} link${added !== 1 ? 's' : ''}`;
    if (categoriesCreated.length) msg += `, created ${categoriesCreated.length} categor${categoriesCreated.length !== 1 ? 'ies' : 'y'}`;
    if (skipped) msg += `, skipped ${skipped} duplicate${skipped !== 1 ? 's' : ''}`;
    const errMsg = csvResult.errors.length ? ` (${csvResult.errors.length} rows had errors)` : '';
    toast(msg + '.' + errMsg, csvResult.errors.length ? 'warning' : 'success', 6000);
  };
  reader.readAsText(file);
  importCsvInput.value = ''; // reset for re-import
});

// Export banner (30-day reminder)
bannerExportBtn.addEventListener('click', async () => {
  const json = exportToJson(state.store);
  downloadJson(json, makeExportFilename());
  await recordExport();
  exportBanner.hidden = true;
  toast('Data exported', 'success');
});

bannerDismissBtn.addEventListener('click', async () => {
  exportBanner.hidden = true;
  await recordExport(); // snooze by updating the timestamp
});

async function checkExportReminder() {
  const last = await getLastExportTime();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  if (!last || Date.now() - last > thirtyDays) {
    exportBanner.hidden = false;
  }
}

// ── Cross-tab live reload ─────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'STORE_CHANGED') loadAndRender();
});

// ── Handle #edit=<id> hash from popup duplicate flow ──────────────────────────
function handleHashNavigation() {
  const hash = window.location.hash;
  if (hash.startsWith('#edit=')) {
    const id = hash.slice(6);
    if (state.store?.links[id]) openEditLinkModal(id);
    history.replaceState(null, '', window.location.pathname);
  }
}

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  await loadAndRender();
  await checkExportReminder();
  handleHashNavigation();
}

init().catch(console.error);

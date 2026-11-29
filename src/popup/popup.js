/**
 * Quick-save popup (M2).
 * Captures current tab, checks for duplicates, saves with category/description/tags.
 */

import { getAll, saveLink, findLinkByUrl, upsertCategory } from '../lib/storage.js';
import { createLink, createCategory, parseTags, validateLink } from '../lib/models.js';
import { normalizeUrl, getDomain, detectType, isUnsupportedPage, youtubeThumbnailUrl } from '../lib/url.js';
import { suggestCategory, getSuggestedName } from '../lib/categorize.js';

// ── DOM references ────────────────────────────────────────────────────────────
const saveForm = document.getElementById('save-form');
const titleInput = document.getElementById('title-input');
const categoryInput = document.getElementById('category-input');
const categoryListbox = document.getElementById('category-listbox');
const descriptionInput = document.getElementById('description-input');
const descCount = document.getElementById('desc-count');
const tagsInput = document.getElementById('tags-input');
const formError = document.getElementById('form-error');
const saveBtn = document.getElementById('save-btn');
const openLibraryBtn = document.getElementById('open-library-btn');
const unsupportedMsg = document.getElementById('unsupported-msg');
const duplicateMsg = document.getElementById('duplicate-msg');
const duplicateCategory = document.getElementById('duplicate-category');
const editExistingBtn = document.getElementById('edit-existing-btn');
const successMsg = document.getElementById('success-msg');

// ── State ─────────────────────────────────────────────────────────────────────
let store = null;
let currentTab = null;
let selectedCategoryId = null; // null = new category to be created
let selectedCategoryName = null;
let activeOptionIndex = -1;
let dropdownOptions = []; // { id, name, color, isCreate } objects
let existingLinkId = null;

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  store = await getAll();

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tab;

  if (!tab || isUnsupportedPage(tab.url || '')) {
    showUnsupported();
    return;
  }

  const normalized = normalizeUrl(tab.url);
  const duplicate = await findLinkByUrl(normalized);
  if (duplicate) {
    showDuplicate(duplicate);
    return;
  }

  // Pre-fill form
  titleInput.value = tab.title || '';

  // Suggest category
  const domain = getDomain(tab.url);
  const type = detectType(tab.url);
  const categories = Object.values(store.categories);
  const suggested = suggestCategory(domain, type, categories);

  if (suggested) {
    setCategory(suggested.id, suggested.name);
    categoryInput.value = suggested.name;
  } else {
    const suggestedName = getSuggestedName(domain, type);
    if (suggestedName) {
      categoryInput.value = suggestedName;
      selectedCategoryId = null;
      selectedCategoryName = suggestedName;
    }
  }

  titleInput.focus();
  titleInput.select();
}

function showUnsupported() {
  saveForm.hidden = true;
  unsupportedMsg.hidden = false;
}

function showDuplicate(link) {
  saveForm.hidden = true;
  duplicateMsg.hidden = false;
  existingLinkId = link.id;
  const catName = store.categories[link.categoryId]?.name ?? 'Unknown';
  duplicateCategory.textContent = catName;
}

function setCategory(id, name) {
  selectedCategoryId = id;
  selectedCategoryName = name;
}

// ── Description character counter ─────────────────────────────────────────────
descriptionInput.addEventListener('input', () => {
  const len = descriptionInput.value.length;
  descCount.textContent = `${len} / 200`;
  descCount.parentElement.classList.toggle('over-limit', len > 200);
});

// ── Category combobox ─────────────────────────────────────────────────────────
function buildDropdownOptions(query) {
  const q = query.trim().toLowerCase();
  const categories = Object.values(store.categories);
  const opts = [];

  for (const cat of categories) {
    if (!q || cat.name.toLowerCase().includes(q)) {
      opts.push({ id: cat.id, name: cat.name, color: cat.color, isCreate: false });
    }
  }

  // "Create" option: show if typed name doesn't match any category exactly
  if (q && !categories.some((c) => c.name.toLowerCase() === q)) {
    opts.push({ id: null, name: query.trim(), color: null, isCreate: true });
  }

  return opts;
}

function renderDropdown() {
  const query = categoryInput.value;
  dropdownOptions = buildDropdownOptions(query);
  categoryListbox.innerHTML = '';
  activeOptionIndex = -1;

  if (dropdownOptions.length === 0) {
    closeDropdown();
    return;
  }

  for (let i = 0; i < dropdownOptions.length; i++) {
    const opt = dropdownOptions[i];
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', 'false');
    li.id = `category-option-${i}`;
    li.className = 'combobox__option' + (opt.isCreate ? ' combobox__option--create' : '');
    li.dataset.index = i;

    if (!opt.isCreate && opt.color) {
      const dot = document.createElement('span');
      dot.className = 'combobox__color-dot';
      dot.style.background = opt.color;
      li.appendChild(dot);
    }

    li.appendChild(document.createTextNode(opt.isCreate ? `Create category "${opt.name}"` : opt.name));

    li.addEventListener('mousedown', (e) => {
      e.preventDefault(); // prevent blur before click registers
      selectOption(i);
    });

    categoryListbox.appendChild(li);
  }

  categoryListbox.hidden = false;
  categoryInput.setAttribute('aria-expanded', 'true');
}

function closeDropdown() {
  categoryListbox.hidden = true;
  categoryInput.setAttribute('aria-expanded', 'false');
  categoryInput.removeAttribute('aria-activedescendant');
  activeOptionIndex = -1;
}

function selectOption(index) {
  const opt = dropdownOptions[index];
  if (!opt) return;
  categoryInput.value = opt.name;
  if (opt.isCreate) {
    selectedCategoryId = null;
    selectedCategoryName = opt.name;
  } else {
    setCategory(opt.id, opt.name);
  }
  closeDropdown();
}

function highlightOption(index) {
  const items = categoryListbox.querySelectorAll('[role="option"]');
  items.forEach((el, i) => {
    el.setAttribute('aria-selected', i === index ? 'true' : 'false');
  });
  if (index >= 0) {
    categoryInput.setAttribute('aria-activedescendant', `category-option-${index}`);
  }
  activeOptionIndex = index;
}

categoryInput.addEventListener('input', () => {
  selectedCategoryId = null;
  selectedCategoryName = categoryInput.value.trim();
  renderDropdown();
});

categoryInput.addEventListener('focus', () => {
  renderDropdown();
});

categoryInput.addEventListener('blur', () => {
  // Small delay to allow mousedown on option to fire first
  setTimeout(closeDropdown, 150);
});

categoryInput.addEventListener('keydown', (e) => {
  if (categoryListbox.hidden) {
    if (e.key === 'ArrowDown') { e.preventDefault(); renderDropdown(); highlightOption(0); }
    return;
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    highlightOption(Math.min(activeOptionIndex + 1, dropdownOptions.length - 1));
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    highlightOption(Math.max(activeOptionIndex - 1, 0));
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (activeOptionIndex >= 0) selectOption(activeOptionIndex);
    else if (dropdownOptions.length > 0) selectOption(0);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeDropdown();
  }
});

// ── Save form ─────────────────────────────────────────────────────────────────
saveForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await handleSave();
});

// Also save on Enter anywhere in the form (unless in combobox dropdown)
saveForm.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !categoryListbox.hidden) return;
  if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
    e.preventDefault();
    handleSave();
  }
});

/**
 * Runs a content script on the tab to extract an og:image / twitter:image URL.
 * Returns the first https:// URL found, or null on any failure.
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

async function handleSave() {
  formError.hidden = true;
  saveBtn.disabled = true;

  try {
    const title = titleInput.value.trim();
    const description = descriptionInput.value.trim();
    const tags = parseTags(tagsInput.value);
    const rawUrl = currentTab.url;
    const normalizedUrlStr = normalizeUrl(rawUrl);
    const domain = getDomain(rawUrl);
    const type = detectType(rawUrl);

    // Resolve category
    let catId = selectedCategoryId;
    if (!catId && selectedCategoryName) {
      // Create new category
      const newCat = createCategory({ name: selectedCategoryName }, Object.values(store.categories));
      await upsertCategory(newCat);
      store.categories[newCat.id] = newCat;
      catId = newCat.id;
    }

    if (!catId) {
      showError('Please select or create a category.');
      saveBtn.disabled = false;
      return;
    }

    const favIconUrl = currentTab.favIconUrl || undefined;
    const thumbnailUrl =
      youtubeThumbnailUrl(rawUrl) ??
      (await extractOgImage(currentTab.id)) ??
      undefined;

    const link = createLink({
      url: rawUrl,
      normalizedUrl: normalizedUrlStr,
      title,
      description,
      categoryId: catId,
      tags,
      domain,
      type,
      favIconUrl,
      thumbnailUrl,
    });

    const errors = validateLink(link);
    if (errors.length) {
      showError(errors[0]);
      saveBtn.disabled = false;
      return;
    }

    await saveLink(link);

    // Notify open library tabs
    notifyLibraryTabs();

    showSuccess();
  } catch (err) {
    showError(err.message || 'Failed to save.');
    saveBtn.disabled = false;
  }
}

function showError(msg) {
  formError.textContent = msg;
  formError.hidden = false;
}

function showSuccess() {
  saveForm.hidden = true;
  successMsg.hidden = false;
  setTimeout(() => window.close(), 1200);
}

function notifyLibraryTabs() {
  try {
    const libraryUrl = chrome.runtime.getURL('src/library/library.html');
    chrome.tabs.query({ url: `${libraryUrl}*` }, (tabs) => {
      for (const tab of tabs) {
        chrome.tabs.sendMessage(tab.id, { type: 'STORE_CHANGED' }).catch(() => {});
      }
    });
  } catch {}
}

// ── Open library ───────────────────────────────────────────────────────────────
openLibraryBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('src/library/library.html') });
  window.close();
});

// ── Edit existing (duplicate case) ────────────────────────────────────────────
editExistingBtn.addEventListener('click', () => {
  chrome.tabs.create({
    url: chrome.runtime.getURL(`src/library/library.html`) + `#edit=${existingLinkId}`,
  });
  window.close();
});

// ── Keyboard: Escape closes popup ─────────────────────────────────────────────
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.close();
});

// ── Start ─────────────────────────────────────────────────────────────────────
init().catch(console.error);

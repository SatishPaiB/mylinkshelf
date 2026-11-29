/**
 * Service worker for MyLinkShelf.
 * Handles install/update lifecycle, context menu, and cross-tab messaging.
 */

import { initStorage, saveLink, findLinkByUrl, getAll } from '../lib/storage.js';
import { createLink } from '../lib/models.js';
import { normalizeUrl, getDomain, detectType, isSupportedUrl, youtubeId } from '../lib/url.js';

chrome.runtime.onInstalled.addListener(async (details) => {
  await initStorage();

  // Register right-click context menu (M5)
  chrome.contextMenus.create({
    id: 'save-link-to-mylinkshelf',
    title: 'Save link to MyLinkShelf',
    contexts: ['link'],
  });

  if (details.reason === 'install') {
    // Open library on first install so the user knows it's there
    chrome.tabs.create({ url: chrome.runtime.getURL('src/library/library.html') });
  }
});

// Context menu click handler (M5)
chrome.contextMenus.onClicked.addListener(async (info, _tab) => {
  if (info.menuItemId !== 'save-link-to-mylinkshelf') return;

  const rawUrl = info.linkUrl;
  if (!rawUrl || !isSupportedUrl(rawUrl)) return;

  const normalized = normalizeUrl(rawUrl);
  const existing = await findLinkByUrl(normalized);
  if (existing) return; // Already saved

  const domain = getDomain(rawUrl);
  const type = detectType(rawUrl);
  const id = youtubeId(rawUrl);
  const thumbnailUrl = id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined;

  const link = createLink({
    url: rawUrl,
    normalizedUrl: normalized,
    title: rawUrl, // User can edit in library
    categoryId: '',
    domain,
    type,
    thumbnailUrl,
  });

  await saveLink(link);
  notifyLibraryTabs();
});

// Notify any open library tabs to reload their data
function notifyLibraryTabs() {
  const libraryUrl = chrome.runtime.getURL('src/library/library.html');
  chrome.tabs.query({ url: `${libraryUrl}*` }, (tabs) => {
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, { type: 'STORE_CHANGED' }).catch(() => {});
    }
  });
}

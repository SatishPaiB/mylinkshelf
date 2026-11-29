/**
 * URL normalization and classification utilities.
 * Pure functions — no DOM, no chrome.* API calls.
 */

/** Tracking query parameters to strip during normalization. */
const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'msclkid',
  'ref',
  'mc_cid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
  'mkt_tok',
]);

/** Domains that map to 'video' type */
const VIDEO_DOMAINS = new Set([
  'youtube.com',
  'youtu.be',
  'vimeo.com',
  'twitch.tv',
  'loom.com',
  'wistia.com',
  'dailymotion.com',
]);

/** Domains that map to 'repo' type */
const REPO_DOMAINS = new Set([
  'github.com',
  'gitlab.com',
  'bitbucket.org',
  'codepen.io',
  'codesandbox.io',
  'stackblitz.com',
  'replit.com',
  'jsfiddle.net',
]);

/** Domain patterns that map to 'doc' type */
const DOC_DOMAINS = new Set([
  'mdn.mozilla.org',
  'developer.mozilla.org',
  'docs.google.com',
  'notion.so',
  'confluence.atlassian.com',
  'readthedocs.io',
  'gitbook.io',
]);

/**
 * Normalize a URL for duplicate detection.
 * - Lowercases scheme, host, and pathname
 * - Removes trailing slash (except root "/")
 * - Strips known tracking query params
 * - Preserves fragment
 * @param {string} rawUrl
 * @returns {string}
 */
export function normalizeUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return rawUrl;
  }

  // Lowercase scheme and host (already done by URL constructor)
  url.pathname = url.pathname.toLowerCase();

  // Remove trailing slash except for root
  if (url.pathname !== '/' && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }

  // Strip tracking params
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.has(key)) {
      url.searchParams.delete(key);
    }
  }

  // Remove empty query string
  if ([...url.searchParams.keys()].length === 0) {
    url.search = '';
  }

  return url.toString();
}

/**
 * Extract the registrable domain (no www prefix).
 * "https://www.youtube.com/watch" → "youtube.com"
 * @param {string} rawUrl
 * @returns {string}
 */
export function getDomain(rawUrl) {
  let hostname;
  try {
    hostname = new URL(rawUrl).hostname;
  } catch {
    return '';
  }
  // Strip www. prefix
  if (hostname.startsWith('www.')) {
    hostname = hostname.slice(4);
  }
  return hostname;
}

/**
 * Detect content type from URL patterns.
 * @param {string} rawUrl
 * @returns {import('./models.js').LinkType}
 */
export function detectType(rawUrl) {
  const domain = getDomain(rawUrl);
  if (!domain) return 'other';

  if (VIDEO_DOMAINS.has(domain)) return 'video';
  if (REPO_DOMAINS.has(domain)) return 'repo';

  // Doc: exact set + prefix patterns
  if (DOC_DOMAINS.has(domain)) return 'doc';
  if (domain.startsWith('docs.') || domain.endsWith('.readthedocs.io')) return 'doc';

  // Article: news & blog platforms
  const articleDomains = new Set([
    'medium.com', 'dev.to', 'hashnode.com', 'substack.com', 'reddit.com',
    'news.ycombinator.com', 'hackernews.com', 'lobste.rs', 'indiehackers.com',
    'stackoverflow.com', 'stackexchange.com',
  ]);
  if (articleDomains.has(domain)) return 'article';

  return 'other';
}

/**
 * Extract YouTube video ID from watch, youtu.be, embed, or shorts URLs.
 * @param {string} rawUrl
 * @returns {string|null}
 */
export function youtubeId(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '');

  if (host === 'youtu.be') {
    // https://youtu.be/<id>
    return url.pathname.slice(1) || null;
  }

  if (host === 'youtube.com') {
    if (url.pathname.startsWith('/watch')) {
      return url.searchParams.get('v');
    }
    if (url.pathname.startsWith('/embed/')) {
      return url.pathname.split('/embed/')[1]?.split('/')[0] || null;
    }
    if (url.pathname.startsWith('/shorts/')) {
      return url.pathname.split('/shorts/')[1]?.split('/')[0] || null;
    }
    if (url.pathname.startsWith('/v/')) {
      return url.pathname.split('/v/')[1]?.split('/')[0] || null;
    }
  }

  return null;
}

/**
 * Returns the hqdefault YouTube thumbnail URL for a YouTube link, or null for all other URLs.
 * @param {string} rawUrl
 * @returns {string|null}
 */
export function youtubeThumbnailUrl(rawUrl) {
  const id = youtubeId(rawUrl);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

/**
 * Returns true if the URL can be opened by the extension (http or https only).
 * @param {string} rawUrl
 * @returns {boolean}
 */
export function isSupportedUrl(rawUrl) {
  try {
    const { protocol } = new URL(rawUrl);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Returns true if the URL is an unsupported browser internal page.
 * Covers: chrome://, chrome-extension://, edge://, about:, file://, and the Chrome Web Store.
 * @param {string} rawUrl
 * @returns {boolean}
 */
export function isUnsupportedPage(rawUrl) {
  if (!rawUrl) return true;
  try {
    const { protocol, hostname } = new URL(rawUrl);
    if (['chrome:', 'chrome-extension:', 'edge:', 'about:', 'file:', 'data:'].includes(protocol)) {
      return true;
    }
    // Chrome Web Store
    if (hostname === 'chrome.google.com' || hostname === 'chromewebstore.google.com') {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

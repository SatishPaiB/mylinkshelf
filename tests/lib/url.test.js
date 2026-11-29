import { describe, it, expect } from 'vitest';
import { normalizeUrl, getDomain, detectType, youtubeId, youtubeThumbnailUrl, isSupportedUrl, isUnsupportedPage } from '../../src/lib/url.js';

describe('normalizeUrl', () => {
  it('lowercases the pathname', () => {
    expect(normalizeUrl('https://example.com/Foo/Bar')).toBe('https://example.com/foo/bar');
  });

  it('removes trailing slash (except root)', () => {
    expect(normalizeUrl('https://example.com/foo/')).toBe('https://example.com/foo');
    expect(normalizeUrl('https://example.com/')).toBe('https://example.com/');
  });

  it('strips utm_source', () => {
    const url = normalizeUrl('https://example.com/page?utm_source=twitter');
    expect(url).not.toContain('utm_source');
  });

  it('strips utm_medium and utm_campaign', () => {
    const url = normalizeUrl('https://example.com/?utm_medium=cpc&utm_campaign=foo');
    expect(url).not.toContain('utm_medium');
    expect(url).not.toContain('utm_campaign');
  });

  it('strips fbclid', () => {
    const url = normalizeUrl('https://example.com/page?fbclid=abc123');
    expect(url).not.toContain('fbclid');
  });

  it('strips gclid', () => {
    const url = normalizeUrl('https://example.com/page?gclid=xyz');
    expect(url).not.toContain('gclid');
  });

  it('preserves non-tracking query params', () => {
    const url = normalizeUrl('https://example.com/search?q=hello&page=2');
    expect(url).toContain('q=hello');
    expect(url).toContain('page=2');
  });

  it('preserves the fragment', () => {
    const url = normalizeUrl('https://docs.example.com/guide#installation');
    expect(url).toContain('#installation');
  });

  it('removes empty query string', () => {
    const url = normalizeUrl('https://example.com/page?utm_source=x');
    expect(url).not.toContain('?');
  });

  it('returns input unchanged for unparseable URLs', () => {
    expect(normalizeUrl('not a url')).toBe('not a url');
  });

  it('handles URLs with no query string', () => {
    expect(normalizeUrl('https://example.com/page')).toBe('https://example.com/page');
  });
});

describe('getDomain', () => {
  it('strips www. prefix', () => {
    expect(getDomain('https://www.youtube.com/watch?v=abc')).toBe('youtube.com');
  });

  it('returns registrable domain only', () => {
    expect(getDomain('https://github.com/user/repo')).toBe('github.com');
  });

  it('handles subdomains correctly', () => {
    expect(getDomain('https://docs.github.com/en')).toBe('docs.github.com');
  });

  it('returns empty string for unparseable URL', () => {
    expect(getDomain('not-a-url')).toBe('');
  });
});

describe('detectType', () => {
  it("returns 'video' for youtube.com", () => {
    expect(detectType('https://youtube.com/watch?v=abc')).toBe('video');
  });

  it("returns 'video' for youtu.be", () => {
    expect(detectType('https://youtu.be/abc123')).toBe('video');
  });

  it("returns 'video' for vimeo.com", () => {
    expect(detectType('https://vimeo.com/123456')).toBe('video');
  });

  it("returns 'repo' for github.com", () => {
    expect(detectType('https://github.com/user/repo')).toBe('repo');
  });

  it("returns 'repo' for gitlab.com", () => {
    expect(detectType('https://gitlab.com/user/repo')).toBe('repo');
  });

  it("returns 'doc' for mdn.mozilla.org", () => {
    expect(detectType('https://mdn.mozilla.org/en-US/docs/Web')).toBe('doc');
  });

  it("returns 'doc' for docs.google.com", () => {
    expect(detectType('https://docs.google.com/document/d/abc')).toBe('doc');
  });

  it("returns 'other' for unrecognized domains", () => {
    expect(detectType('https://my-personal-blog.com/post')).toBe('other');
  });
});

describe('youtubeId', () => {
  it('extracts id from watch?v= URL', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('extracts id from youtu.be short URL', () => {
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('extracts id from embed URL', () => {
    expect(youtubeId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('extracts id from shorts URL', () => {
    expect(youtubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('returns null for non-YouTube URL', () => {
    expect(youtubeId('https://vimeo.com/123456')).toBeNull();
  });

  it('returns null for unparseable URL', () => {
    expect(youtubeId('not-a-url')).toBeNull();
  });
});

describe('youtubeThumbnailUrl', () => {
  it('returns hqdefault URL for watch?v= link', () => {
    expect(youtubeThumbnailUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
      .toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });

  it('returns hqdefault URL for youtu.be short link', () => {
    expect(youtubeThumbnailUrl('https://youtu.be/dQw4w9WgXcQ'))
      .toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });

  it('returns hqdefault URL for shorts link', () => {
    expect(youtubeThumbnailUrl('https://www.youtube.com/shorts/abcd1234'))
      .toBe('https://i.ytimg.com/vi/abcd1234/hqdefault.jpg');
  });

  it('returns null for a GitHub URL', () => {
    expect(youtubeThumbnailUrl('https://github.com/user/repo')).toBeNull();
  });

  it('returns null for a blog URL', () => {
    expect(youtubeThumbnailUrl('https://medium.com/some-article')).toBeNull();
  });
});

describe('isSupportedUrl', () => {
  it('returns true for http:', () => {
    expect(isSupportedUrl('http://example.com')).toBe(true);
  });

  it('returns true for https:', () => {
    expect(isSupportedUrl('https://example.com')).toBe(true);
  });

  it('returns false for chrome://', () => {
    expect(isSupportedUrl('chrome://settings')).toBe(false);
  });

  it('returns false for file://', () => {
    expect(isSupportedUrl('file:///home/user/doc.html')).toBe(false);
  });

  it('returns false for chrome-extension://', () => {
    expect(isSupportedUrl('chrome-extension://abc/popup.html')).toBe(false);
  });

  it('returns false for about:', () => {
    expect(isSupportedUrl('about:blank')).toBe(false);
  });

  it('returns false for edge://', () => {
    expect(isSupportedUrl('edge://settings')).toBe(false);
  });
});

describe('isUnsupportedPage', () => {
  it('returns true for chrome://', () => {
    expect(isUnsupportedPage('chrome://newtab')).toBe(true);
  });

  it('returns true for edge://', () => {
    expect(isUnsupportedPage('edge://newtab')).toBe(true);
  });

  it('returns true for chrome-extension://', () => {
    expect(isUnsupportedPage('chrome-extension://abc/popup.html')).toBe(true);
  });

  it('returns true for Chrome Web Store', () => {
    expect(isUnsupportedPage('https://chrome.google.com/webstore/detail/x')).toBe(true);
    expect(isUnsupportedPage('https://chromewebstore.google.com/detail/x')).toBe(true);
  });

  it('returns true for file://', () => {
    expect(isUnsupportedPage('file:///home/user/file.html')).toBe(true);
  });

  it('returns false for https://', () => {
    expect(isUnsupportedPage('https://example.com')).toBe(false);
  });

  it('returns true for empty string', () => {
    expect(isUnsupportedPage('')).toBe(true);
  });
});

import { describe, it, expect } from 'vitest';
import { buildSearchIndex, parseQuery, searchLinks, findMatchRanges } from '../../src/lib/search.js';

function makeLink(overrides = {}) {
  return {
    id: crypto.randomUUID(),
    url: 'https://example.com',
    normalizedUrl: 'https://example.com',
    title: 'Example Link',
    description: '',
    categoryId: 'cat-1',
    tags: [],
    domain: 'example.com',
    type: 'other',
    status: 'unread',
    pinned: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

const categories = { 'cat-1': { id: 'cat-1', name: 'General', color: '#4f46e5', createdAt: 0, updatedAt: 0 } };

describe('buildSearchIndex', () => {
  it('excludes soft-deleted links', () => {
    const links = {
      a: makeLink({ id: 'a', title: 'Active' }),
      b: makeLink({ id: 'b', title: 'Deleted', deletedAt: Date.now() }),
    };
    const index = buildSearchIndex(links, categories);
    expect(index).toHaveLength(1);
    expect(index[0].link.id).toBe('a');
  });

  it('pre-lowercases titleLower', () => {
    const links = { a: makeLink({ id: 'a', title: 'React Hooks Tutorial' }) };
    const index = buildSearchIndex(links, categories);
    expect(index[0].titleLower).toBe('react hooks tutorial');
  });

  it('resolves categoryName from categories map', () => {
    const links = { a: makeLink({ id: 'a', categoryId: 'cat-1' }) };
    const index = buildSearchIndex(links, categories);
    expect(index[0].categoryName).toBe('General');
  });

  it('uses "Uncategorized" fallback for missing category', () => {
    const links = { a: makeLink({ id: 'a', categoryId: 'unknown' }) };
    const index = buildSearchIndex(links, {});
    expect(index[0].categoryName).toBe('Uncategorized');
  });
});

describe('parseQuery', () => {
  it('parses #tag tokens', () => {
    expect(parseQuery('#css').tags).toContain('css');
  });

  it('parses cat:name tokens lowercased', () => {
    expect(parseQuery('cat:Videos').category).toBe('videos');
  });

  it('parses is:unread', () => {
    expect(parseQuery('is:unread').status).toBe('unread');
  });

  it('parses is:done', () => {
    expect(parseQuery('is:done').status).toBe('done');
  });

  it('parses site:domain', () => {
    expect(parseQuery('site:youtube.com').site).toBe('youtube.com');
  });

  it('puts remaining words in words array', () => {
    expect(parseQuery('react hooks').words).toEqual(['react', 'hooks']);
  });

  it('empty string returns all defaults', () => {
    const q = parseQuery('');
    expect(q.words).toEqual([]);
    expect(q.tags).toEqual([]);
    expect(q.category).toBeNull();
    expect(q.status).toBeNull();
    expect(q.site).toBeNull();
  });
});

describe('searchLinks', () => {
  const baseLink = makeLink({ id: 'link-1', title: 'React Hooks Tutorial', description: 'Learn react hooks in depth', tags: ['react', 'hooks'], domain: 'example.com', categoryId: 'cat-1' });
  const otherLink = makeLink({ id: 'link-2', title: 'CSS Grid Guide', description: 'Learn CSS grid layout', tags: ['css', 'grid'], domain: 'other.com', status: 'done', categoryId: 'cat-1' });
  const links = { [baseLink.id]: baseLink, [otherLink.id]: otherLink };
  const index = buildSearchIndex(links, categories);

  it('empty query returns all non-deleted links', () => {
    const results = searchLinks(index, parseQuery(''));
    expect(results).toHaveLength(2);
  });

  it('single word matches title case-insensitively', () => {
    const results = searchLinks(index, parseQuery('react'));
    const ids = results.map((r) => r.link.id);
    expect(ids).toContain('link-1');
    expect(ids).not.toContain('link-2');
  });

  it('two words require both to match (AND semantics)', () => {
    const results = searchLinks(index, parseQuery('react css'));
    expect(results).toHaveLength(0);
  });

  it('is:unread filter excludes done links', () => {
    const results = searchLinks(index, parseQuery('is:unread'));
    expect(results.every((r) => r.link.status === 'unread')).toBe(true);
  });

  it('is:done filter returns done links only', () => {
    const results = searchLinks(index, parseQuery('is:done'));
    expect(results.every((r) => r.link.status === 'done')).toBe(true);
    expect(results.map((r) => r.link.id)).toContain('link-2');
  });

  it('site: filter matches domain', () => {
    const results = searchLinks(index, parseQuery('site:example.com'));
    expect(results.every((r) => r.link.domain.includes('example.com'))).toBe(true);
  });

  it('cat: filter matches category name', () => {
    const results = searchLinks(index, parseQuery('cat:general'));
    expect(results).toHaveLength(2);
  });

  it('#tag filter matches tags array', () => {
    const results = searchLinks(index, parseQuery('#css'));
    expect(results.map((r) => r.link.id)).toContain('link-2');
    expect(results.map((r) => r.link.id)).not.toContain('link-1');
  });

  it('sort newest puts higher createdAt first', () => {
    const older = makeLink({ id: 'old', title: 'Old Link', createdAt: 1000, updatedAt: 1000 });
    const newer = makeLink({ id: 'new', title: 'New Link', createdAt: 9000, updatedAt: 9000 });
    const idx = buildSearchIndex({ old: older, new: newer }, categories);
    const results = searchLinks(idx, parseQuery(''));
    expect(results[0].link.id).toBe('new');
  });

  it('sort:oldest puts lower createdAt first', () => {
    const older = makeLink({ id: 'old', title: 'Old Link', createdAt: 1000, updatedAt: 1000 });
    const newer = makeLink({ id: 'new', title: 'New Link', createdAt: 9000, updatedAt: 9000 });
    const idx = buildSearchIndex({ old: older, new: newer }, categories);
    const results = searchLinks(idx, parseQuery('sort:oldest'));
    expect(results[0].link.id).toBe('old');
  });

  it('sort:title sorts alphabetically', () => {
    const a = makeLink({ id: 'z', title: 'Zebra Guide' });
    const b = makeLink({ id: 'a', title: 'Apple Guide' });
    const idx = buildSearchIndex({ z: a, a: b }, categories);
    const results = searchLinks(idx, parseQuery('sort:title'));
    expect(results[0].link.title).toBe('Apple Guide');
  });
});

describe('findMatchRanges', () => {
  it('returns [[3, 6]] for "foo bar" with word "bar"', () => {
    expect(findMatchRanges('foo bar', 'bar')).toEqual([[4, 7]]);
  });

  it('returns multiple ranges for repeated word', () => {
    const ranges = findMatchRanges('cat and cat', 'cat');
    expect(ranges).toHaveLength(2);
    expect(ranges[0]).toEqual([0, 3]);
    expect(ranges[1]).toEqual([8, 11]);
  });

  it('returns [] when word not found', () => {
    expect(findMatchRanges('hello world', 'xyz')).toEqual([]);
  });

  it('handles empty inputs', () => {
    expect(findMatchRanges('', 'word')).toEqual([]);
    expect(findMatchRanges('word', '')).toEqual([]);
  });
});

describe('performance', () => {
  it('searchLinks on 10,000-document index completes in < 100ms', () => {
    const bigLinks = {};
    for (let i = 0; i < 10000; i++) {
      const id = `link-${i}`;
      bigLinks[id] = makeLink({ id, title: `Link number ${i} about topic ${i % 20}`, tags: [`tag${i % 10}`] });
    }
    const bigIndex = buildSearchIndex(bigLinks, categories);
    const start = Date.now();
    searchLinks(bigIndex, parseQuery('link topic'));
    const elapsed = Date.now() - start;
    expect(elapsed).toBeLessThan(100);
  });
});

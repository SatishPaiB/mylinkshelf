import { describe, it, expect } from 'vitest';
import {
  exportToJson, parseImport, mergeImport, makeExportFilename,
  exportToCsv, parseCsvImport, mergeCsvImport, makeCsvExportFilename,
} from '../../src/lib/io.js';

const sampleStore = {
  schemaVersion: 1,
  categories: {
    'cat-1': { id: 'cat-1', name: 'Videos', color: '#4f46e5', createdAt: 1000, updatedAt: 1000 },
  },
  links: {
    'link-1': {
      id: 'link-1', url: 'https://youtube.com/watch?v=abc', normalizedUrl: 'https://youtube.com/watch?v=abc',
      title: 'Test Video', description: '', categoryId: 'cat-1', tags: ['video'],
      domain: 'youtube.com', type: 'video', status: 'unread', pinned: false,
      createdAt: 2000, updatedAt: 2000,
    },
  },
};

describe('exportToJson', () => {
  it('output is valid JSON', () => {
    const json = exportToJson(sampleStore);
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it('includes exportedAt, linkCount, categoryCount, schemaVersion', () => {
    const json = JSON.parse(exportToJson(sampleStore));
    expect(json.exportedAt).toBeTypeOf('string');
    expect(json.linkCount).toBe(1);
    expect(json.categoryCount).toBe(1);
    expect(json.schemaVersion).toBe(1);
  });

  it('includes all links and categories', () => {
    const json = JSON.parse(exportToJson(sampleStore));
    expect(json.links['link-1'].title).toBe('Test Video');
    expect(json.categories['cat-1'].name).toBe('Videos');
  });
});

describe('parseImport', () => {
  it('returns ok:true for valid JSON', () => {
    const json = exportToJson(sampleStore);
    expect(parseImport(json).ok).toBe(true);
  });

  it('returns ok:false for malformed JSON', () => {
    expect(parseImport('not json at all').ok).toBe(false);
  });

  it('returns ok:true with errors for JSON with invalid records', () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      categories: { bad: 'not an object' },
      links: { 'link-ok': sampleStore.links['link-1'], 'link-bad': { no_id: true } },
    });
    const result = parseImport(json);
    expect(result.ok).toBe(true);
    expect(result.links).toHaveLength(1);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('preserves valid records even when others are invalid', () => {
    const json = JSON.stringify({
      schemaVersion: 1,
      categories: { 'cat-1': sampleStore.categories['cat-1'] },
      links: { 'link-1': sampleStore.links['link-1'], bad: null },
    });
    const result = parseImport(json);
    expect(result.ok).toBe(true);
    expect(result.links).toHaveLength(1);
    expect(result.links[0].id).toBe('link-1');
  });
});

describe('mergeImport', () => {
  it('adds new links not in existing store', () => {
    const newLink = { ...sampleStore.links['link-1'], id: 'link-new', updatedAt: 3000 };
    const imported = { links: [newLink], categories: [], errors: [], ok: true, schemaVersion: 1 };
    const merged = mergeImport({ schemaVersion: 1, categories: {}, links: {} }, imported);
    expect(merged.links['link-new']).toBeDefined();
  });

  it('updates existing link when imported updatedAt is newer', () => {
    const updated = { ...sampleStore.links['link-1'], title: 'Updated Title', updatedAt: 9999 };
    const imported = { links: [updated], categories: [], errors: [], ok: true, schemaVersion: 1 };
    const merged = mergeImport(sampleStore, imported);
    expect(merged.links['link-1'].title).toBe('Updated Title');
  });

  it('keeps existing link when imported updatedAt is older', () => {
    const older = { ...sampleStore.links['link-1'], title: 'Old Title', updatedAt: 1 };
    const imported = { links: [older], categories: [], errors: [], ok: true, schemaVersion: 1 };
    const merged = mergeImport(sampleStore, imported);
    expect(merged.links['link-1'].title).toBe('Test Video');
  });

  it('does not mutate the existing store object', () => {
    const original = JSON.stringify(sampleStore);
    const imported = { links: [], categories: [], errors: [], ok: true, schemaVersion: 1 };
    mergeImport(sampleStore, imported);
    expect(JSON.stringify(sampleStore)).toBe(original);
  });

  it('adds new categories from import', () => {
    const newCat = { id: 'cat-new', name: 'Code', color: '#10b981', createdAt: 0, updatedAt: 0 };
    const imported = { links: [], categories: [newCat], errors: [], ok: true, schemaVersion: 1 };
    const merged = mergeImport({ schemaVersion: 1, categories: {}, links: {} }, imported);
    expect(merged.categories['cat-new']).toBeDefined();
  });

  it('handles empty import result gracefully', () => {
    const imported = { links: [], categories: [], errors: [], ok: true, schemaVersion: 1 };
    const merged = mergeImport(sampleStore, imported);
    expect(merged.links['link-1']).toBeDefined();
  });
});

describe('makeExportFilename', () => {
  it('matches pattern mylinkshelf-YYYY-MM-DD.json', () => {
    const filename = makeExportFilename();
    expect(filename).toMatch(/^mylinkshelf-\d{4}-\d{2}-\d{2}\.json$/);
  });
});

// ── CSV ───────────────────────────────────────────────────────────────────────

const csvStore = {
  schemaVersion: 1,
  categories: {
    'cat-1': { id: 'cat-1', name: 'Videos', color: '#4f46e5', createdAt: 1000, updatedAt: 1000 },
    'cat-2': { id: 'cat-2', name: 'Articles', color: '#0ea5e9', createdAt: 1000, updatedAt: 1000 },
  },
  links: {
    'link-1': {
      id: 'link-1', url: 'https://youtube.com/watch?v=abc', normalizedUrl: 'https://youtube.com/watch?v=abc',
      title: 'Test Video', description: 'A video', categoryId: 'cat-1', tags: ['video', 'test'],
      domain: 'youtube.com', type: 'video', status: 'unread', pinned: true,
      createdAt: 2000, updatedAt: 2000,
    },
    'link-2': {
      id: 'link-2', url: 'https://example.com/article', normalizedUrl: 'https://example.com/article',
      title: 'An Article, with comma', description: '', categoryId: 'cat-2', tags: [],
      domain: 'example.com', type: 'article', status: 'done', pinned: false,
      createdAt: 3000, updatedAt: 3000,
    },
    'link-deleted': {
      id: 'link-deleted', url: 'https://deleted.com', normalizedUrl: 'https://deleted.com',
      title: 'Deleted', description: '', categoryId: 'cat-1', tags: [],
      domain: 'deleted.com', type: 'other', status: 'unread', pinned: false,
      createdAt: 1000, updatedAt: 1000, deletedAt: 2000,
    },
  },
};

describe('exportToCsv', () => {
  it('first row is the expected header', () => {
    const rows = exportToCsv(csvStore).split('\r\n');
    expect(rows[0]).toBe('title,url,description,category,tags,type,status,pinned,thumbnailUrl,favIconUrl');
  });

  it('excludes soft-deleted links', () => {
    const csv = exportToCsv(csvStore);
    expect(csv).not.toContain('Deleted');
  });

  it('exports exactly the active links', () => {
    const rows = exportToCsv(csvStore).split('\r\n').slice(1).filter(Boolean);
    expect(rows).toHaveLength(2);
  });

  it('uses category name, not id', () => {
    const csv = exportToCsv(csvStore);
    expect(csv).toContain('Videos');
    expect(csv).not.toContain('cat-1');
  });

  it('joins tags with pipe', () => {
    const csv = exportToCsv(csvStore);
    expect(csv).toContain('video|test');
  });

  it('quotes fields that contain commas', () => {
    const csv = exportToCsv(csvStore);
    expect(csv).toContain('"An Article, with comma"');
  });

  it('outputs true/false for pinned column', () => {
    const rows = exportToCsv(csvStore).split('\r\n').slice(1);
    expect(rows[0]).toContain('true');
    expect(rows[1]).toContain('false');
  });
});

describe('parseCsvImport', () => {
  it('returns ok:false when CSV has no data rows', () => {
    expect(parseCsvImport('title,url').ok).toBe(false);
    expect(parseCsvImport('').ok).toBe(false);
  });

  it('returns ok:false when url column is missing', () => {
    const result = parseCsvImport('title,description\nMy Link,A description');
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toMatch(/url/i);
  });

  it('returns ok:false when title column is missing', () => {
    const result = parseCsvImport('url,description\nhttps://example.com,desc');
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toMatch(/title/i);
  });

  it('parses a minimal valid CSV', () => {
    const csv = 'title,url\nMy Link,https://example.com';
    const result = parseCsvImport(csv);
    expect(result.ok).toBe(true);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].title).toBe('My Link');
    expect(result.records[0].url).toBe('https://example.com');
  });

  it('parses all columns correctly', () => {
    const csv = 'title,url,description,category,tags,type,status,pinned\nMy Video,https://youtube.com/watch?v=xyz,Cool video,Videos,video|test,video,unread,true';
    const result = parseCsvImport(csv);
    expect(result.ok).toBe(true);
    const r = result.records[0];
    expect(r.description).toBe('Cool video');
    expect(r.categoryName).toBe('Videos');
    expect(r.tags).toEqual(['video', 'test']);
    expect(r.type).toBe('video');
    expect(r.status).toBe('unread');
    expect(r.pinned).toBe(true);
  });

  it('defaults invalid type to "other"', () => {
    const csv = 'title,url,type\nTest,https://example.com,INVALID';
    const r = parseCsvImport(csv).records[0];
    expect(r.type).toBe('other');
  });

  it('defaults invalid status to "unread"', () => {
    const csv = 'title,url,status\nTest,https://example.com,INVALID';
    const r = parseCsvImport(csv).records[0];
    expect(r.status).toBe('unread');
  });

  it('pinned is false when not "true"', () => {
    const csv = 'title,url,pinned\nTest,https://example.com,yes';
    const r = parseCsvImport(csv).records[0];
    expect(r.pinned).toBe(false);
  });

  it('skips rows missing both url and title, records error', () => {
    const csv = 'title,url\nGood,https://example.com\n,';
    const result = parseCsvImport(csv);
    expect(result.records).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
  });

  it('handles CRLF line endings', () => {
    const csv = 'title,url\r\nMy Link,https://example.com\r\n';
    const result = parseCsvImport(csv);
    expect(result.ok).toBe(true);
    expect(result.records).toHaveLength(1);
  });

  it('handles quoted fields containing commas', () => {
    const csv = 'title,url\n"Title, with comma",https://example.com';
    const result = parseCsvImport(csv);
    expect(result.records[0].title).toBe('Title, with comma');
  });

  it('handles double-quoted fields (escaped quotes)', () => {
    const csv = 'title,url\n"Title ""quoted""",https://example.com';
    const result = parseCsvImport(csv);
    expect(result.records[0].title).toBe('Title "quoted"');
  });

  it('round-trips through exportToCsv', () => {
    const csv = exportToCsv(csvStore);
    const result = parseCsvImport(csv);
    expect(result.ok).toBe(true);
    expect(result.records).toHaveLength(2);
    const videoRecord = result.records.find(r => r.title === 'Test Video');
    expect(videoRecord).toBeDefined();
    expect(videoRecord.tags).toEqual(['video', 'test']);
    expect(videoRecord.pinned).toBe(true);
  });
});

describe('mergeCsvImport', () => {
  const minimalResult = (overrides = {}) => ({
    records: [],
    errors: [],
    ok: true,
    ...overrides,
  });

  it('adds new links from CSV records', () => {
    const result = minimalResult({
      records: [{ url: 'https://new.example.com', title: 'New Link', description: '', categoryName: '', tags: [], type: 'other', status: 'unread', pinned: false }],
    });
    const { store, added } = mergeCsvImport({ schemaVersion: 1, categories: {}, links: {} }, result);
    expect(added).toBe(1);
    const linkArr = Object.values(store.links);
    expect(linkArr).toHaveLength(1);
    expect(linkArr[0].title).toBe('New Link');
  });

  it('skips duplicate normalizedUrls', () => {
    const existing = {
      schemaVersion: 1,
      categories: {},
      links: {
        'link-x': { id: 'link-x', url: 'https://example.com', normalizedUrl: 'https://example.com/', title: 'Existing', description: '', categoryId: '', tags: [], domain: 'example.com', type: 'other', status: 'unread', pinned: false, createdAt: 1, updatedAt: 1 },
      },
    };
    const result = minimalResult({
      records: [{ url: 'https://example.com', title: 'Duplicate', description: '', categoryName: '', tags: [], type: 'other', status: 'unread', pinned: false }],
    });
    const { added, skipped } = mergeCsvImport(existing, result);
    expect(added).toBe(0);
    expect(skipped).toBe(1);
  });

  it('creates a new category when name does not exist', () => {
    const result = minimalResult({
      records: [{ url: 'https://example.com', title: 'Link', description: '', categoryName: 'New Cat', tags: [], type: 'other', status: 'unread', pinned: false }],
    });
    const { store, categoriesCreated } = mergeCsvImport({ schemaVersion: 1, categories: {}, links: {} }, result);
    expect(categoriesCreated).toEqual(['New Cat']);
    const cats = Object.values(store.categories);
    expect(cats).toHaveLength(1);
    expect(cats[0].name).toBe('New Cat');
  });

  it('uses existing category when name matches (case-insensitive)', () => {
    const existing = {
      schemaVersion: 1,
      categories: { 'cat-1': { id: 'cat-1', name: 'Videos', color: '#000', createdAt: 1, updatedAt: 1 } },
      links: {},
    };
    const result = minimalResult({
      records: [{ url: 'https://example.com', title: 'Link', description: '', categoryName: 'videos', tags: [], type: 'other', status: 'unread', pinned: false }],
    });
    const { store, categoriesCreated } = mergeCsvImport(existing, result);
    expect(categoriesCreated).toHaveLength(0);
    const link = Object.values(store.links)[0];
    expect(link.categoryId).toBe('cat-1');
  });

  it('preserves status and pinned from CSV', () => {
    const result = minimalResult({
      records: [{ url: 'https://example.com', title: 'Link', description: '', categoryName: '', tags: [], type: 'article', status: 'done', pinned: true }],
    });
    const { store } = mergeCsvImport({ schemaVersion: 1, categories: {}, links: {} }, result);
    const link = Object.values(store.links)[0];
    expect(link.status).toBe('done');
    expect(link.pinned).toBe(true);
  });

  it('does not mutate the existing store', () => {
    const existing = { schemaVersion: 1, categories: {}, links: {} };
    const before = JSON.stringify(existing);
    mergeCsvImport(existing, minimalResult());
    expect(JSON.stringify(existing)).toBe(before);
  });

  it('creates only one category when multiple rows share the same new name', () => {
    const result = minimalResult({
      records: [
        { url: 'https://a.com', title: 'A', description: '', categoryName: 'SharedCat', tags: [], type: 'other', status: 'unread', pinned: false },
        { url: 'https://b.com', title: 'B', description: '', categoryName: 'SharedCat', tags: [], type: 'other', status: 'unread', pinned: false },
      ],
    });
    const { store, categoriesCreated } = mergeCsvImport({ schemaVersion: 1, categories: {}, links: {} }, result);
    expect(categoriesCreated).toEqual(['SharedCat']);
    expect(Object.keys(store.categories)).toHaveLength(1);
  });
});

describe('makeCsvExportFilename', () => {
  it('matches pattern mylinkshelf-YYYY-MM-DD.csv', () => {
    expect(makeCsvExportFilename()).toMatch(/^mylinkshelf-\d{4}-\d{2}-\d{2}\.csv$/);
  });
});

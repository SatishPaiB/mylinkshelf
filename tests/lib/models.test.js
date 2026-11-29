import { describe, it, expect, beforeEach } from 'vitest';
import {
  createLink,
  createCategory,
  validateLink,
  validateCategory,
  parseTags,
  pickCategoryColor,
  CATEGORY_COLORS,
} from '../../src/lib/models.js';

describe('createLink', () => {
  it('assigns a UUID', () => {
    const link = createLink({ url: 'https://example.com', normalizedUrl: 'https://example.com', title: 'Test', categoryId: 'cat-1', domain: 'example.com', type: 'other' });
    expect(link.id).toBeTypeOf('string');
    expect(link.id.length).toBeGreaterThan(0);
  });

  it('sets status to unread and pinned to false', () => {
    const link = createLink({ url: 'https://example.com', normalizedUrl: 'https://example.com', title: 'Test', categoryId: 'cat-1', domain: 'example.com', type: 'other' });
    expect(link.status).toBe('unread');
    expect(link.pinned).toBe(false);
  });

  it('sets createdAt and updatedAt to recent timestamps', () => {
    const before = Date.now();
    const link = createLink({ url: 'https://example.com', normalizedUrl: 'https://example.com', title: 'Test', categoryId: 'cat-1', domain: 'example.com', type: 'other' });
    const after = Date.now();
    expect(link.createdAt).toBeGreaterThanOrEqual(before);
    expect(link.createdAt).toBeLessThanOrEqual(after);
    expect(link.updatedAt).toBeGreaterThanOrEqual(before);
  });

  it('defaults description to empty string', () => {
    const link = createLink({ url: 'https://example.com', normalizedUrl: 'https://example.com', title: 'Test', categoryId: 'cat-1', domain: 'example.com', type: 'other' });
    expect(link.description).toBe('');
  });

  it('defaults tags to empty array', () => {
    const link = createLink({ url: 'https://example.com', normalizedUrl: 'https://example.com', title: 'Test', categoryId: 'cat-1', domain: 'example.com', type: 'other' });
    expect(link.tags).toEqual([]);
  });

  it('merges provided fields', () => {
    const link = createLink({ url: 'https://example.com', normalizedUrl: 'https://example.com', title: 'My Link', categoryId: 'cat-1', domain: 'example.com', type: 'article', description: 'A desc', tags: ['one', 'two'] });
    expect(link.title).toBe('My Link');
    expect(link.description).toBe('A desc');
    expect(link.tags).toEqual(['one', 'two']);
    expect(link.type).toBe('article');
  });
});

describe('createCategory', () => {
  it('assigns a UUID', () => {
    const cat = createCategory({ name: 'Videos' });
    expect(cat.id).toBeTypeOf('string');
    expect(cat.id.length).toBeGreaterThan(0);
  });

  it('assigns a color from palette when none provided', () => {
    const cat = createCategory({ name: 'Videos' });
    expect(CATEGORY_COLORS).toContain(cat.color);
  });

  it('uses the provided color', () => {
    const cat = createCategory({ name: 'Videos', color: '#ff0000' });
    expect(cat.color).toBe('#ff0000');
  });

  it('preserves the name exactly', () => {
    const cat = createCategory({ name: 'My Videos' });
    expect(cat.name).toBe('My Videos');
  });
});

describe('validateLink', () => {
  const valid = { url: 'https://example.com', title: 'Test', categoryId: 'cat-1' };

  it('returns [] for a fully valid link', () => {
    expect(validateLink(valid)).toEqual([]);
  });

  it('returns error when url is empty', () => {
    expect(validateLink({ ...valid, url: '' })).toContain('URL is required.');
  });

  it('returns error when url is missing', () => {
    expect(validateLink({ title: 'x', categoryId: 'c' })).toContain('URL is required.');
  });

  it('returns error when title is empty', () => {
    expect(validateLink({ ...valid, title: '' })).toContain('Title is required.');
  });

  it('returns error when categoryId is empty', () => {
    expect(validateLink({ ...valid, categoryId: '' })).toContain('Category is required.');
  });

  it('returns error when description exceeds 200 chars', () => {
    expect(validateLink({ ...valid, description: 'x'.repeat(201) })).toContain(
      'Description must be 200 characters or fewer.'
    );
  });

  it('allows description of exactly 200 chars', () => {
    expect(validateLink({ ...valid, description: 'x'.repeat(200) })).toEqual([]);
  });
});

describe('validateCategory', () => {
  it('returns [] for valid category', () => {
    expect(validateCategory({ name: 'Videos' })).toEqual([]);
  });

  it('returns error when name is empty', () => {
    expect(validateCategory({ name: '' })).toContain('Category name is required.');
  });

  it('returns error when name exceeds 100 chars', () => {
    expect(validateCategory({ name: 'x'.repeat(101) })).toContain(
      'Category name must be 100 characters or fewer.'
    );
  });
});

describe('parseTags', () => {
  it('splits on commas', () => {
    expect(parseTags('react,node')).toEqual(['node', 'react']);
  });

  it('trims whitespace', () => {
    expect(parseTags('  react , node.js  ')).toEqual(['node.js', 'react']);
  });

  it('lowercases all tags', () => {
    expect(parseTags('React,CSS')).toEqual(['css', 'react']);
  });

  it('deduplicates', () => {
    expect(parseTags('react, React, REACT')).toEqual(['react']);
  });

  it('filters empty strings', () => {
    expect(parseTags('react,,node')).toEqual(['node', 'react']);
  });

  it('returns sorted array', () => {
    expect(parseTags('z,a,m')).toEqual(['a', 'm', 'z']);
  });

  it('returns [] for empty string', () => {
    expect(parseTags('')).toEqual([]);
  });

  it('returns [] for null/undefined', () => {
    expect(parseTags(null)).toEqual([]);
  });
});

describe('pickCategoryColor', () => {
  it('returns a color from the palette', () => {
    expect(CATEGORY_COLORS).toContain(pickCategoryColor([]));
  });

  it('prefers a color not yet used', () => {
    const used = CATEGORY_COLORS.slice(0, 9).map((color) => ({ id: 'x', name: 'x', color, createdAt: 0, updatedAt: 0 }));
    const picked = pickCategoryColor(used);
    expect(picked).toBe(CATEGORY_COLORS[9]);
  });

  it('works with empty existing categories', () => {
    expect(CATEGORY_COLORS).toContain(pickCategoryColor([]));
  });
});

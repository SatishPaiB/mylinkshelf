import { describe, it, expect } from 'vitest';
import { suggestCategory, findMatchingCategory } from '../../src/lib/categorize.js';

function makeCategory(name, id = crypto.randomUUID()) {
  return { id, name, color: '#4f46e5', createdAt: 0, updatedAt: 0 };
}

describe('suggestCategory', () => {
  it('returns existing "Videos" category for youtube.com', () => {
    const videos = makeCategory('Videos', 'cat-videos');
    const result = suggestCategory('youtube.com', 'video', [videos]);
    expect(result?.id).toBe('cat-videos');
  });

  it('returns category with partial name match', () => {
    const myVideos = makeCategory('My Videos', 'cat-myvideos');
    const result = suggestCategory('youtube.com', 'video', [myVideos]);
    expect(result?.id).toBe('cat-myvideos');
  });

  it('returns null when no existing categories match', () => {
    const result = suggestCategory('youtube.com', 'video', []);
    expect(result).toBeNull();
  });

  it('returns null for unknown domain with no matching type category', () => {
    const result = suggestCategory('my-blog.com', 'other', []);
    expect(result).toBeNull();
  });

  it('handles empty existingCategories array', () => {
    const result = suggestCategory('github.com', 'repo', []);
    expect(result).toBeNull();
  });

  it('uses type fallback when domain not in map', () => {
    const codeCategory = makeCategory('Code', 'cat-code');
    const result = suggestCategory('some-git-host.io', 'repo', [codeCategory]);
    expect(result?.id).toBe('cat-code');
  });
});

describe('findMatchingCategory', () => {
  it('exact case-insensitive match', () => {
    const videos = makeCategory('Videos', 'cat-v');
    expect(findMatchingCategory('videos', [videos])?.id).toBe('cat-v');
    expect(findMatchingCategory('VIDEOS', [videos])?.id).toBe('cat-v');
  });

  it('substring match', () => {
    const myVideos = makeCategory('YouTube Videos', 'cat-yt');
    expect(findMatchingCategory('Videos', [myVideos])?.id).toBe('cat-yt');
  });

  it('returns null when no match', () => {
    const articles = makeCategory('Articles', 'cat-a');
    expect(findMatchingCategory('Videos', [articles])).toBeNull();
  });

  it('returns first match when multiple qualify', () => {
    const a = makeCategory('Videos 1', 'first');
    const b = makeCategory('Videos 2', 'second');
    expect(findMatchingCategory('Videos', [a, b])?.id).toBe('first');
  });

  it('prefers exact match over substring', () => {
    const exact = makeCategory('Videos', 'exact');
    const sub = makeCategory('My Videos', 'sub');
    expect(findMatchingCategory('Videos', [sub, exact])?.id).toBe('exact');
  });
});

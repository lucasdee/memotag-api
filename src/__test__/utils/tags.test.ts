import { describe, it, expect } from 'vitest';
import { normalizeTags } from '../../utils/tags';

describe('normalizeTags', () => {
  it('trims, lowercases and de-duplicates, keeping the first occurrence order', () => {
    expect(normalizeTags([' Work', 'home', 'WORK', 'Home '])).toEqual(['work', 'home']);
  });

  it('treats missing tags as none', () => {
    expect(normalizeTags()).toEqual([]);
  });
});

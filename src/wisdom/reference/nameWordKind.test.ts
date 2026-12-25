import { describe, expect, it } from 'vitest';
import { GENERATED_TEA_REFERENCE_PAGES } from './generatedPages';
import { LISTED_NAME_WORDS, nameWordKind } from './nameWordKind';

describe('the word over a name word page', () => {
  it('calls only real grades a leaf grade', () => {
    expect(nameWordKind('gong-ting')).toBe('Leaf grade');
    expect(nameWordKind('jasmine-tea')).toBe('Kind of tea');
    expect(nameWordKind('fu-brick')).toBe('Kind of tea');
    expect(nameWordKind('organic')).toBe('Mark');
  });

  it('lists only pages that exist, each once', () => {
    const written = new Set<string>(GENERATED_TEA_REFERENCE_PAGES.filter(page => page.kind === 'leaf_grade').map(page => page.id));
    expect(LISTED_NAME_WORDS.filter(id => !written.has(id))).toEqual([]);
    expect(new Set(LISTED_NAME_WORDS).size).toBe(LISTED_NAME_WORDS.length);
  });
});

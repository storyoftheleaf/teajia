import { describe, expect, it } from 'vitest';
import { RECAP_WORDS_MAX, readRecapChange } from './hostTableRecap';

describe('a host writes the recap on the table’s own page', () => {
  it('needs words', () => {
    expect(readRecapChange({ words: '   ' })).toMatchObject({ refused: { status: 400 } });
    expect(readRecapChange(null)).toMatchObject({ refused: { status: 400 } });
  });
  it('refuses a recap past the length the shop’s editor takes', () => {
    expect(readRecapChange({ words: 'a'.repeat(RECAP_WORDS_MAX + 1) })).toMatchObject({ refused: { status: 400 } });
  });
  it('saves without publishing unless publish is plainly true', () => {
    expect(readRecapChange({ words: ' Two oolongs and rain. ' })).toEqual({ words: 'Two oolongs and rain.', publish: false });
    expect(readRecapChange({ words: 'x', publish: 'yes' })).toEqual({ words: 'x', publish: false });
    expect(readRecapChange({ words: 'x', publish: true })).toEqual({ words: 'x', publish: true });
  });
});

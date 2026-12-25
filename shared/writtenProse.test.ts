import { describe, expect, it } from 'vitest';
import { normalizeProduct } from '../src/lib/adapters';
import { writtenProse } from './writtenProse';

describe('writtenProse', () => {
  it('treats a lone placeholder comment as nothing written', () => {
    expect(writtenProse('<!-- No lore yet -->\n')).toBe('');
    expect(writtenProse(null)).toBe('');
  });
  it('keeps real words exactly, also beside a comment', () => {
    expect(writtenProse('A copper stand.\n')).toBe('A copper stand.\n');
    expect(writtenProse('<!-- a --> A copper stand. <!-- b -->')).toBe('<!-- a --> A copper stand. <!-- b -->');
  });
  it('never reaches the shop from a public record', () => {
    expect(normalizeProduct({ id: 'x', type: 'Teaware', product_name: 'Cup', lore: '<!-- No lore yet -->' }).lore).toBe('');
  });
});

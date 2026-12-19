import { describe, expect, it } from 'vitest';
import { barTapScrollsOnly, frontOpenings, reopenFront } from './barFront';

describe('a bar word always opens its front page (Adrian, 2026-12-16)', () => {
  it('scrolls only on the front itself, with nothing narrowing it', () => {
    expect(barTapScrollsOnly('/shop', '/shop', '', false)).toBe(true);
  });

  it('opens the front from a tea, a filter or a sub-page', () => {
    expect(barTapScrollsOnly('/shop', '/shop/product/oolong-1', '', false)).toBe(false);
    expect(barTapScrollsOnly('/shop', '/shop', '?type=Oolong', false)).toBe(false);
    expect(barTapScrollsOnly('/shop', '/shop/product/oolong-1', '', true)).toBe(false);
    expect(barTapScrollsOnly('/read', '/read/lessons', '', false)).toBe(false);
    expect(barTapScrollsOnly('/tea-table', '/tea-table/piece/1', '', false)).toBe(false);
    expect(barTapScrollsOnly('/offerings', '/advise', '', false)).toBe(false);
  });

  it('gives the front a new key each time it is reopened', () => {
    const before = frontOpenings('/shop');
    reopenFront('/shop');
    expect(frontOpenings('/shop')).toBe(before + 1);
    reopenFront('/read');
    expect(frontOpenings('/shop')).toBe(before + 1);
  });
});

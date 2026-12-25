import { describe, expect, it } from 'vitest';
import type { Product } from '../../types';
import { DEFAULT_TEAWARE_VIEWS, DEFAULT_TEA_VIEWS, TEAWARE_COLUMN_DEFS, TEA_COLUMN_DEFS } from './config';
import { unknownAmount } from './CountFreshness';
import { isLow } from './phone/groupStock';
import { columnOnSide, kindGroup, onSide, viewOnSide } from './stockSides';

const ware = (over: Partial<Product> = {}) => ({ id: 'w', type: 'Teaware', productName: 'Copper Pot Holder', ...over }) as Product;

describe('Tea and Wares are one table with two sides', () => {
  it('turns a tea column into its teaware twin and back', () => {
    for (const [tea, piece] of [['type', 'teawareCategory'], ['originRegion', 'material'], ['stockGrams', 'quantityUnits'], ['form', 'capacityMl']]) {
      expect(columnOnSide(tea, 'teaware')).toBe(piece);
      expect(columnOnSide(piece, 'tea')).toBe(tea);
    }
    expect(columnOnSide('pricePerGramUSD', 'teaware')).toBe('pricePerGramUSD');
  });

  it('gives twins the same width, so the table does not move when he switches', () => {
    for (const def of TEAWARE_COLUMN_DEFS) {
      const twin = TEA_COLUMN_DEFS.find(tea => tea.key === columnOnSide(def.key, 'tea'));
      expect(twin, def.key).toBeDefined();
      expect(def.defaultWidth, def.key).toBe(twin?.defaultWidth);
    }
  });

  it('keeps the view he is in, and opens All when the other side has none', () => {
    expect(viewOnSide('NeedsWriting', 'teaware').filterType).toBe('NeedsWriting');
    expect(viewOnSide('Unverified', 'tea').filterType).toBe('Unverified');
    expect(viewOnSide('Untasted', 'teaware')).toBe(DEFAULT_TEAWARE_VIEWS[0]);
    expect(viewOnSide('nothing', 'tea')).toBe(DEFAULT_TEA_VIEWS[0]);
  });

  it('counts each side by itself', () => {
    expect(onSide(ware(), 'teaware')).toBe(true);
    expect(onSide(ware(), 'tea')).toBe(false);
    expect(onSide({ type: 'Oolong' }, 'tea')).toBe(true);
  });

  it('groups pieces by what they are, not all under Teaware', () => {
    expect(kindGroup(ware({ teawareCategory: 'pot' }))).toBe('Pots & Kettles');
    expect(kindGroup(ware({ teawareCategory: 'gaiwan' as never }))).toBe('Gaiwan');
    expect(kindGroup(ware())).toBe('');
  });

  it('reads an uncounted piece as unknown, a typed zero as zero, and never holds a piece to a limit in grams', () => {
    expect(unknownAmount(ware())).toBe(true);
    expect(unknownAmount(ware({ quantityUnits: 0, stockVerifiedAt: '2026-12-01' }))).toBe(false);
    expect(isLow(ware({ quantityUnits: 2, lowStockThreshold: 100 }))).toBe(false);
  });
});

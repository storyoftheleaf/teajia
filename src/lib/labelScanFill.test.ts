import { describe, expect, it } from 'vitest';
import { labelScanPatch, parseExtractResult } from './labelScanFill';
import { createEmptyEntry, type TeaCompassEntry } from '../components/TeaCompass/types';

describe('a scanned price tag keeps its money', () => {
  it('reads NT$, yuan and HK$ from the label into the shop\'s keys', () => {
    expect(parseExtractResult({ costAmount: 1800, costCurrency: 'TWD' }).currency).toBe('NT');
    expect(parseExtractResult({ costAmount: 380, costCurrency: 'CNY' }).currency).toBe('Yuan');
    expect(parseExtractResult({ costAmount: 500, costCurrency: 'HK$' }).currency).toBe('HKD');
  });
  it('says nothing about currency when the label had no price', () => {
    expect(parseExtractResult({ costCurrency: 'CNY' }).currency).toBeUndefined();
  });
});

describe('a package photo fills in a tea', () => {
  const blank = { ...createEmptyEntry('tea'), id: 'sample' } as TeaCompassEntry;
  const label = parseExtractResult({
    givenName: 'Lao Ban Zhang', chineseName: '老班章', type: 'Sheng', form: 'Cake', year: 2019, originRegion: 'Bulang Mountain',
    costAmount: 1200, costCurrency: 'CNY', quantityPurchased: 357, descriptors: ['ancient tree (古树)'],
  });

  it('writes every field that was empty and says what it read', () => {
    const { patch, read } = labelScanPatch(blank, label);
    expect(patch).toMatchObject({ name: 'Lao Ban Zhang', chineseName: '老班章', type: 'Sheng', form: 'Cake', year: 2019,
      originRegion: 'Bulang Mountain', priceAmount: 1200, priceCurrency: 'Yuan', pricePerUnitGrams: 357 });
    expect(patch.notes).toContain('ancient tree (古树)');
    expect(read).toContain('¥1200');
  });

  it('never replaces what a person wrote or chose', () => {
    const his = { ...blank, name: 'His name', year: 2018, priceAmount: 90, notes: 'His words' };
    const { patch } = labelScanPatch(his, label, new Set(['type'] as const));
    expect(patch).not.toHaveProperty('name');
    expect(patch).not.toHaveProperty('year');
    expect(patch).not.toHaveProperty('priceAmount');
    expect(patch).not.toHaveProperty('type');
    expect(patch.notes?.startsWith('His words\n')).toBe(true);
  });

  it('keeps a price without its money in the notes, never as a price', () => {
    const { patch } = labelScanPatch(blank, parseExtractResult({ costAmount: 300, costCurrency: 'UNK' }));
    expect(patch).not.toHaveProperty('priceAmount');
    expect(patch.notes).toBe('Price on the package: 300');
    expect(labelScanPatch({ ...blank, ...patch } as TeaCompassEntry, parseExtractResult({ costAmount: 300 })).patch).toEqual({});
  });

  it('keeps a typed zero, and reads a price with a comma whole', () => {
    expect(labelScanPatch({ ...blank, priceAmount: 0 }, label).patch).not.toHaveProperty('priceAmount');
    expect(parseExtractResult({ costAmount: '1,200' }).price).toBe(1200);
  });

  it('adds nothing the second time the same package is read', () => {
    const { patch } = labelScanPatch(blank, label);
    expect(labelScanPatch({ ...blank, ...patch } as TeaCompassEntry, label).patch).toEqual({});
  });
});

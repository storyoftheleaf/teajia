import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { InventoryItem } from '../../../types';
import { buildTeaAmountCells, TeaAmountList, type TeaAmountListProps } from './TeaAmountList';

vi.mock('../ShopCurrencyPicker', () => ({ ShopCurrencyPicker: () => <button>Currency control</button> }));

const props: TeaAmountListProps = {
  item: { id: 'amount-tea', category: 'tea', form: 'Loose' } as InventoryItem,
  pricePerGram: 0.15,
  maxGrams: 1000,
  formatPrice: (_, grams) => `quoted ${grams}`,
  formatPlainTotal: total => total.toFixed(2),
  formatRate: rate => ({ value: rate.toFixed(2), unit: '/g' }),
  onChoose: () => {},
  onCustom: () => {},
};

describe('shared tea amount list', () => {
  it('starts the catalogue without a chosen amount and keeps the product list captions and price roles', () => {
    const cells = buildTeaAmountCells(props);
    expect(cells.every(cell => !cell.active)).toBe(true);
    expect(cells.find(cell => cell.chooseGrams === 50)).toMatchObject({
      label: '50g', caption: 'a fortnight of it', sub: '9.50', subFull: 'quoted 50',
      rate: { value: '0.19', unit: '/g' },
    });
    const html = renderToStaticMarkup(<TeaAmountList {...props} variant="picker" inOrderLabel="2 × 50g" />);
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).not.toContain('your amount');
    expect(html).toContain('Other amount');
    expect(html).toContain('Quantity provides a lower price.');
    expect(html).toContain('2 × 50g of this already in your order');
    // Right after the bar's Add, the list asks whether another amount is wanted (Adrian, 2026-12-30).
    const added = renderToStaticMarkup(<TeaAmountList {...props} variant="picker" inOrderLabel="50g" justAdded />);
    expect(added).toContain('50g is in your order. Pick another amount to change it.');
    expect(added).not.toContain('of this already in your order');
    expect(html.match(/Currency control/g)).toHaveLength(1);
  });

  it('keeps product selections distinct from custom selection and delegates their actions', () => {
    const onChoose = vi.fn();
    const onCustom = vi.fn();
    const cells = buildTeaAmountCells({ ...props, selectedGrams: 50, onChoose, onCustom });
    expect(cells.filter(cell => cell.active).map(cell => cell.key)).toEqual(['50']);
    cells.find(cell => cell.chooseGrams === 100)!.onSelect();
    expect(onChoose).toHaveBeenCalledWith(100);
    expect(onCustom).not.toHaveBeenCalled();
    cells.find(cell => cell.key === 'custom')!.onSelect();
    expect(onCustom).toHaveBeenCalledOnce();
    const custom = buildTeaAmountCells({ ...props, selectedGrams: 70 }).find(cell => cell.active);
    expect(custom).toMatchObject({ key: 'custom', label: '70g', sub: '12.50' });
    expect(buildTeaAmountCells({ ...props, customMode: true }).some(cell => cell.active)).toBe(false);
  });

  it('retains the whole cake row without adding handling to its price', () => {
    const cells = buildTeaAmountCells({ ...props, item: { ...props.item, form: 'Cake', pieceWeightG: 357 } });
    expect(cells.find(cell => cell.key === 'whole-piece')).toMatchObject({
      label: 'The cake', caption: '357g, unbroken, keeps ageing',
      chooseGrams: 357, sub: '53.55', ariaLabel: 'One whole cake, 357 grams',
    });
  });

  it('retains one to four sealed units and the larger whole-unit option', () => {
    const cells = buildTeaAmountCells({ ...props, item: { ...props.item, form: 'Box', pieceWeightG: 100, soldInWholeUnits: true } });
    expect(cells.map(cell => cell.label)).toEqual(['One box', 'Two boxes', 'Three boxes', 'Four boxes', 'Other amount']);
    expect(cells[0]).toMatchObject({ sub: '15.00', caption: '100g, sealed' });
    expect(cells[1]).toMatchObject({ sub: '30.00', caption: '200g' });
    expect(cells.at(-1)?.caption).toBe('in whole boxes');
  });

  const oldPiece = (id: string, form: string, pieceWeightG: number, maxGrams: number, seller = false) => buildTeaAmountCells({
    ...props, maxGrams, seller, item: { ...props.item, id, form, pieceWeightG } as InventoryItem,
  });
  const pieces = (cells: ReturnType<typeof oldPiece>) => cells.filter(cell => /brick|cake/i.test(cell.label))
    .map(cell => [cell.label, cell.chooseGrams, cell.caption]);

  it('sells a really old brick by its parts, each with its own price and approximate weight, and no price a gram', () => {
    const cells = oldPiece('262a3bcf-51b7-4e50-bac0-2f003e2d93c8', 'Brick', 240, 575);
    expect(cells.map(cell => [cell.label, cell.chooseGrams, cell.caption, cell.sub])).toEqual([
      ['Eighth brick', 30, 'about 30g', '6.50'],
      ['Quarter brick', 60, 'about 60g', '11.00'],
      ['Half brick', 120, 'about 120g', '20.00'],
      ['Whole brick', 240, 'about 240g, unbroken, keeps ageing', '36.00'],
      ['Other amount', undefined, 'any weight', ''],
    ]);
    expect(cells.some(cell => cell.rate || cell.perGram)).toBe(false);
  });

  it('leaves out the parts the shop no longer has, and any too small to sell', () => {
    expect(pieces(oldPiece('e4531569-2424-48ec-8e24-3bca2550c661', 'Cake', 300, 250)).map(([label, grams]) => [label, grams]))
      .toEqual([['Eighth cake', 37], ['Quarter cake', 75], ['Half cake', 150]]);
    expect(pieces(oldPiece('2a818fa4-8a3c-4dd2-baa3-f04795b0fc18', 'Cake', 60, 300)).map(([label]) => label))
      .toEqual(['Quarter cake', 'Half cake', 'Whole cake']);
  });

  it('keeps the gram sizes beside the parts for the seller, and gives a newer brick no parts', () => {
    const seller = oldPiece('262a3bcf-51b7-4e50-bac0-2f003e2d93c8', 'Brick', 240, 575, true);
    expect(pieces(seller).map(([label]) => label)).toEqual(['Eighth brick', 'Quarter brick', 'Half brick', 'Whole brick', 'Two bricks']);
    expect(seller.some(cell => cell.chooseGrams === 50)).toBe(true);
    const newer = oldPiece('a-2009-brick', 'Brick', 250, 1500);
    expect(pieces(newer).map(([label]) => label)).toEqual(['The brick']);
    expect(newer.find(cell => cell.chooseGrams === 50)?.rate).toBeDefined();
  });
});

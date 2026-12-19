// Every invoice line reads on the buyer's pay link in the unit it was written
// in. A piece written by name with no stock record (a tray, a teapot sold
// once) keeps its unit on the invoice line, not on a product, so the pay link
// must read the line's own unit: Tatiana's tray (TJB-00010) and Alex's
// teaware (TJB-00013) read as "1g" of tea while it read only the product.
import { describe, expect, it } from 'vitest';
import { loadPayLinkTeaLines } from '../src/publicLinkTea';

function stubDb(rows: Array<Record<string, unknown>>) {
  return {
    prepare: () => ({ bind: () => ({ all: async () => ({ results: rows }) }) }),
  } as unknown as D1Database;
}

const tea = { product_id: 'p1', quantity: 75, price_at_sale: 0.74, custom_name: null, quantity_unit: 'g', type: 'Shou Puer', product_name: 'Ginseng Puer' };
const tray = { product_id: null, quantity: 1, price_at_sale: 50, custom_name: 'Tea tray and bamboo stick', quantity_unit: 'unit', type: null, product_name: null };
const cups = { product_id: null, quantity: 2, price_at_sale: 12, custom_name: 'Cups', quantity_unit: 'unit', type: null, product_name: null };
const pot = { product_id: 'p2', quantity: 1, price_at_sale: 200, custom_name: null, quantity_unit: null, type: 'Teaware', product_name: 'Teapot' };
const oldTea = { product_id: 'p3', quantity: 100, price_at_sale: 0.27, custom_name: null, quantity_unit: null, type: 'Shou Puer', product_name: 'Y562' };

describe('pay link line units', () => {
  it('reads each line in the unit it was written in', async () => {
    const lines = await loadPayLinkTeaLines({ DB: stubDb([tea, tray, cups, pot, oldTea]) } as never, 'inv', 'shop');
    expect(lines.map(line => [line.name, line.quantity, line.unit, line.line_total_usd])).toEqual([
      ['Ginseng Puer', 75, 'g', 55.5],
      ['Tea tray and bamboo stick', 1, 'piece', 50],
      ['Cups', 2, 'piece', 24],
      ['Teapot', 1, 'piece', 200],
      ['Y562', 100, 'g', 27],
    ]);
  });

  it('files a named piece with the teaware, never as a tea', async () => {
    const [line] = await loadPayLinkTeaLines({ DB: stubDb([tray]) } as never, 'inv', 'shop');
    expect(line.type).toBe('Teaware');
  });
});

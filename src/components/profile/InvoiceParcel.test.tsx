import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/api', () => ({ api: { people: { sayOnPayLink: vi.fn() } } }));

import type { InventoryItem } from '../../types';
import { InvoiceParcel, parcelTeas, type InvoiceParcelProps } from './InvoiceParcel';
import { stampDay } from '../../lib/serverStamp';

const row = (id: string, quantity: number, shop: Partial<InventoryItem> | null = {}, line: object = {}) => ({
  id: `${id}-${quantity}`,
  line: { product_id: id, name: id, quantity, unit: 'g', type: 'Oolong', image_url: null, line_total_usd: 1, ...line },
  shop: shop ? { id, name: id, category: 'tea', price_per_gram: '0.5', stock_g: 500, ...shop } : undefined,
}) as unknown as InvoiceParcelProps['rows'][number];

const render = (rows: InvoiceParcelProps['rows'], invoice: object = {}) => renderToStaticMarkup(
  <InvoiceParcel slug="kenji" token="t" buyer="Mara" seller="Kenji" rows={rows} formatPrice={usd => `$${usd.toFixed(2)}`}
    onOpen={() => {}} onTaste={() => {}} onReceipt={() => {}} onChanged={() => {}}
    invoice={{ invoice_number: 'TJB-1', shop_name: 'Kenji Tea', sent: { at: '2026-12-10 05:00:00', tracking_number: 'EX1' }, paid_at: '2026-12-08', received_at: null, words: {}, contact: { whatsapp: '+62812000000', email: null }, ...invoice } as unknown as InvoiceParcelProps['invoice']} />,
);

describe('a sent order on its own link', () => {
  it('adds up two packs of a tea and prices the same amount as the shop does today', () => {
    const [tea] = parcelTeas([row('Rou Gui', 50), row('Rou Gui', 100)]);
    expect(tea).toMatchObject({ quantity: 150, sold: true, gone: false });
    expect(tea.againUsd).toBeGreaterThan(0);
  });

  it('gives no price for a tea that is gone, short, unlisted or a pot', () => {
    expect(parcelTeas([row('a', 50, { stock_g: 0 })])[0]).toMatchObject({ gone: true, sold: false, againUsd: null });
    expect(parcelTeas([row('b', 100, { stock_g: 60 })])[0]).toMatchObject({ gone: false, sold: true, againUsd: null });
    expect(parcelTeas([row('p', 50, { ordersPaused: true })])[0]).toMatchObject({ gone: false, sold: false, againUsd: null });
    expect(parcelTeas([row('c', 50, null)])[0]).toMatchObject({ gone: false, sold: false, againUsd: null });
    expect(parcelTeas([row('d', 1, null, { unit: 'piece', type: 'Teaware' })])[0]).toMatchObject({ gone: false, againUsd: null });
  });

  it('totals only when every tea asked for has a price', () => {
    expect(render([row('a', 50), row('b', 50)])).toContain('parcel-again-total');
    expect(render([row('a', 50), row('b', 50, null)])).not.toContain('parcel-again-total');
    expect(render([row('a', 50), row('b', 50, { stock_g: 0 })])).toContain('None left');
  });

  it('asks whether it arrived until they say so, and shows their words back', () => {
    const before = render([row('a', 50)]);
    expect(before).toContain('One tea for Mara');
    expect(before).toContain('It arrived');
    expect(before).toContain('EX1');
    const after = render([row('a', 50)], { received_at: '2026-12-20T05:00:00Z', words: { a: 'Plum' } });
    expect(after).not.toContain('It arrived');
    expect(after).toContain('Kenji has this.');
  });

  it('offers no reorder message with no way to reach the shop', () => {
    expect(render([row('a', 50)], { contact: { whatsapp: null, email: null } })).not.toContain('Ask for it again');
  });

  it('reads a plain day as that day', () => {
    expect(stampDay('2026-12-08', { year: false })).toBe('Dec 8');
    expect(stampDay('rubbish')).toBe('');
    expect(stampDay(null)).toBe('');
  });
});

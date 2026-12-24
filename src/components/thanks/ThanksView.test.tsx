// The thank-you a whole table opens (Adrian, 2026-12-24): buy first, taste if
// it is already at home, three quick amounts and then any.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { InventoryItem } from '../../types';
import type { ThanksPageData } from '../../lib/tableThanks';
import { quickAmounts } from '../shop/TeaAmountTiles';
import { teaLine } from './ThanksTeaPath';
import { thanksDay, ThanksView, type ThanksActions } from './ThanksView';

const page: ThanksPageData = {
  title: 'Liu bao after rain', date: '2026-12-20T03:00:00Z', timezone: 'Asia/Makassar', note: 'Thank you for the quiet.', from: 'Adrian',
  teas: [{ kind: 'name', id: 'n1', name: 'The jasmine', by: 'Ketut Dewi' }], photos: [], reading: null, playlist_url: null, thanks_ref: null,
};
const actions = (over: Partial<ThanksActions> = {}): ThanksActions => ({
  code: 'c0de', guest: undefined, signedIn: false, onGuest: () => undefined, onKeep: () => undefined, keeping: false, keepFailed: false, ...over,
});
const render = (data: ThanksPageData, act?: ThanksActions) => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter><ThanksView page={data} actions={act} /></MemoryRouter></QueryClientProvider>,
);
const tea = (stock: number) => ({ id: 't', name: 'Liu Bao', category: 'tea', price_per_gram: '0.5', stock_g: stock } as unknown as InventoryItem);

describe('the amounts offered first', () => {
  it('are 25, 50 and 100g, and what there is when less is left', () => {
    expect(quickAmounts(tea(900)).map(option => option.grams)).toEqual([25, 50, 100]);
    expect(quickAmounts(tea(60)).map(option => option.grams)).toEqual([25, 50, 60]);
    expect(quickAmounts(tea(0))).toEqual([]);
  });
});

describe('the page', () => {
  it('reads as a letter first: the day where the table was, the words, a first name', () => {
    expect(thanksDay('2026-12-20T18:00:00Z', 'Asia/Makassar')).toBe('Monday 21 December');
    const html = render(page, actions());
    expect(html).toContain('Thank you for the quiet.');
    expect(html).toContain('Ketut brought it');
    expect(html).not.toContain('Ketut Dewi');
    expect(html.indexOf('Would you come again?')).toBeLessThan(html.indexOf('This is yours now'));
  });

  it('offers the account signed out, keeping signed in, and their tables once kept', () => {
    const out = render(page, actions());
    expect(out).toContain('Continue with Google');
    expect(out).toContain(encodeURIComponent('/thanks/c0de?keep=1'));
    expect(render(page, actions({ signedIn: true }))).toContain('Keep this table');
    expect(render(page, actions({ signedIn: true, guest: { guest: 'g', name: 'Lin', come_again: true, kept: true, photos: [] } }))).toContain('/account/sits');
  });

  it('gives the host reading it over no way in or out', () => {
    expect(render(page)).not.toContain('href=');
  });

  it('names the order the teas were drunk', () => {
    expect(teaLine({ kind: 'name', name: 'x' } as never, 1)).toBe('The second tea we drank');
  });
});

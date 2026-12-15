// Selling is a door on a tea (Adrian, 2026-12-15): a brought tea shows its
// name and the question; an offered one its price; guests see who brought it
// and ask the pourer by name.
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PouringTeas, offerWords } from './PouringTeas';
import { AskAboutTea } from '../../sessions/SessionTeaRow';

const pouring = {
  id: 'p1', whatsapp: null, title: 'Winter teas', slug: 's', event_date: '2026-12-20T07:00:00.000Z', timezone: 'Asia/Makassar',
  area: null, arrive_from: '15:00', arrive_until: '18:00', host: 'Mei',
  teas: [
    { id: 't1', name: 'Old Tree Shou', cellar_item_id: null, offered: false, price_amount: null, price_currency: null, price_grams: null },
    { id: 't2', name: 'Rock Oolong', cellar_item_id: null, offered: true, price_amount: 300000, price_currency: 'IDR', price_grams: 50 },
  ],
};

describe('the teas a pourer brings', () => {
  it('asks only on the tea, and shows an offered price', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}><PouringTeas pouring={pouring} /></QueryClientProvider>,
    );
    expect(html).toContain('Old Tree Shou');
    expect(html).toContain('Would you like guests to be able to buy this?');
    expect(html).toContain('Guests of this gathering can ask you for it');
    expect(offerWords(pouring.teas[1])).toMatch(/300,000 for 50 g/);
    expect(offerWords(pouring.teas[0])).toBeNull();
  });

  it('a guest asks the pourer by name, with the price', () => {
    const html = renderToStaticMarkup(<MemoryRouter><AskAboutTea name="Rock Oolong" ask="628123456789" by="Sam Lee" price={{ amount: 300000, currency: 'IDR', grams: 50 }} /></MemoryRouter>);
    expect(html).toContain('Ask Sam');
    expect(html).toMatch(/300,000 · 50 g/);
    expect(renderToStaticMarkup(<AskAboutTea name="X" ask="628123456789" />)).toContain('Ask about this tea');
  });
});

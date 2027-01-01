import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { OwnerSeller } from '../../lib/sellerPageApi';
import { SellersView } from './SellersView';

const LEAFROOM: OwnerSeller = {
  seller: 'leafroom', name: 'Leafroom', stage: 'choosing', paused: false, shop: 'leafroom.example', share_percent: null, share_agreed: null,
  ships_only_to: null, link: 'https://www.teajia.com/sell/abc', last_read: '2026-11-10 10:00:00', trouble: null,
};
const show = (sellers: OwnerSeller[]) => {
  const client = new QueryClient();
  client.setQueryData(['owner-sellers'], sellers);
  return renderToStaticMarkup(<QueryClientProvider client={client}><SellersView /></QueryClientProvider>);
};

it('says a new seller stays hidden, before anyone is invited', () => {
  const html = show([]);
  expect(html).toContain('Make their link');
  expect(html).toContain('hidden until you open them');
});

it('shows where each seller stands and where they ship', () => {
  const html = show([LEAFROOM, { ...LEAFROOM, seller: 'hillside', name: 'Hillside', stage: 'open', ships_only_to: ['US'], trouble: 'Their shop did not answer.' }]);
  expect(html).toContain('Hidden · choosing their teas');
  expect(html).toContain('leafroom.example · ships wherever their shop does');
  expect(html).toContain('ships only to the United States');
  expect(html).toContain('Their shop did not answer.');
  expect(html).toContain('Copy their private link');
  expect(html).toContain('href="https://www.teajia.com/sell/abc"');
  expect(show([{ ...LEAFROOM, last_read: null }])).toContain('Hidden · their teas are coming in');
});

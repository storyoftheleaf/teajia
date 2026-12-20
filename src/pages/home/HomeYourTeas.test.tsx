import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../../context/InventoryContext', () => ({ useInventory: () => ({ inventory: [] }) }));

import { HomeYourTeas } from './HomeWelcomeBack';
import { useAppStore, type AuthUser } from '../../lib/store';
import { MY_SEATS_KEY, type MySeat } from '../../lib/mySeatsTypes';
import type { BoughtTea } from '../../lib/myBoughtTeas';

const seat = (id: string, title: string, date: string): MySeat => ({
  id, status: 'confirmed', attended: false, title, slug: `table-${id}`, event_date: date,
  timezone: 'Asia/Taipei', area: null, photo: null, host: 'Mei',
});

const bought: BoughtTea = {
  product_id: 'p1', account_id: 'a', quantity: 50, last_quantity: 50, unit: 'g',
  last_bought_at: '2026-11-12 10:00:00', invoice_numbers: ['TJB-00009'],
  tea: { product_id: 'p1', name: 'Old Bush Shui Xian' } as BoughtTea['tea'],
};

function render(seed: { seats?: MySeat[]; teas?: BoughtTea[] }) {
  const client = new QueryClient();
  client.setQueryData(MY_SEATS_KEY, { next: seed.seats ?? [], past: [] });
  client.setQueryData(['me', 'bought-teas', 'guest-fixture', 'a'], seed.teas ?? []);
  client.setQueryData(['me', 'orders'], { orders: [] });
  return renderToStaticMarkup(<QueryClientProvider client={client}><MemoryRouter><HomeYourTeas /></MemoryRouter></QueryClientProvider>);
}

// A server render reads the store's initial state, so both are set.
function setAuthUser(authUser: AuthUser | null) {
  const state = { authUser, activeUserId: authUser ? 'guest-fixture' : null, activeAccountId: authUser ? 'a' : null };
  useAppStore.setState(state);
  Object.assign(useAppStore.getInitialState(), state);
}
const signIn = () => setAuthUser({ email: 'g@example.com', username: null, name: 'G', role: 'customer' });

afterEach(() => { setAuthUser(null); });

it('shows the next held seat, its title linking to the table and its day, when there are no teas', () => {
  signIn();
  const html = render({ seats: [seat('a', 'Autumn oolongs', '2026-12-06T07:00:00Z'), seat('b', 'Later table', '2026-12-20T07:00:00Z')] });
  expect(html).toContain('data-testid="home-next-seat"');
  expect(html).toContain('href="/event/table-a"');
  expect(html).toContain('Autumn oolongs');
  expect(html).toContain('Sun 6 Dec');
  expect(html).not.toContain('Later table');
});

it('puts the seat under the teas when both are there', () => {
  signIn();
  const html = render({ seats: [seat('a', 'Autumn oolongs', '2026-12-06T07:00:00Z')], teas: [bought] });
  expect(html.indexOf('Old Bush Shui Xian')).toBeGreaterThan(-1);
  expect(html.indexOf('Autumn oolongs')).toBeGreaterThan(html.indexOf('Old Bush Shui Xian'));
});

it('shows nothing for a seat-less person with no teas, and nothing signed out', () => {
  signIn();
  expect(render({})).toBe('');
  setAuthUser(null);
  expect(render({ seats: [seat('a', 'Autumn oolongs', '2026-12-06T07:00:00Z')] })).toBe('');
});

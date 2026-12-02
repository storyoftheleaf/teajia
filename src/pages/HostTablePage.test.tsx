import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';

vi.mock('../lib/fewHosts', () => ({ fewHostsOpen: () => true }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: null, isSessionReady: true }) }));
vi.mock('../lib/api', async importOriginal => ({ ...(await importOriginal<typeof import('../lib/api')>()), hasToken: () => false }));

import HostTablePage from './HostTablePage';

const render = (path: string) => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[path]}><HostTablePage /></MemoryRouter>
  </QueryClientProvider>,
);

it('explains hosting to a signed-out visitor before any sign-in', () => {
  const html = render('/account/host');
  expect(html).toContain('data-testid="hosting-welcome"');
  expect(html).toContain('Host a table');
  expect(html).toMatch(/Invite your guests/);
  expect(html).toMatch(/recap/);
  expect(html).toContain('Hosting is free, and your record is yours to keep.');
  expect(html).not.toContain('—');
});

it('ends with one action, sign in or create an account, coming back to the host page', () => {
  const html = render('/account/host');
  const links = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(m => [m[1], m[2]]);
  expect(links).toEqual([['/signin?returnTo=%2Faccount%2Fhost', 'Sign in or create an account']]);
});

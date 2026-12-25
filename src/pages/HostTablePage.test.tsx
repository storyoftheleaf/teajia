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

it('walks a signed-out visitor through what Teajia does, in photographs, before any sign-in', () => {
  const html = render('/account/host');
  expect(html).toContain('data-testid="hosting-welcome"');
  expect(html).toContain('<h1>Host a table</h1>');
  expect(html).toContain('Send one link.');
  expect(html).toContain('Then the same table again.');
  expect(html.match(/<img /g)).toHaveLength(9);
  expect(html).not.toContain('—');
});

it('says nothing about how to host, pour or brew', () => {
  expect(render('/account/host')).not.toMatch(/brew|steep|rinse|pour for|boil|°/i);
});

it('offers only what a person with no table can do: set one, by sign-in, landing on the card', () => {
  const html = render('/account/host');
  const links = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(m => [m[1], m[2]]);
  const set = ['/signin?returnTo=%2Faccount%2Fhost%3Fset%3D1', 'Set your table'];
  expect(links).toEqual([set, set, set]);
});

it('keeps the tea space someone came to host at through sign-in', () => {
  expect(render('/account/host?space=s1')).toContain('/signin?returnTo=%2Faccount%2Fhost%3Fspace%3Ds1');
});

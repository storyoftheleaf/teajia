import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/api', () => ({ hasToken: () => true, api: { tables: { list: async () => ({ tables: [] }) } } }));
const { HostTableBar } = await import('./HostTableBar');

const render = (slug: string, ended: boolean) => {
  const client = new QueryClient();
  client.setQueryData(['host-tables-mine'], { tables: [{ id: 't1', slug: 'the-return' }] });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}><MemoryRouter><HostTableBar slug={slug} ended={ended} /></MemoryRouter></QueryClientProvider>,
  );
};

describe('the host on their own table page', () => {
  it('after the table, opens who came with the thank-yous and the teas poured', () => {
    const html = render('the-return', true);
    expect(html).toContain('href="/account/host/t1?part=after"');
    expect(html).toContain('href="/account/host/t1?part=teas"');
    expect(html).toContain('Who came and thank-yous');
  });
  it('shows nothing on a table that is not theirs', () => {
    expect(render('someone-else', true)).toBe('');
  });
});

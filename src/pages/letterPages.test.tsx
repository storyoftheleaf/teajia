import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { ClientProposal } from '../lib/proposalApi';
import type { PublicTeaSpace } from '../lib/teaHousesApi';
import ProposalPage, { priceWords, titleParts } from './ProposalPage';
import TeaSpacePage from './teaHouses/TeaSpacePage';

const render = (path: string, route: string, page: ReactNode, key: unknown[], data: unknown) => {
  const client = new QueryClient();
  client.setQueryData(key, data);
  return renderToStaticMarkup(
    <HelmetProvider><QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>
      <Routes><Route path={route} element={page} /></Routes>
    </MemoryRouter></QueryClientProvider></HelmetProvider>,
  );
};

const bare: ClientProposal = {
  client_name: 'Mara', title: 'A courtyard in Fremantle', talked_on: null, cover: null, heard: [], purpose: null, kept: [],
  brings: [], steps: [], after: [], price: null, whatsapp: null, like: null,
};
const proposal = (data: ClientProposal | null) => render('/proposal/x', '/proposal/:token', <ProposalPage />, ['proposal', 'x'], data);

describe('a client’s proposal', () => {
  it('shows only the parts the talk held, and never a price nobody said', () => {
    const html = proposal(bare);
    expect(html).toContain('For Mara · from Teajia');
    for (const part of ['What we heard', 'What the space is for', 'What Teajia brings', 'How it unfolds', 'After the opening', 'The price']) {
      expect(html).not.toContain(part);
    }
    // With no number to answer on, both answers still lead somewhere.
    expect(html.match(/href="\/advise"/g)).toHaveLength(2);
  });

  it('keeps a price of zero, and answers on the shop’s WhatsApp', () => {
    const html = proposal({ ...bare, price: { amount: 0, currency: 'AUD', covers: 'The first visit.' }, whatsapp: '61400000000' });
    expect(html).toContain('A$0');
    expect(html).toContain('https://wa.me/61400000000?text=Yes%20to%20A%20courtyard%20in%20Fremantle.');
  });

  it('says so when the link is closed', () => {
    expect(proposal(null)).toContain('This link is no longer open');
  });

  it('writes a price in its own currency, and sets a title in two only where it divides', () => {
    expect(priceWords({ amount: 1250.5, currency: 'USD', covers: null })).toBe('$1,250.50');
    expect(priceWords({ amount: 800, currency: 'Yuan', covers: null })).toBe('CN¥800');
    expect(titleParts('A room for tea in the hills')).toEqual({ title: 'A room for tea', italic: 'in the hills' });
    expect(titleParts('The garden room')).toEqual({ title: 'The garden room' });
  });
});

describe('a space Teajia set up', () => {
  const space: PublicTeaSpace = {
    id: 's', name: 'Hall Tea Temple', area: 'An island', line: 'By the sea.', room: 'Old wood.', table: null, pour: null,
    photos: ['/photos/tea-spaces/hall-arch.webp'], keeper: 'Hall', keeper_links: ['https://hall.example/'], served_by: null,
  };
  const page = (data: PublicTeaSpace) => render('/tea-houses/space/s', '/tea-houses/space/:id', <TeaSpacePage />, ['tea-space', 's'], { space: data });
  const letter: PublicTeaSpace['letter'] = [
    { kind: 'photo', shape: 'cover', photo: '/photos/tea-spaces/hall-dusk.webp', heading: null, line: null },
    { kind: 'words', kicker: 'The challenge', lead: 'To look after everyone.', text: null },
  ];

  it('reads as its letter, whose space it is, and the way to one of your own', () => {
    const html = page({ ...space, letter });
    expect(html).toContain('Hall <em class="tsb-gi">Tea Temple</em>');
    expect(html.match(/<img[^>]*hall-dusk\.webp/g)).toHaveLength(1);
    expect(html).toContain('To look after everyone.');
    expect(html).toContain('hall.example');
    expect(html).toMatch(/href="\/advise"[^>]*>Start a conversation/);
    expect(html).not.toContain('Old wood.');
  });

  it('keeps today’s page until it has a letter, and for a space with a host', () => {
    expect(page(space)).toContain('Old wood.');
    expect(page({ ...space, keeper: null, letter })).toContain('Old wood.');
  });
});

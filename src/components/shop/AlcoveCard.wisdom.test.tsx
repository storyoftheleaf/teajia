import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IsRestoringProvider, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { StoryProvider } from '../../context/StoryContext';
import { PILOT_FIXTURE_CLAIMS } from '../../pages/preview/wisdomPilot/fixtureClaims';
import { PILOT_FIXTURES } from '../../pages/preview/wisdomPilot/fixtureProducts';
import type { InventoryItem } from '../../types';
import { listingFactsFromInventoryItem } from '../../wisdom/reference/listingFacts';
import { resolveListingPassages } from '../../wisdom/reference/listingPassages';
import { GENERATED_TEA_REFERENCE_REGISTRY } from '../../wisdom/reference/generatedPages';
import { GENERATED_CLAIMS } from '../../wisdom/reference/generatedClaims';
import { teaFacts, teaRegionFields } from './productDetailFields';
import type { TeaReferenceCatalogue } from '../../wisdom/reference/types';
import { ProductDetailPageContext, mayAddPhotograph } from './ProductDetailLayout';
import { ProductDetailContent } from './AlcoveCard';
import { WisdomListingProvider, useWisdomListing } from './alcove/AlcoveWisdomPassages';


function renderPage(
  item: InventoryItem,
  context?: ReturnType<typeof useWisdomListing>,
  withSelection = false,
  client = new QueryClient(),
) {
  const content = <ProductDetailPageContext.Provider value={{ shopHref: '/shop', cartItemCount: 0,
    selectedBy: withSelection ? [{ slug: 'selector', display_name: 'Shop selector', business_name: null, why: null }] : [] }}>
    <ProductDetailContent item={item} />
  </ProductDetailPageContext.Provider>;
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/shop/product/naka-gushu?store=bali']}>
      <QueryClientProvider client={client}>
        <IsRestoringProvider value={true}>
          <StoryProvider>
            {context ? <WisdomListingProvider value={context}>{content}</WisdomListingProvider> : content}
          </StoryProvider>
        </IsRestoringProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const nakaWithoutApprovedEntry = { ...PILOT_FIXTURES.naka.item, id: 'naka-listing-without-approved-entry' };

describe('Wisdom in the shared product page', () => {
  it('uses only the public registry by default and asks a stranger for no picture', () => {
    const markup = renderPage(nakaWithoutApprovedEntry);
    // Only someone who has the tea (bought it, photographed it, or owns the shop) is offered "Add picture".
    expect(markup).not.toContain('Add picture');
    const expected = resolveListingPassages(listingFactsFromInventoryItem(nakaWithoutApprovedEntry),
      GENERATED_CLAIMS, GENERATED_TEA_REFERENCE_REGISTRY.pages);
    const ids = [...markup.matchAll(/data-claim-id="([^"]+)"/g)].map(match => match[1]);
    expect(ids).toEqual([...expected.passages.map(passage => passage.claim.claimId),
      ...expected.styleReferences.map(claim => claim.claimId)]);
    expect(GENERATED_CLAIMS.every(claim => claim.reviewState === 'approved' && !claim.withdrawn)).toBe(true);
  });

  it('offers "Add picture" only to someone who has the tea: a buyer, someone with a photograph on it, or the shop', () => {
    const stranger = { signedIn: true, shopOwner: false, bought: false, ownPhotograph: false };
    expect(mayAddPhotograph(stranger)).toBe(false);
    expect(mayAddPhotograph({ ...stranger, bought: true })).toBe(true);
    expect(mayAddPhotograph({ ...stranger, ownPhotograph: true })).toBe(true);
    expect(mayAddPhotograph({ ...stranger, shopOwner: true })).toBe(true);
    expect(mayAddPhotograph({ ...stranger, signedIn: false, bought: true })).toBe(false);
  });

  it('shows Inward’s recorded opening without the retired lot history', () => {
    const id = '82124f03-a6a6-4a40-8a5b-cf1fc715ce8c';
    const opening = 'The handwritten label reads “Liu Pao”, another spelling of Liu Bao.';
    const markup = renderPage({
      id, slug: 'inward', category: 'tea', type: 'Liu Bao', form: 'Loose',
      name: 'Inward', variant: 'Liu Bao', year: '', origin: '',
      description: opening, tags: [], image: '', cost_price: '', stock_g: 0, ordersPaused: true,
    });
    // The line links what it names (Liu Bao), so read it as text.
    expect(markup.replace(/<[^>]+>/g, '')).toContain(opening);
    expect(markup).not.toContain('data-composed-entry="' + id + '"');
    expect(markup).not.toMatch(/Cangwu|1980/);
    expect(markup).toContain('Ordering is paused while we count this tea.');
    expect(markup).not.toContain('data-page-order');
  });

  it('shows the approved Naka wording with what lies deeper closed under it, never leaving the tea', () => {
    const markup = renderPage(PILOT_FIXTURES.naka.item);
    expect(markup).toContain('data-composed-entry="' + PILOT_FIXTURES.naka.item.id + '"');
    expect(markup).toContain('Naka is a Lahu village in Mengsong, in Menghai County in Xishuangbanna');
    expect(markup).not.toContain('href="/wisdom/region/menghai-county"');
    // Adrian, 2026-12-15: nothing deeper opens by itself; the why sits closed under its paragraph.
    expect(markup).toMatch(/data-claim-id="gushu:age-and-plantation-why"><button type="button" class="tea-opener__chip" aria-expanded="false"/);
    expect(markup).not.toMatch(/role="button"[^>]*aria-expanded/);
  });

  it('keeps the 1993 vintage on the linked Y562 lot and withholds history until public visibility is known', () => {
    const item: InventoryItem = { ...PILOT_FIXTURES['type-only'].item, id: 'cb7efd7b-9da6-4dc8-be76-3c7e69bdb02e',
      name: 'Y562', variant: 'Y562 (Jixing) Black Box', year: '1993', type: 'Shou', origin: 'Yunnan, China' };
    const markup = renderPage(item);
    expect(markup).toMatch(/>Vintage<\/dt><dd[^>]*>1993</);
    expect(markup).toContain('data-claim-id="shou:wet-piling"');
    expect(markup).not.toContain('/wisdom/named/y562');
    const facts = listingFactsFromInventoryItem(item);
    const history = resolveListingPassages(facts, GENERATED_CLAIMS, GENERATED_TEA_REFERENCE_REGISTRY.pages).passages;
    expect(history.map(p => p.claim.sectionKey)).toEqual(['little-black-box', 'export-trade', 'designers', 'original-blend', 'definition', 'wet-piling']);
    expect(history.slice(0, -1).every(p => p.claim.text && !p.claim.text.includes('1993'))).toBe(true);

    const client = new QueryClient();
    client.setQueryData(['wisdom-public-state', 'named_tea', 'y562'], { is_public: true });
    const publicMarkup = renderPage(item, undefined, false, client);
    expect(publicMarkup).toContain('data-composed-entry="' + item.id + '"');
    expect(publicMarkup).toContain('Jixing is the brand mark on its front, a tiger coming downhill');
    expect(publicMarkup).toContain('This tea is from 1993, twenty years after 1973');
    // Marked terms read as plain words; what lies deeper sits in closed chips under the paragraph.
    expect(publicMarkup).toContain('data-entry-layer="named"');
  });

  it.each(['Shou Puer', 'Shou'])('matches a process from the Stock type %s and a place from corroborated origin', type => {
    const markup = renderPage({ ...nakaWithoutApprovedEntry, type }, { claims: PILOT_FIXTURE_CLAIMS });
    expect(markup).toContain('data-claim-id="menghai-county:mengsong-naka"');
    expect(markup).toContain('data-claim-id="shou:wet-piling"');
    expect(markup).toContain('?store=bali#wisdom-passage-shou-wet-piling');
    expect(markup).not.toContain('data-claim-id="gong-ting:definition"');
    expect(markup).not.toContain('data-wisdom-style-references');
  });

  it('orders a sparse page from its recorded introduction to its sourced story without presenting legacy tags as taste', () => {
    const markup = renderPage({ ...nakaWithoutApprovedEntry, tags: ['Unsupported legacy taste'], form: 'Cake',
      description: 'A tea cake from Mengsong.', tasting: { flavor: ['unverified-descriptor'] } }, { claims: PILOT_FIXTURE_CLAIMS });
    // The box line is built from records; the description opens About this tea.
    const locators = ['data-testid="tea-facts"', 'Your tea actions', 'data-page-order', 'A tea cake from Mengsong.', 'data-wisdom-passages'];
    const positions = locators.map(text => markup.indexOf(text));
    expect(positions.every(position => position !== -1)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(markup).not.toMatch(/Unsupported legacy taste|unverified-descriptor|aria-label="Taste"/i);
  });

  it('carries the mark and the style in the facts box as links, and never who made it', () => {
    const item = { ...PILOT_FIXTURES.naka.item, name: '2005 Menghai 7572 Ripe Cake', variant: '2005 Menghai 7572 Ripe Cake' };
    const facts = teaFacts(item, null, teaRegionFields(item), null);
    expect(facts.find(fact => fact.label === 'Mark')).toMatchObject({ value: '7572', to: '/wisdom/mark/7572' });
    expect(facts.some(fact => fact.label === 'Made by' || String(fact.to ?? '').startsWith('/wisdom/producer/'))).toBe(false);
    const mandarin = { ...PILOT_FIXTURES.naka.item, name: 'Xiao Qing Gan mandarin puerh', variant: 'Xiao Qing Gan mandarin puerh' };
    expect(teaFacts(mandarin, null, teaRegionFields(mandarin), null).find(fact => fact.label === 'Style')?.to).toMatch(/^\/wisdom\/style\//);
  });

  it('links the registered tea family independently of the verified region', () => {
    const item = PILOT_FIXTURES.naka.item;
    const catalogue: TeaReferenceCatalogue = {
      families: [{ id: 'puer', name: 'Pu’er', facts: [], productIds: [item.id] }],
      types: [{ id: 'shou', name: 'Ripe pu’er', familyId: 'puer', facts: [], productIds: [item.id] }],
      origins: [{ id: 'menghai-county', name: 'Menghai County', level: 'major_region', facts: [], productIds: [item.id] }],
      sources: [], pages: [],
    };
    const facts = teaFacts(item, catalogue, teaRegionFields(item), 'bali');
    expect(facts.find(fact => fact.label === 'Tea family')).toMatchObject({ value: 'Pu’er', to: '/wisdom/family/puer' });
    expect(facts.find(fact => fact.label === 'Region')?.to).toBe('/wisdom/region/menghai-county');
    const unknown = { ...item, type: 'Unknown', name: 'Pu’er' };
    expect(teaFacts(unknown, catalogue, teaRegionFields(unknown), null).find(fact => fact.label === 'Tea family')).toBeUndefined();
    expect(teaFacts(item, { ...catalogue, families: [] }, teaRegionFields(item), null).find(fact => fact.label === 'Tea family')).toBeUndefined();
  });

  it('keeps an explicitly graded external example free of shopping and account controls', () => {
    const fixture = PILOT_FIXTURES['gong-ting-external'];
    const markup = renderPage(fixture.item, {
      claims: PILOT_FIXTURE_CLAIMS, facts: fixture.facts, pilot: { externalReference: true },
    }, true);
    expect(markup).toContain('data-claim-id="gong-ting:definition"');
    expect(markup).not.toMatch(/data-page-order|Add picture|View order|Your tea actions/i);
    // What people notice follows the Wisdom passages and comes before the threads away (Adrian, 2026-12-15).
    expect(markup.indexOf('data-wisdom-style-references')).toBeGreaterThan(markup.indexOf('data-claim-id="gong-ting:definition"'));
    // The threads away open the site footer (FooterOpening), so they are not in the page's own markup (Adrian, 2026-12-15).
    expect(markup).not.toContain('Follow the thread');
  });
});

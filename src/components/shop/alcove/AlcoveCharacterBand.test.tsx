import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AlcoveCharacterBand } from './AlcoveCharacterBand';
import type { ProductResearchResolution } from '../../../wisdom/productResearch';
import { resolveProductResearch } from '../../../wisdom/productResearch';
import type { PublicResearchBundle } from '../../../wisdom/research';

describe('AlcoveCharacterBand tasting attribution', () => {
  it.each([undefined, 'common', 'source', 'community'])('withholds unverified lot words from a public listing (%s)', source => {
    const markup = renderToStaticMarkup(<AlcoveCharacterBand verifiedOnly
      item={{ id: 'lot', tastingSource: source, tasting: { flavor: ['honey'], notes: [{ text: 'Unverified', starred: true }] } } as never}
      legacyNotes={['Legacy honey']} />);
    expect(markup).toBe('');
  });

  it('shows each offered passage once under its chosen byline and respects withdrawal of historical copies', () => {
    const item = { id: 'lot', tastingSource: 'owner', tasting: { flavor: ['honey'], aroma: ['orchid'], notes: [
      { id: '1', text: 'Honey', starred: true },
      { id: '2', text: 'Withdrawn text', starred: true, sourceJournalEntryId: 'journal' },
    ] } } as never;
    const note = { id: 'excerpt', productId: 'lot', text: 'Honey', attributionName: 'Guest',
      attributionDetail: null, publishedAt: '2026-10-01' };
    const render = (impressions: (typeof note)[]) => renderToStaticMarkup(<AlcoveCharacterBand verifiedOnly item={item}
      legacyNotes={[]} impressions={impressions} />);
    const published = render([note, { ...note, productId: 'another', text: 'Another lot' }]);
    expect(published.match(/Honey/g)).toHaveLength(1);
    expect(published).toContain('Guest');
    expect(published).toContain('Orchid');
    expect(published).not.toMatch(/Withdrawn text|Another lot/);
    expect(render([])).not.toMatch(/From the tasting journal|Withdrawn text/);
  });
  it('preserves paragraph breaks and links a published tasting author', () => {
    const markup = renderToStaticMarkup(<MemoryRouter><AlcoveCharacterBand verifiedOnly
      item={{ id: 'lot' } as never} legacyNotes={[]} impressions={[{
        id: 'excerpt', productId: 'lot', text: 'First paragraph.\n\nSecond paragraph.',
        attributionName: 'Tea Author', attributionSlug: 'tea-author',
        attributionDetail: null, publishedAt: '2026-12-20',
      }]} /></MemoryRouter>);
    expect(markup).toMatch(/<blockquote class="[^"]*whitespace-pre-line[^"]*">“First paragraph\.\n\nSecond paragraph\.”<\/blockquote>/);
    expect(markup).toContain('href="/people/tea-author"');
    expect(markup).toContain('Tea Author');
  });

  it('labels common imported potential without attributing it to Adrian', () => {
    const markup = renderToStaticMarkup(<AlcoveCharacterBand
      item={{ tasting: { flavor: ['honey'] }, tastingSource: 'common' } as never}
      legacyNotes={[]}
    />);

    expect(markup).toContain('Potential profile');
    expect(markup).not.toContain('Teajia');
  });

  it('labels exact-lot terms as source-described without implying style or owner', () => {
    const markup = renderToStaticMarkup(<AlcoveCharacterBand
      item={{ tasting: { flavor: ['honey'] }, tastingSource: 'source' } as never}
      legacyNotes={[]}
    />);

    expect(markup).toContain('Source-described profile');
    expect(markup).not.toContain('Potential profile');
    expect(markup).not.toContain('Teajia');
  });

  it('does not label legacy-only visible terms as a common potential profile', () => {
    const markup = renderToStaticMarkup(<AlcoveCharacterBand
      item={{ tasting: { body: ['full'] }, tastingSource: 'common' } as never}
      legacyNotes={['legacy honey note']}
    />);

    expect(markup).toContain('Legacy Honey Note');
    expect(markup).not.toContain('Potential profile');
  });

  it('keeps owner tasting distinct while showing cited shared potential character', () => {
    const potentialResearch = {
      entryKind: 'cultivar',
      entryId: 'jin-xuan',
      profile: {
        entryKind: 'cultivar',
        entryId: 'jin-xuan',
        tasting: { flavor: ['honey'], feeling: ['calming'] },
        citationIds: ['jin-xuan-profile'],
      },
      citations: [{
        id: 'jin-xuan-profile',
        entryKind: 'cultivar',
        entryId: 'jin-xuan',
        fields: ['potentialProfile'],
        sourceIds: ['tea-institute'],
        usage: 'usable',
      }],
      sources: [{
        id: 'tea-institute',
        publisher: 'Tea Research Institute',
        title: 'Jin Xuan character',
        url: 'https://example.com/jin-xuan',
        kind: 'institutional',
        accessedAt: '2026-08-08',
      }],
    } satisfies ProductResearchResolution;

    const markup = renderToStaticMarkup(<AlcoveCharacterBand
      item={{ tasting: { flavor: ['orchid'] }, tastingSource: 'owner' } as never}
      legacyNotes={[]}
      potentialResearch={potentialResearch}
    />);

    expect(markup).toContain('Taste');
    expect(markup).toContain('Orchid');
    expect(markup).toContain('Potential character');
    expect(markup).toContain('Honey');
    expect(markup).toContain('Calming');
    expect(markup).toContain('Tea Research Institute');
    expect(markup).toContain('href="/wisdom/cultivar/jin-xuan"');
    expect(markup).not.toContain('description');
  });

  it('attributes potential character only to sources supporting that profile', () => {
    const researchBundle: PublicResearchBundle = {
      sources: [
        {
          id: 'profile-source',
          publisher: 'Profile Publisher',
          title: 'Jin Xuan character',
          url: 'https://example.com/profile',
          kind: 'scientific',
          accessedAt: '2026-08-08',
        },
        {
          id: 'field-source',
          publisher: 'Unrelated Field Publisher',
          title: 'Jin Xuan history',
          url: 'https://example.com/history',
          kind: 'institutional',
          accessedAt: '2026-08-08',
        },
      ],
      citations: [
        {
          id: 'profile-citation',
          entryKind: 'cultivar',
          entryId: 'jin-xuan',
          fields: ['potentialProfile'],
          sourceIds: ['profile-source'],
          usage: 'usable',
        },
        {
          id: 'field-citation',
          entryKind: 'cultivar',
          entryId: 'jin-xuan',
          fields: ['description'],
          sourceIds: ['field-source'],
          usage: 'usable',
        },
      ],
      potentialProfiles: [{
        entryKind: 'cultivar',
        entryId: 'jin-xuan',
        tasting: { flavor: ['honey'] },
        citationIds: ['profile-citation'],
      }],
    };
    const potentialResearch = resolveProductResearch(
      { name: 'Jin Xuan', cultivar: 'jin-xuan' },
      researchBundle,
    );

    const markup = renderToStaticMarkup(<AlcoveCharacterBand
      item={{ tasting: { flavor: ['orchid'] }, tastingSource: 'owner' } as never}
      legacyNotes={[]}
      potentialResearch={potentialResearch}
    />);

    expect(markup).toContain('Profile Publisher');
    expect(markup).not.toContain('Unrelated Field Publisher');
  });
});

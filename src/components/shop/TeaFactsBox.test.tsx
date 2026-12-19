import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { TeaFactsBox, TeaLine } from './TeaFactsBox';

const facts = [
  { label: 'Vintage', value: '1990' },
  { label: 'Tea family', value: 'Pu’er', to: '/wisdom/family/puer' },
  { label: 'Type', value: 'Sheng Puer', to: '/wisdom/type/sheng' },
  { label: 'In the name', value: 'Wild', to: '/wisdom/grade/wild' },
  { label: 'Region', value: 'Bulang Mountain', to: '/wisdom/region/bulang' },
  { label: 'Form', value: 'Loose leaf' },
  { label: 'Leaf cultivar', value: 'Da Ye' },
];
const SUMMARY = 'Sheng Puer, loose leaf from Bulang Mountain. Harvested from wild trees.';
const render = (head?: object) => renderToStaticMarkup(<MemoryRouter>
  <TeaFactsBox facts={facts} title="Provenance" head={head} summary={SUMMARY} />
  {head && <TeaLine facts={facts} head={head} summary={SUMMARY} />}
</MemoryRouter>);

describe('TeaFactsBox', () => {
  it('lets a tea’s line carry its facts as links, with no ledger (Adrian, 2026-12-15)', () => {
    const html = render({ plant: { value: 'Wild', label: 'trees' } });
    expect(html).not.toContain('tea-facts__ledger');
    expect(html).toContain('<a class="tea-facts__link" href="/wisdom/type/sheng"');
    expect(html).toMatch(/href="\/wisdom\/grade\/wild"[^>]*>wild<\/a> trees/);
    // The plant figure opens the same page as the word.
    expect(html).toMatch(/tea-facts__figure"><a[^>]*href="\/wisdom\/grade\/wild"[^>]*>Wild<\/a>/);
    expect(html).not.toContain('Pu’er');
    // Nothing is tacked on after the line as a list of words.
    expect(html.replace(/<[^>]+>/g, '')).toContain('wild trees.');
    expect(html).not.toContain('Da Ye');
  });

  it('opens a plant kind’s own Wisdom page from the figure and the line (Adrian, 2026-12-16)', () => {
    const head = { plant: { value: '300', label: 'year mother tree', to: '/wisdom/grade/mother-tree', words: 'mother tree' } };
    const html = renderToStaticMarkup(<MemoryRouter>
      <TeaFactsBox facts={facts} title="Provenance" head={head} />
      <TeaLine facts={facts} head={head} summary="Picked from the Jilong Kan mother tree itself: Dancong, an oolong from Phoenix Mountain." />
    </MemoryRouter>);
    expect(html).toMatch(/tea-facts__figure"><a[^>]*href="\/wisdom\/grade\/mother-tree"[^>]*>300<\/a>/);
    expect(html).toMatch(/href="\/wisdom\/grade\/mother-tree"[^>]*>mother tree<\/a> itself/);
  });

  it('keeps the ledger for a piece that is not a tea', () => {
    expect(render()).toContain('tea-facts__ledger');
  });

  it('leaves a tea’s line to the plate, so the row holds only place, figures and cup (Folio, 2026-12-16)', () => {
    const html = renderToStaticMarkup(<MemoryRouter>
      <TeaFactsBox facts={facts} title="Provenance" head={{ plant: { value: 'Wild', label: 'trees' } }} summary={SUMMARY} />
    </MemoryRouter>);
    expect(html).toContain('tea-facts--row');
    expect(html).not.toContain('Harvested from wild trees');
  });
});

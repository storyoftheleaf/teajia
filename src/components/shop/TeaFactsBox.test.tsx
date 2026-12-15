import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { TeaFactsBox } from './TeaFactsBox';

const facts = [
  { label: 'Vintage', value: '1990' },
  { label: 'Tea family', value: 'Pu’er', to: '/wisdom/family/puer' },
  { label: 'Type', value: 'Sheng Puer', to: '/wisdom/type/sheng' },
  { label: 'In the name', value: 'Wild', to: '/wisdom/grade/wild' },
  { label: 'Region', value: 'Bulang Mountain', to: '/wisdom/region/bulang' },
  { label: 'Form', value: 'Loose leaf' },
  { label: 'Leaf cultivar', value: 'Da Ye' },
];
const render = (head?: object) => renderToStaticMarkup(<MemoryRouter>
  <TeaFactsBox facts={facts} title="Provenance" head={head}
    summary="Sheng Puer, loose leaf from Bulang Mountain. Harvested from wild trees." />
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

  it('keeps the ledger for a piece that is not a tea', () => {
    expect(render()).toContain('tea-facts__ledger');
  });
});

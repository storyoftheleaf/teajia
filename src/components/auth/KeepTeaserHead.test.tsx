import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { KeepTeaserHead } from './KeepTeaserHead';

const teas = [{ name: 'Quiet Cliff', amount: '100g' }, { name: 'Aged white cake', amount: '1 piece' }, { name: 'Celadon cup', amount: '1 piece' }];
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('the head of the join page', () => {
  it('says Keep your order over the full list when an invoice sent them, and counts nothing', () => {
    const html = words(renderToStaticMarkup(<KeepTeaserHead keeping={{ path: '/people/a/pay', from: 'Adrian', whole: 'order', teas }} />));
    expect(html).toContain('Keep your order');
    expect(html).not.toContain('three teas');
    expect(html).toContain('Celadon cup');
  });

  it('lays the teas on one running line, not a row each', () => {
    const html = renderToStaticMarkup(<KeepTeaserHead keeping={{ path: '/people/a/pay', from: 'Adrian', whole: 'order', teas }} />);
    expect(html).not.toContain('<li');
    expect(html.match(/data-testid="signup-keeping-teas"/g)).toHaveLength(1);
  });

  it('counts the teas of a collection or a table, which holds only teas', () => {
    expect(words(renderToStaticMarkup(<KeepTeaserHead keeping={{ path: '/c/x', from: 'Adrian', teas }} />))).toContain('Keep your three teas');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { InventoryItem } from '../../types';
import { wareOptions } from './TeawareCartControl';

vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
import { TeaLedger } from './TeaLedger';
import { TeawareCartControl } from './TeawareCartControl';

const piece = (over: Partial<InventoryItem> = {}) => ({
  id: 'kettle', name: 'Lotus Kettle', type: 'Teaware', category: 'ware', stock_g: 1, price_50g: '33.2',
  description: 'A steel kettle that holds 1.5 L of water. It has a lid.', ...over,
}) as unknown as InventoryItem;
const list = (items: InventoryItem[], view: 'list' | 'squares' = 'list') => renderToStaticMarkup(
  <MemoryRouter>
    <TeaLedger groups={[{ type: 'Pots & Kettles', short: 'Pots', items }, { type: 'Other', short: '', items: [piece({ id: 'x', name: 'Scroll' })] }]}
      activeType="All" specialFilter="None" tastingCounts={new Map()} priceWeight={1} formatPrice={usd => `$${usd}`}
      favoriteIds={new Set()} onOpenProduct={() => {}} onAddToCart={() => {}} shopList view={{ current: view, set: () => {} }} onEnd={{ label: 'Teas to pour in them', go: () => {} }}
      ware={{ label: () => 'Steel · 1200 ml', mark: () => null, price: item => wareOptions(item)[0]?.totalUsd ?? null,
        trailing: item => <TeawareCartControl item={item} formatPrice={usd => `$${usd}`} onAddToCart={() => {}} /> }} />
  </MemoryRouter>,
);

describe('the teaware shelf is the tea shelf with pieces on it', () => {
  it('sells whole pieces at whole dollars, up to what there is', () => {
    expect(wareOptions(piece({ stock_g: 3 })).map(option => [option.grams, option.totalUsd])).toEqual([[1, 34], [2, 67], [3, 100]]);
    expect(wareOptions(piece({ stock_g: 3, isOneOfAKind: true }))).toHaveLength(1);
    expect(wareOptions(piece({ stock_g: 0 }))).toEqual([]);
    expect(wareOptions(piece({ price_50g: '0' }))).toEqual([]);
  });

  it('counts pieces, jumps by one word, and says when one is the last', () => {
    const html = list([piece(), piece({ id: 'b', stock_g: 2 })]);
    expect(html).toContain('2 pieces');
    expect(html).toContain('>Pots</a>');
    expect(html).not.toContain('>Other</a>');
    expect(html).toContain('Last one');
    expect(html).toContain('That is all 3 pieces');
    expect(html).not.toMatch(/\bteas?<|50g/);
  });

  it('reads past a decimal in a description', () => {
    expect(list([piece()])).toContain('holds 1.5 L of water.');
  });

  it('prices a square by the piece', () => {
    const html = list([piece({ stock_g: 2 })], 'squares');
    expect(html).toContain('$34');
    expect(html).toContain('a piece');
  });
});

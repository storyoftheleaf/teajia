import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { InventoryItem } from '../../types';
import { TeaLedger, TeaLedgerRow, splitOrigin } from './TeaLedger';
import { TeaWeighControl, startingIndex, weighOptions } from './TeaWeighControl';

vi.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'dark' }),
}));

const item = (overrides: Partial<InventoryItem> = {}) => ({
  id: 'tea-1',
  name: 'A Very Long Tea Name That Must Wrap Without Being Cut Off',
  type: 'Oolong',
  category: 'tea',
  year: null,
  origin: 'Wuyi Mountains, Fujian, China',
  price_per_gram: '0.22',
  stock_g: 300,
  isFeatured: false,
  ...overrides,
}) as InventoryItem;

function renderLedger(product: InventoryItem): string {
  return renderToStaticMarkup(
    <TeaLedger
      groups={[{ type: 'Oolong', items: [product] }]}
      activeType="All"
      specialFilter="None"
      tastingCounts={new Map()}
      priceWeight={50}
      formatPrice={price => `$${price.toFixed(2)}`}
      favoriteIds={new Set(product.id === 'tea-1' && product.year === '1998' ? ['tea-1'] : [])}
      onToggleFavorite={() => {}}
      onOpenProduct={() => {}}
    />,
  );
}

describe('TeaLedger year favorite control', () => {
  it('keeps the shared stock-aware pack quote, capped at what is in stock', () => {
    const html = renderLedger(item({ price_per_gram: '0.21', stock_g: 30 }));
    expect(html).toContain('$9.00');
    expect(html).toContain('30g');
    expect(html).not.toContain('Add one');
  });

  it('declines to quote an unavailable tea', () => {
    const html = renderLedger(item({ stock_g: 0 }));
    expect(html).toContain('Sold out');
    expect(html).not.toContain('$');
  });

  it('keeps an unknown year usable and renders the complete, wrapping title', () => {
    const html = renderLedger(item());

    expect(html).toContain('aria-label="Keep A Very Long Tea Name That Must Wrap Without Being Cut Off"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('title="Keep this tea"');
    expect(html).toContain('>Keep</span>');
    expect(html).toContain('>Oolong</span>');
    expect(html).toContain('A Very Long Tea Name That Must Wrap Without Being Cut Off');
    expect(html).not.toContain('line-clamp-2');
    expect(html).not.toContain('Unsave A Very Long');
  });

  it('shows the kind of tea in the tile when the tea has no date', () => {
    const word = (type: string | null) => renderLedger(item({ type: type as string })).match(/tea-save-tile-word">([^<]*)</)?.[1];
    expect(word('Shou Puer')).toBe('Shou');
    expect(word('Dark Tea')).toBe('Dark');
    expect(word('Sheng Pu-erh')).toBe('Sheng');
    expect(word('Oolong')).toBe('Oolong');
    expect(word('Tea')).toBeUndefined();
    expect(word(null)).toBeUndefined();
    expect(renderLedger(item({ type: 'Oolong', year: '1998' }))).not.toContain('tea-save-tile-word');
  });

  it('keeps the year visible when saved, with no owner Edit on the list (it lives on the tea page)', () => {
    const html = renderLedger(item({ year: '1998' }));

    expect(html).toContain('aria-label="Stop keeping A Very Long Tea Name That Must Wrap Without Being Cut Off"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('title="Kept. Click to stop keeping"');
    expect(html).toContain('Kept</span>');
    expect(html).toContain('1998');
    expect(html).not.toContain('aria-label="Edit ');
    expect(html).not.toContain('line-clamp-2');
  });

});

const chooserItem = item({ id: 'red', name: 'Red tea', type: 'Red', year: '', origin: '', price_per_gram: '0.21', stock_g: 200 });
const props = () => ({
  groups: [{ type: 'Red', items: [chooserItem] }], activeType: 'All', specialFilter: 'None',
  tastingCounts: new Map<string, number>(), priceWeight: 50, formatPrice: (usd: number) => `$${usd}`,
  favoriteIds: new Set<string>(), onToggleFavorite: vi.fn(), onOpenProduct: vi.fn(), onChooseAmount: vi.fn(),
});
function elements(node: React.ReactNode): React.ReactElement<Record<string, any>>[] {
  return React.Children.toArray(node).flatMap(child => {
    if (!React.isValidElement<Record<string, any>>(child)) return [];
    return [child, ...elements(child.props.children)];
  });
}

describe('catalogue quantity chooser', () => {
  it('shows the full pack price and its actual weight', () => {
    const html = renderToStaticMarkup(<TeaLedger {...props()} />);
    expect(html).toContain('Choose amount for Red tea');
    expect(html).toContain('50g');
  });
  it('hands the weigh control the amount chooser and the direct add', () => {
    const p = { ...props(), onAddToCart: vi.fn() };
    const nodes = elements(TeaLedger(p));
    const sharedRow = nodes.find(node => node.type === TeaLedgerRow)!;
    const control = sharedRow.props.trailing;
    expect(control.props.item).toBe(chooserItem);
    expect(control.props.preferredGrams).toBe(50);
    expect(control.props.onChooseAmount).toBe(p.onChooseAmount);
    expect(control.props.onAddToCart).toBe(p.onAddToCart);
  });
  it('steps through the shop sizes the tea can actually be sold in', () => {
    expect(weighOptions(chooserItem).map(o => o.grams)).toEqual([10, 25, 50, 100, 200]);
    expect(weighOptions(item({ stock_g: 60 })).map(o => o.grams)).toEqual([10, 25, 50, 60]);
    const sealed = item({ stock_g: 350, form: 'Box', pieceWeightG: 100, soldInWholeUnits: true } as Partial<InventoryItem>);
    expect(weighOptions(sealed).map(o => o.grams)).toEqual([100, 200]);
  });
  it('starts on the weight the shop header is pricing at', () => {
    const options = weighOptions(chooserItem);
    expect(options[startingIndex(options, 50)].grams).toBe(50);
    expect(options[startingIndex(options, 100)].grams).toBe(100);
  });
  it('opens from a native button independent of Keep, Taste and the amount controls', () => {
    const p = props();
    const sharedRow = elements(TeaLedger(p)).find(node => node.type === TeaLedgerRow)!;
    const row = TeaLedgerRow({
      ...sharedRow.props as React.ComponentProps<typeof TeaLedgerRow>,
      below: <button>Taste</button>, selected: true, expanded: false,
    });
    expect(row.props.role).toBeUndefined();
    expect(row.props.tabIndex).toBeUndefined();
    expect(row.props.onKeyDown).toBeUndefined();
    const heading = elements(row).find(node => node.type === 'h3')!;
    expect(heading.props['aria-label']).toBe('Red tea');
    const opener = elements(heading).find(node => node.props['aria-label'] === 'View Red tea')!;
    expect(renderToStaticMarkup(opener)).toMatch(/^<button\b[^>]*aria-label="View Red tea"[^>]*>Red tea<\/button>$/);
    expect(opener.props).toMatchObject({ type: 'button', 'aria-current': true, 'aria-expanded': false });
    expect(elements(opener.props.children)).toEqual([]);
    expect(opener.props.children).toBe(chooserItem.name);
    opener.props.onClick();
    expect(p.onOpenProduct).toHaveBeenCalledWith(chooserItem);
  });
  it('does not add an opener when the caller only supplies a static invoice line', () => {
    const line = <TeaLedgerRow item={chooserItem} saved={false} showType trailing={<button>Remove</button>} />;
    const html = renderToStaticMarkup(line);
    expect(html).not.toContain('View Red tea');
    expect(html).toContain('<button>Remove</button>');
  });
  it('keeps a separate tap target for each step and the link between them', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <TeaWeighControl item={chooserItem} formatPrice={props().formatPrice} preferredGrams={50} href="/tea/red" />
      </MemoryRouter>,
    );
    expect(html.match(/<(?:button|a) [^>]*\btap-target\b/g)).toHaveLength(3);
    expect(html.match(/href="\/tea\/red"/g)).toHaveLength(2);
  });
  it('does not offer an amount chooser for unavailable tea', () => {
    const p = props();
    p.groups[0].items = [{ ...chooserItem, stock_g: 0 }];
    const html = renderToStaticMarkup(<TeaLedger {...p} />);
    expect(html).not.toContain('Choose amount for');
  });
});

describe('a place nobody recorded', () => {
  it('reads the stored word Unknown as no place at all', () => {
    expect(splitOrigin('Unknown')).toEqual({ near: '', mid: '' });
    expect(splitOrigin('Jingdezhen, Unknown')).toEqual({ near: 'Jingdezhen', mid: '' });
    expect(splitOrigin('Wuyi Mountains, Fujian, China')).toEqual({ near: 'Wuyi Mountains', mid: 'Fujian' });
  });
  it('prints nothing for it on a shop row', () => {
    expect(renderLedger(item({ origin: 'Unknown' }))).not.toContain('Unknown');
  });
});

describe('TeaLedger as the shop list (Adrian, 2026-12-19)', () => {
  const shopLedger = (products: InventoryItem[], inOrder?: string) => renderToStaticMarkup(
    <TeaLedger
      groups={[{ type: 'Oolong', items: products }, { type: 'Red', items: [item({ id: 'red-1', name: 'Red One', type: 'Red' })] }]}
      activeType="All"
      specialFilter="None"
      tastingCounts={new Map()}
      priceWeight={50}
      formatPrice={price => `$${price.toFixed(2)}`}
      favoriteIds={new Set()}
      onToggleFavorite={() => {}}
      onOpenProduct={() => {}}
      onAddToCart={() => {}}
      onChooseAmount={() => {}}
      shopList
      inOrderFor={product => (inOrder && product.id === 'tea-1' ? inOrder : null)}
      onEnd={{ label: 'Teaware for pouring them', go: () => {} }}
    />,
  );

  it('jumps between types, counts in words, joins a type in one tray and closes the list', () => {
    const html = shopLedger([item(), item({ id: 'tea-2', name: 'Second' })]);
    expect(html).toContain('aria-label="Tea types"');
    expect(html).toContain('href="#shop-type-oolong"');
    expect(html).toContain('id="shop-type-oolong"');
    expect(html).toContain('2 teas');
    expect(html).toContain('1 tea<');
    expect(html.match(/tea-ledger-tray/g)).toHaveLength(2);
    expect(html).toContain('That is all 3 teas');
    expect(html).toContain('Teaware for pouring them');
  });

  it('keeps the next step without repeating a single tea count', () => {
    const html = shopLedger([]);
    expect(html).toContain('1 tea<');
    expect(html).not.toContain('That is all');
    expect(html).toContain('Teaware for pouring them');
  });

  it('leaves the tile to the year: no kind word under a heading that already names it', () => {
    const html = shopLedger([item()]);
    expect(html).not.toContain('tea-save-tile-word');
    expect(html).toContain('tea-save-tile-bare');
    expect(shopLedger([item({ year: '2009' })])).toContain('>2009</span>');
  });

  it('gives a yearless square the short Chinese name, and only when it is short', () => {
    const tile = (chineseName: string) =>
      shopLedger([item({ year: undefined, chineseName })]).match(/tea-save-tile-han[^>]*>([^<]*)</)?.[1] ?? null;
    expect(tile('芽苞')).toBe('芽苞');
    expect(tile('那卡古树熟茶')).toBe('那卡');
    expect(tile('北越旧熟普')).toBe('北越');
    expect(tile('红茶')).toBe('红茶');
    expect(tile('冰岛老树圆茶')).toBeNull();
    expect(shopLedger([item({ year: undefined, chineseName: '芽苞' })])).toContain('>芽苞</span>');
    expect(shopLedger([item({ year: '2009', chineseName: '芽苞' })])).not.toContain('>芽苞</span>');
  });

  it('puts the dot inside the province, so a province that does not fit takes its dot along', () => {
    expect(shopLedger([item({ origin: 'Phoenix Mountain, Guangdong, China' })])).toMatch(/tea-ledger-place-part[^>]*><span[^>]*>·<\/span><span>Guangdong/);
  });

  it('says a tea is already in the order and its Add reads Add more', () => {
    const html = shopLedger([item()], 'In your order · 50g');
    expect(html).toContain('In your order · 50g');
    expect(html).toContain('>Add more<');
  });

  it('names the last of the stock where one amount is all that is left', () => {
    expect(shopLedger([item({ stock_g: 10 })])).toContain('Last 10g');
  });

  it('skips a sentence that only repeats the place and keeps the next one', () => {
    const wide = item({ terroir: 'Wuyi Mountains, Fujian province. The rocky cliffs hold the roots.' } as Partial<InventoryItem>);
    const html = shopLedger([wide]);
    expect(html).not.toContain('Fujian province.');
    expect(html).toContain('The rocky cliffs hold the roots.');
  });
});

describe('TeaLedger as squares (Adrian, 2026-12-19: one price, Add opens the amount list)', () => {
  const squares = (tea: InventoryItem, onChooseAmount = () => {}) => renderToStaticMarkup(
    <TeaLedger
      groups={[{ type: tea.type, items: [tea] }]}
      activeType="All"
      specialFilter="None"
      tastingCounts={new Map()}
      priceWeight={50}
      formatPrice={price => `$${price.toFixed(2)}`}
      favoriteIds={new Set()}
      onToggleFavorite={() => {}}
      onOpenProduct={() => {}}
      onAddToCart={() => {}}
      onChooseAmount={onChooseAmount}
      shopList
      view={{ current: 'squares', set: () => {} }}
    />,
  );

  it('prices a cake as the whole cake', () => {
    const html = squares(item({ name: 'Ya Bao', form: 'Cake', pieceWeightG: 150, stock_g: 600 } as Partial<InventoryItem>));
    expect(html).toContain('Cake · 150g');
    expect(html).toContain('aria-haspopup="dialog"');
  });

  it('keeps Add, Keep and the style word in every square', () => {
    const html = renderToStaticMarkup(
      <TeaLedger
        groups={[{ type: 'Oolong', items: [item({ name: 'Amitabha Rougui' })] }]}
        activeType="All"
        specialFilter="None"
        tastingCounts={new Map()}
        priceWeight={50}
        formatPrice={price => `$${price.toFixed(2)}`}
        favoriteIds={new Set()}
        onToggleFavorite={() => {}}
        onOpenProduct={() => {}}
        onAddToCart={() => {}}
        onChooseAmount={() => {}}
        shopList
        view={{ current: 'squares', set: () => {} }}
      />,
    );
    expect(html).toContain('data-tea-square');
    expect(html).not.toContain('tea-ledger-tray');
    expect(html).toContain('Yancha');
    expect(html).toMatch(/aria-label="Add Amitabha Rougui: choose an amount"/);
    expect(html).toContain('50g');
    expect(html).toContain('Keep');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Squares/);
  });
});

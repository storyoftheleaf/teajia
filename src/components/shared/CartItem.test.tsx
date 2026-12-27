import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { CartItemRow } from './CartItem';
import { baliPriceIdr, formatRupiah } from '../../lib/baliOrder';
import type { CartItem } from '../../types';

vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
vi.mock('../shop/shopPrice', () => ({
  useShopPrice: () => ({ total: (usd: number) => `$${usd}`, plainTotal: (usd: number) => `${usd}`, symbol: 'CN¥', perGramExact: (usd: number) => `$${usd}` }),
}));

const item: CartItem = {
  id: 'red', name: 'Red tea', variant: '', category: 'tea', storeSlug: 'teajia-bali', storeName: 'Bali',
  packGrams: 50, packs: 2, quantityGrams: 100, pricePerGram: 0.2, totalPrice: 24,
};
const render = () => renderToStaticMarkup(
  <MemoryRouter><form>
    <CartItemRow item={item} onRemove={() => {}} onUpdateQuantity={() => {}} onUpdatePacks={() => {}} />
  </form></MemoryRouter>,
);

describe('cart controls inside checkout', () => {
  it('shows the pack sizes on the row, marks the chosen one, and exposes remove', () => {
    const html = render();
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="50g pack/);
    expect(html).toContain('2 packs');
    expect(html).toContain('100g in all');
    expect(html).toContain('Remove Red tea from cart');
  });
  it('never submits the checkout form when adjusting a pack', () => {
    const buttons: string[] = render().match(/<button\b[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThanOrEqual(4);
    expect(buttons.every(button => button.includes('type="button"'))).toBe(true);
  });

  it('shows the tea name once but keeps distinguishing grades and sizes', () => {
    const line = (name: string, variant: string) => renderToStaticMarkup(
      <MemoryRouter>
        <CartItemRow item={{ ...item, name, variant }} formatLocalPrice={() => 'Rp203.000'}
          onRemove={() => {}} onUpdateQuantity={() => {}} onUpdatePacks={() => {}} />
      </MemoryRouter>,
    );
    expect(line('Organic Liu Bao Grade 5', 'Organic Liu Bao, Grade 5')).not.toContain('Liu Bao, Grade');
    expect(line('Organic Liu Bao Grade 5', 'Organic Liu Bao Grade 7')).toContain('Grade 7');
    expect(line('125 g', '1,25 g')).toContain('1,25 g');
  });

  it('keeps the pack count and local line amount together in the Bali cart', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter><CartItemRow item={item} formatLocalPrice={usd => formatRupiah(baliPriceIdr(usd, 16000))} onRemove={() => {}} onUpdateQuantity={() => {}} onUpdatePacks={() => {}} /></MemoryRouter>,
    );
    expect(html).toContain('2 × 50 g');
    expect(html).toContain('Rp384.000');
    expect(html).not.toContain('$');
  });
});

describe('a tea with little left', () => {
  const line = (stockGrams?: number) => renderToStaticMarkup(
    <MemoryRouter><CartItemRow item={item} stockGrams={stockGrams} onRemove={() => {}} onUpdateQuantity={() => {}} onUpdatePacks={() => {}} /></MemoryRouter>,
  );
  it('offers no more than the shop has, and says so when the line asks for more', () => {
    expect(line(60)).toContain('60 g left. Choose a smaller amount.');
    expect(line(60)).not.toContain('aria-label="100g pack');
    expect(line(100)).not.toContain(' g left');
  });
  it('says nothing before the catalogue is read', () => {
    expect(line()).not.toContain(' g left');
    expect(line()).toContain('aria-label="100g pack');
  });
});

describe('a line whose price moved', () => {
  const line = (priceChanged: boolean) => renderToStaticMarkup(
    <MemoryRouter><CartItemRow item={item} priceChanged={priceChanged} onRemove={() => {}} onUpdateQuantity={() => {}} onUpdatePacks={() => {}} /></MemoryRouter>,
  );
  it('says so on that line and on no other', () => {
    expect(line(true)).toContain('The price changed since you added this.');
    expect(line(false)).not.toContain('price changed');
  });
});

describe('the photo leads only when the tea has one', () => {
  const renderWith = (image?: string) => renderToStaticMarkup(
    <MemoryRouter>
      <CartItemRow item={{ ...item, image }} onRemove={() => {}} onUpdateQuantity={() => {}} onUpdatePacks={() => {}} />
    </MemoryRouter>,
  );
  it('draws no image and no empty plate for a tea without a photo', () => {
    expect(renderWith(undefined)).not.toContain('<img');
    expect(renderWith('')).not.toContain('<img');
  });
  it('draws the photo before the name when there is one', () => {
    const html = renderWith('https://example.com/leaf.jpg');
    expect(html).toContain('src="https://example.com/leaf.jpg"');
    expect(html.indexOf('<img')).toBeLessThan(html.indexOf('Red tea</a>'));
  });
});

describe('the size tiles carry the mark of the money, not its country', () => {
  it('prints "¥" before each tile price and never "CN"', () => {
    const tiles = render().match(/aria-label="\d+g pack[^"]*"[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(tiles.length).toBeGreaterThan(0);
    for (const tile of tiles) {
      const shown = tile.replace(/aria-label="[^"]*"/, '');
      expect(shown).toMatch(/¥\d/);
      expect(shown).not.toContain('CN');
    }
  });
});

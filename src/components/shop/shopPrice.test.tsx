import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { fmtShopPrice, fmtShopPricePerGram } from '../../utils/formatNumber';
import { ProductOrderAccess } from './ProductOrderAccess';
import { AlcoveCommerceFooter } from './alcove/AlcoveCommerceFooter';

const item = {
  id: 'tea-1',
  category: 'tea',
  type: 'White',
  name: 'Tea',
  year: '2024',
  origin: 'Fujian',
  stock_g: 100,
  cost_price: '0',
  price_per_gram: '0.15',
  description: '',
  tags: [],
} as any;

const footerProps = {
  item,
  alcoveBg: 'var(--tea-bg)',
  stockStatus: { label: 'In Stock', color: 'var(--tea-leaf)', level: 'ok' as const },
  isSoldOut: false,
  grams: 50,
  setGrams: () => {},
  customMode: false,
  setCustomMode: () => {},
  sliderMax: 100,
  presets: [25, 50, 100],
  pricePerGram: 0.15,
  total: '$8',
  added: false,
  shareCopied: false,
  favorited: false,
  inSampleCart: false,
  toggleFavoriteTea: () => {},
  toggleSampleCart: () => {},
  handleShare: () => {},
  handleAdd: () => {},
  formatPrice: () => '$8',
};

describe('shop price roles', () => {
  it('does not format a fractional rate as a whole-dollar total', () => {
    // A total rounds up to the next whole unit, because that is how the shop
    // has always quoted totals. A RATE keeps its cents, which is what this
    // test's own name asks for and what its second line used to contradict:
    // rounding the rate made every tea under a dollar a gram read as "$1/g",
    // so a $0.20 tea and a $0.95 tea quoted the same price.
    expect(fmtShopPrice(0.15)).toBe('$1');
    expect(fmtShopPricePerGram(0.15)).toBe('$0.15/g');
  });

  it('keeps an exact cent exact and still rounds a part cent up', () => {
    // 0.55 * 100 is 55.00000000000001; a bare ceil printed $0.56.
    for (let cents = 1; cents <= 300; cents += 1) {
      expect(fmtShopPricePerGram(cents / 100)).toBe(`$${(cents / 100).toFixed(2)}/g`);
    }
    expect(fmtShopPricePerGram(0.551)).toBe('$0.56/g');
    expect(fmtShopPricePerGram(0.1925)).toBe('$0.20/g');
  });

  it('renders a complete per-gram rate exactly once', () => {
    const html = renderToStaticMarkup(
      <AlcoveCommerceFooter {...footerProps} rateLabel="$0.15/g" />,
    );

    expect(html.match(/\$0\.15\/g/g)).toHaveLength(1);
    expect(html).not.toContain('/g/g');
  });
});

describe('cold product page order access', () => {
  it('reopens a populated order from the commerce reassurance area', () => {
    const onCartClick = vi.fn();
    const control = ProductOrderAccess({ cartItemCount: 2, onCartClick });
    const html = renderToStaticMarkup(control);

    expect(html).toContain('Open order with 2 items');
    expect(html).toContain('>2<');
    (control as React.ReactElement<{ onClick: () => void }>).props.onClick();
    expect(onCartClick).toHaveBeenCalledOnce();
  });

  it('shows nothing for an empty order', () => {
    const html = renderToStaticMarkup(<ProductOrderAccess cartItemCount={0} onCartClick={() => {}} />);
    expect(html).toBe('');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { InventoryItem } from '../../types';
import { AlcoveCommerceFooter } from './alcove/AlcoveCommerceFooter';

vi.mock('../../admin/hooks/useRates', () => ({ useRates: () => ({ data: [] }) }));
vi.mock('./SaveCollectionPicker', () => ({
  CollectButton: ({ children }: { children: React.ReactNode }) => <button aria-label="Collect">{children}</button>,
  SaveCollectionPicker: () => null,
}));

const pot = { id: 'pot', name: 'Practice pot', category: 'teaware', stock_g: 3 } as unknown as InventoryItem;
const bar = (left: number, note?: string) => renderToStaticMarkup(
  <AlcoveCommerceFooter item={pot} alcoveBg="" stockStatus={{ label: 'In Stock', color: '', level: 'ok' }} isSoldOut={false}
    grams={left ? 1 : 0} setGrams={() => {}} customMode={false} setCustomMode={() => {}} sliderMax={left}
    presets={left > 1 ? [1, 2, 3] : []} pricePerGram={40} total="$40" added={false} shareCopied={false} favorited={false}
    inSampleCart={false} toggleFavoriteTea={() => {}} toggleSampleCart={() => {}} handleShare={() => {}} handleAdd={() => {}}
    variant="docked" onChooseAmount={() => {}} onAdd={() => {}} allOrderedNote={note} />,
);

describe('teaware on the tea page’s order bar', () => {
  it('has one heart, how many pieces, and Add with the total', () => {
    const html = bar(3);
    expect(html).toContain('aria-label="Collect"');
    expect(html).toContain('Change amount, currently 1 piece');
    expect(html).toMatch(/Add<span[^>]*>\u00a0·\u00a0\$40/);
    expect(html).not.toContain('aria-label="Share"');
  });
  it('offers no choice of amount for the last piece', () => {
    const html = bar(1);
    expect(html).toContain('1 piece');
    expect(html).not.toContain('Change amount');
  });
  it('says so when every piece is already in the order', () => {
    const html = bar(0, 'This piece is in your order.');
    expect(html).toContain('This piece is in your order.');
    expect(html).not.toContain('Add to order');
  });
});

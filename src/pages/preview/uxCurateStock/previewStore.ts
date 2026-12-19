// The preview's Stock shelf, in memory only. A reload starts it again. The
// Library's cards live in the shop's own Curate store, seeded in CurateScreen.
import { create } from 'zustand';
import type { Product } from '../../../admin/types';
import { seedTeas, type PreviewTea } from './fixtures';

interface PreviewState {
  teas: PreviewTea[];
  /** The list's own sheet records a total; the house keeps what it had. */
  setTotal: (productId: string, total: number) => void;
  /** A count said with a place: each place's grams. */
  setSplit: (productId: string, shop: number, house: number) => void;
  updateField: (productId: string, field: keyof Product, value: unknown) => void;
}

const withGrams = (tea: PreviewTea, shop: number, house: number): PreviewTea => ({
  ...tea, shop, house, product: { ...tea.product, stockGrams: shop + house, stockVerifiedAt: new Date().toISOString() },
});

export const usePreviewShop = create<PreviewState>(set => ({
  teas: seedTeas(),
  setTotal: (productId, total) => set(s => ({
    teas: s.teas.map(t => {
      if (t.product.id !== productId) return t;
      const house = Math.min(t.house, total);
      return withGrams(t, total - house, house);
    }),
  })),
  setSplit: (productId, shop, house) => set(s => ({ teas: s.teas.map(t => t.product.id === productId ? withGrams(t, shop, house) : t) })),
  updateField: (productId, field, value) => set(s => ({
    teas: s.teas.map(t => t.product.id === productId ? { ...t, product: { ...t.product, [field]: value } } : t),
  })),
}));

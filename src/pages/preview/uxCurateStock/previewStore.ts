// The preview's shop, in memory only. A reload starts it again.
import { create } from 'zustand';
import type { Product } from '../../../admin/types';
import {
  ACCOUNT_CURRENCY, YUAN_PER_USD, seedParcels, seedSamples, seedTeas, supplierByCode,
  type PreviewParcel, type PreviewSample, type PreviewTea,
} from './fixtures';

export interface NewTeaInput { name: string; grams: number; cost: number; currency: string; supplier?: string }

interface Shop {
  teas: PreviewTea[];
  samples: PreviewSample[];
  parcels: PreviewParcel[];
}

interface PreviewState extends Shop {
  /** The whole shop as it is now, for one Undo over several changes. */
  snapshot: () => Shop;
  restore: (shop: Shop) => void;
  setCount: (code: string, shop: number, house: number) => void;
  /** The list's own sheet records a total; the house keeps what it had. */
  setTotal: (productId: string, total: number) => void;
  updateField: (productId: string, field: keyof Product, value: unknown) => void;
  addTea: (input: NewTeaInput) => string;
  scoreSample: (id: string, score: number | null, note?: string) => void;
  decideSamples: (ids: string[], decision: 'chosen' | 'rejected' | null) => void;
  setShort: (parcelId: string, teaCode: string, short: number) => void;
  receiveParcel: (parcelId: string) => void;
}

const withGrams = (tea: PreviewTea, shop: number, house: number): PreviewTea => ({
  ...tea, shop, house, product: { ...tea.product, stockGrams: shop + house, stockVerifiedAt: new Date().toISOString() },
});

export const usePreviewShop = create<PreviewState>((set, get) => ({
  teas: seedTeas(),
  samples: seedSamples(),
  parcels: seedParcels(),
  snapshot: () => { const { teas, samples, parcels } = get(); return { teas, samples, parcels }; },
  restore: shop => set(shop),
  setCount: (code, shop, house) => set(s => ({ teas: s.teas.map(t => t.code === code ? withGrams(t, shop, house) : t) })),
  setTotal: (productId, total) => set(s => ({
    teas: s.teas.map(t => {
      if (t.product.id !== productId) return t;
      const house = Math.min(t.house, total);
      return withGrams(t, total - house, house);
    }),
  })),
  updateField: (productId, field, value) => set(s => ({
    teas: s.teas.map(t => t.product.id === productId ? { ...t, product: { ...t.product, [field]: value } } : t),
  })),
  addTea: input => {
    // A tea with no supplier said yet has a plain T code until it gets one.
    const supplier = input.supplier ? supplierByCode(input.supplier) : null;
    const prefix = supplier?.code ?? '';
    const used = [...get().teas.map(t => t.code), ...get().samples.map(t => t.code)]
      .filter(c => c.startsWith(`${prefix}T`) && /^\d+$/.test(c.slice(prefix.length + 1)))
      .map(c => Number(c.slice(prefix.length + 1)));
    const code = `${prefix}T${Math.max(0, ...used) + 1}`;
    const yuanPerG = input.currency === ACCOUNT_CURRENCY ? input.cost / Math.max(1, input.grams) : (input.cost * YUAN_PER_USD) / Math.max(1, input.grams);
    const tea: PreviewTea = {
      code, supplier: supplier?.code ?? '', shop: input.grams, house: 0,
      product: {
        id: `tea-${code.toLowerCase()}`, type: 'Green', givenName: '', productName: input.name, originCountry: '', originRegion: '',
        pricePerGramUSD: null, costPerGramUSD: Math.round((yuanPerG / YUAN_PER_USD) * 100) / 100, costAmount: input.cost,
        stockGrams: input.grams, lowStockThreshold: 0, stockVerifiedAt: new Date().toISOString(), description: '', tastingNotes: [],
        imageUrl: '', vendor: supplier?.name ?? '', vendorId: supplier?.id, status: 'Draft', costCurrency: input.currency,
        costCurrencySource: 'stated', quantityPurchased: input.grams, isPersonal: false, canReorder: true, isPublic: false, shownInShop: false,
      },
    };
    set(s => ({ teas: [...s.teas, tea] }));
    return code;
  },
  scoreSample: (id, score, note) => set(s => ({
    samples: s.samples.map(x => x.id === id ? { ...x, score, note: note ?? x.note } : x),
  })),
  decideSamples: (ids, decision) => set(s => ({
    samples: s.samples.map(x => ids.includes(x.id) ? { ...x, decision } : x),
  })),
  setShort: (parcelId, teaCode, short) => set(s => ({
    parcels: s.parcels.map(p => p.id !== parcelId ? p : { ...p, lines: p.lines.map(l => l.teaCode === teaCode ? { ...l, short } : l) }),
  })),
  receiveParcel: parcelId => {
    const parcel = get().parcels.find(p => p.id === parcelId);
    if (!parcel || parcel.arrived) return;
    set(s => ({
      parcels: s.parcels.map(p => p.id === parcelId ? { ...p, arrived: true } : p),
      teas: s.teas.map(t => {
        const line = parcel.lines.find(l => l.teaCode === t.code);
        return line ? withGrams(t, t.shop + Math.max(0, line.grams - line.short), t.house) : t;
      }),
    }));
  },
}));

export const teaTotal = (tea: PreviewTea) => tea.shop + tea.house;

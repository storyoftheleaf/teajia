import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore, cartLineKey } from './store';
import { buildOrderMessage } from './whatsapp';
import type { CartItem, InventoryItem } from '../types';

/**
 * Two small packs are not one big pack.
 *
 * The order used to hold a weight per tea and nothing else, so a second 25 g
 * merged into the first and the line came back as 50 g priced on the 50 g rung
 * of the discount curve: a cheaper price for a thing the shop had not been
 * asked to send, and no way at all to ask for two packs. The discount is for
 * the bigger pack, so these tests pin the arithmetic as well as the shape.
 */

const tea = (grams: number): CartItem => ({
  id: 'tuo',
  name: '1998 Small Tuo',
  variant: '',
  category: 'tea',
  storeSlug: 'teajia-bali',
  storeName: 'Teajia Bali',
  quantityGrams: grams,
  packGrams: grams,
  packs: 1,
  pricePerGram: 0.5,
  totalPrice: 0,
});

const cart = () => useAppStore.getState().publicCart;

describe('teaware in the order', () => {
  beforeEach(() => {
    useAppStore.getState().clearPublicCart();
  });

  const ware = (price: number, pieces: number): CartItem => ({
    id: 'mat', name: 'Bamboo mat', variant: '', category: 'ware', storeSlug: 'teajia-bali', storeName: 'Teajia Bali',
    quantityGrams: pieces, packGrams: pieces, packs: 1, pricePerGram: price, totalPrice: 0,
  });

  it('charges each piece the whole dollar the shop shows for it', () => {
    useAppStore.getState().addToPublicCart(ware(0.45, 3));
    expect(cart()[0].totalPrice).toBe(3);
    useAppStore.getState().clearPublicCart();
    useAppStore.getState().addToPublicCart(ware(122.94, 1));
    expect(cart()[0].totalPrice).toBe(123);
    useAppStore.getState().clearPublicCart();
    useAppStore.getState().addToPublicCart(ware(40, 2));
    expect(cart()[0].totalPrice).toBe(80);
  });
});

describe('a basket kept from another day', () => {
  beforeEach(() => {
    useAppStore.getState().clearPublicCart();
  });

  const shelf = (pricePerGram: string): InventoryItem => ({
    id: 'tuo', category: 'tea', type: 'Puerh', name: '1998 Small Tuo', variant: '', year: '1998', origin: '',
    stock_g: 1000, cost_price: '0', price_per_gram: pricePerGram, description: '', tags: [], image: '',
  });

  it('takes today’s price when the order opens, and says which tea moved', () => {
    const { addToPublicCart, updatePublicCartPacks, repricePublicCart } = useAppStore.getState();
    addToPublicCart(tea(50));
    updatePublicCartPacks(cartLineKey('tuo', 50), 2);
    const before = cart()[0].totalPrice;
    expect(repricePublicCart([shelf('0.5')])).toEqual([]);
    expect(cart()[0].totalPrice).toBe(before);

    expect(repricePublicCart([shelf('0.6')])).toEqual(['tuo']);
    const [line] = cart();
    expect(line.pricePerGram).toBe(0.6);
    expect(line.packs).toBe(2);
    expect(line.totalPrice).toBeGreaterThan(before);
    // The same figure a fresh add at today's price gives.
    useAppStore.getState().clearPublicCart();
    addToPublicCart({ ...tea(50), pricePerGram: 0.6 });
    expect(line.totalPrice).toBe(cart()[0].totalPrice * 2);
  });

  it('leaves a tea the shop no longer lists, and one priced by its link, as they are', () => {
    const { addToPublicCart, repricePublicCart } = useAppStore.getState();
    addToPublicCart({ ...tea(50), collectionSlug: 'gift', linkQuoted: true });
    const before = cart()[0].totalPrice;
    expect(repricePublicCart([shelf('0.9')])).toEqual([]);
    expect(repricePublicCart([])).toEqual([]);
    expect(cart()[0].totalPrice).toBe(before);
  });
});

describe('packing an order line', () => {
  beforeEach(() => {
    useAppStore.getState().clearPublicCart();
  });

  it('adds a second pack rather than a heavier one', () => {
    const { addToPublicCart } = useAppStore.getState();
    addToPublicCart(tea(25));
    const onePack = cart()[0].totalPrice;

    addToPublicCart(tea(25));

    expect(cart()).toHaveLength(1);
    expect(cart()[0].packs).toBe(2);
    expect(cart()[0].quantityGrams).toBe(50);
    // The price of two packs, and NOT the price of the 50 g pack, which the
    // curve discounts and which nobody asked for.
    expect(cart()[0].totalPrice).toBe(onePack * 2);
  });

  it('charges more for two small packs than for one big one', () => {
    const { addToPublicCart, clearPublicCart } = useAppStore.getState();
    addToPublicCart(tea(50));
    const oneBigPack = cart()[0].totalPrice;

    clearPublicCart();
    addToPublicCart(tea(25));
    addToPublicCart(tea(25));

    expect(cart()[0].totalPrice).toBeGreaterThan(oneBigPack);
  });

  it('gives a different pack size its own line', () => {
    const { addToPublicCart } = useAppStore.getState();
    addToPublicCart(tea(25));
    addToPublicCart(tea(100));

    expect(cart().map(l => l.lineKey)).toEqual([cartLineKey('tuo', 25), cartLineKey('tuo', 100)]);
    expect(cart().every(l => l.packs === 1)).toBe(true);
  });

  it('keeps the number of packs when the pack size changes', () => {
    const { addToPublicCart, updatePublicCartQuantity } = useAppStore.getState();
    addToPublicCart(tea(25));
    addToPublicCart(tea(25));

    updatePublicCartQuantity(cartLineKey('tuo', 25), 50);

    expect(cart()).toHaveLength(1);
    expect(cart()[0].packGrams).toBe(50);
    expect(cart()[0].packs).toBe(2);
    expect(cart()[0].quantityGrams).toBe(100);
  });

  it('folds a resize onto a size the order already holds', () => {
    const { addToPublicCart, updatePublicCartQuantity } = useAppStore.getState();
    addToPublicCart(tea(25));
    addToPublicCart(tea(100));

    updatePublicCartQuantity(cartLineKey('tuo', 100), 25);

    expect(cart()).toHaveLength(1);
    expect(cart()[0].packGrams).toBe(25);
    expect(cart()[0].packs).toBe(2);
  });

  it('keeps sealed tea in whole units when its pack size changes', () => {
    const { addToPublicCart, updatePublicCartQuantity } = useAppStore.getState();
    addToPublicCart({ ...tea(100), unitGrams: 100, wholePieceGrams: 100 });
    updatePublicCartQuantity(cartLineKey('tuo', 100), 25);
    expect(cart()[0]).toMatchObject({ packGrams: 100, quantityGrams: 100, totalPrice: 50 });
    updatePublicCartQuantity(cartLineKey('tuo', 100), 150);
    expect(cart()[0]).toMatchObject({ packGrams: 200, quantityGrams: 200, totalPrice: 100 });
  });

  it('normalizes an incoming sealed amount before matching a cart line', () => {
    const { addToPublicCart } = useAppStore.getState();
    addToPublicCart({ ...tea(100), unitGrams: 100, wholePieceGrams: 100 });
    addToPublicCart({ ...tea(25), unitGrams: 100, wholePieceGrams: 100 });
    expect(cart()).toHaveLength(1);
    expect(cart()[0]).toMatchObject({ packGrams: 100, packs: 2, totalPrice: 100 });
  });

  it('does not let loose tea fall below the shop minimum', () => {
    const { addToPublicCart, updatePublicCartQuantity } = useAppStore.getState();
    addToPublicCart(tea(25));
    updatePublicCartQuantity(cartLineKey('tuo', 25), 1);
    expect(cart()[0].packGrams).toBe(10);
  });

  it('never drops below one pack', () => {
    const { addToPublicCart, updatePublicCartPacks } = useAppStore.getState();
    addToPublicCart(tea(25));

    updatePublicCartPacks(cartLineKey('tuo', 25), 0);

    expect(cart()[0].packs).toBe(1);
  });

  it('reads a line saved before packing as one pack of its weight', () => {
    const { addToPublicCart } = useAppStore.getState();
    const legacy = { ...tea(25), packGrams: undefined, packs: undefined, lineKey: undefined };
    addToPublicCart(legacy);
    addToPublicCart(tea(25));

    expect(cart()).toHaveLength(1);
    expect(cart()[0].packs).toBe(2);
  });
});

describe('the request message', () => {
  it('says how many packs, so the shop is not asked for a merged weight', () => {
    const message = buildOrderMessage({
      type: 'inquiry',
      items: [{ name: '1998 Small Tuo', quantity: 25, packs: 2, unit: 'g', price: '$8', total: '$16' }],
      subtotal: '$16',
      total: '$16',
    });

    expect(message).toContain('2 × 25g');
  });

  it('says nothing extra for a single pack', () => {
    const message = buildOrderMessage({
      type: 'inquiry',
      items: [{ name: '1998 Small Tuo', quantity: 50, packs: 1, unit: 'g', price: '$14', total: '$29' }],
      subtotal: '$29',
      total: '$29',
    });

    expect(message).toContain('1998 Small Tuo: 50g');
    expect(message).not.toContain('1 ×');
  });
});

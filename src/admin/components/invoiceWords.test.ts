import { describe, expect, it } from 'vitest';
import type { EligibleSalesProduct } from '../../lib/api';
import type { Product } from '../types';
import { buildEligibleQuickInvoiceSuggestions } from './QuickInvoiceModal';
import { invoicePrefixOf, readInvoiceNumber, readInvoiceWords } from './invoiceWords';

const product = (id: string, name: string): Product => ({
  id, givenName: name, productName: name, type: 'Oolong', status: 'Active', form: 'Loose',
  originCountry: '', originRegion: '', pricePerGramUSD: 0.4, costPerGramUSD: 0,
  costAmount: 0, stockGrams: 999, lowStockThreshold: 0, description: '', tastingNotes: [],
  imageUrl: '', costCurrency: 'USD', quantityPurchased: 0, isPersonal: false,
  canReorder: false, isPublic: false, shownInShop: false,
});
const eligible = (id: string, code: string): EligibleSalesProduct => ({
  product_id: id, product_name: id, owner_id: null, owner_name: null, physical_quantity: 500,
  held_quantity: 0, available_quantity: 500, price_floor: null, grant_id: null,
  permission_reason: 'account_owner', short_code: code, vendor_name: 'Huang Wei',
});
const teas = buildEligibleQuickInvoiceSuggestions(
  [product('rougui', 'Rou Gui'), product('shuixian', 'Shui Xian')],
  [eligible('rougui', 'V1T2'), eligible('shuixian', 'V1T3')],
);

describe('invoice words', () => {
  it('adds a piece by hand at a price', () => {
    expect(readInvoiceWords('teapot at $100', teas, 'TJB')).toEqual({ kind: 'hand', name: 'Teapot', quantity: 1, price: 100 });
    expect(readInvoiceWords('2 cups at $15 each', teas, 'TJB')).toEqual({ kind: 'hand', name: 'Cups', quantity: 2, price: 15 });
  });
  it('finds a tea by code or name with an amount', () => {
    expect(readInvoiceWords('V1T2 50g', teas, 'TJB')).toMatchObject({ kind: 'tea', tea: { productId: 'rougui' }, quantity: 50 });
    expect(readInvoiceWords('shui xian 100', teas, 'TJB')).toMatchObject({ kind: 'tea', tea: { productId: 'shuixian' }, quantity: 100 });
    expect(readInvoiceWords('rou gui', teas, 'TJB')).toMatchObject({ kind: 'tea', quantity: null });
  });
  it('opens an invoice by its number in the account own form', () => {
    expect(readInvoiceWords('TJB-7', teas, 'TJB')).toEqual({ kind: 'open', number: 'TJB-00007' });
    expect(readInvoiceWords('#12', teas, 'TJB')).toEqual({ kind: 'open', number: 'TJB-00012' });
    expect(readInvoiceNumber('ab 3', 'AB')).toBe('AB-00003');
    expect(readInvoiceNumber('#3', null)).toBe('00003');
    expect(invoicePrefixOf('TJB-00009')).toBe('TJB');
    expect(invoicePrefixOf('00009')).toBeNull();
  });
  it('says nothing for empty words', () => {
    expect(readInvoiceWords('  ', teas, 'TJB')).toBeNull();
  });
});

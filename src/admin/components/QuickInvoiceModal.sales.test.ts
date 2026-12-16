import { describe, expect, it } from 'vitest';
import type { EligibleSalesProduct } from '../../lib/api';
import type { Product } from '../types';
import {
  buildEligibleQuickInvoiceSuggestions,
  quickInvoiceStockLabel,
  validateQuickInvoiceLinkedItems,
} from './QuickInvoiceModal';

const product = (id: string, name: string): Product => ({
  id, givenName: name, productName: name, type: 'Oolong', status: 'Active', form: 'Loose',
  originCountry: '', originRegion: '', pricePerGramUSD: 0.4, costPerGramUSD: 0,
  costAmount: 0, stockGrams: 999, lowStockThreshold: 0, description: '', tastingNotes: [],
  imageUrl: '', costCurrency: 'USD', quantityPurchased: 0, isPersonal: false,
  canReorder: false, isPublic: false, shownInShop: false,
});

const eligible = (productId: string, overrides: Partial<EligibleSalesProduct> = {}): EligibleSalesProduct => ({
  product_id: productId,
  product_name: productId,
  owner_id: null,
  owner_name: null,
  physical_quantity: 50,
  held_quantity: 8,
  available_quantity: 42,
  price_floor: null,
  grant_id: null,
  permission_reason: 'account_owner',
  ...overrides,
});

describe('Quick Invoice sales eligibility', () => {
  it('projects suggestions only from eligible rows', () => {
    const suggestions = buildEligibleQuickInvoiceSuggestions(
      [product('house', 'House Oolong'), product('private', 'Private Oolong')],
      [eligible('private', { owner_id: 'owner-1', owner_name: 'Mei Lin', available_quantity: 12, price_floor: 0.3 })],
    );

    expect(suggestions.map(suggestion => suggestion.productId)).toEqual(['private']);
    expect(suggestions[0].price).toBe(0.4);
    expect(quickInvoiceStockLabel(suggestions[0].eligibility)).toBe('Mei Lin · 12g available · floor $0.30/g');
  });

  it('never offers a tea kept in the private cabinet', () => {
    const cabinet = { ...product('cabinet', 'Blue Seal'), inventoryPurpose: 'personal' as const, isPersonal: true };
    const suggestions = buildEligibleQuickInvoiceSuggestions([cabinet, product('shop', 'Shop Oolong')], [eligible('cabinet'), eligible('shop')]);
    expect(suggestions.map(suggestion => suggestion.productId)).toEqual(['shop']);
  });

  it('offers puer teas stored as Shou Puer and Sheng Puer, the spellings Stock saves', () => {
    const shou = { ...product('shou', '1980s Guogai Bing'), type: 'Shou Puer' as Product['type'] };
    const sheng = { ...product('sheng', 'Yiwu Raw'), type: 'Sheng Puer' as Product['type'] };
    const suggestions = buildEligibleQuickInvoiceSuggestions([shou, sheng], [eligible('shou'), eligible('sheng')]);
    expect(suggestions.map(suggestion => suggestion.productId)).toEqual(['shou', 'sheng']);
  });

  it('defensively limits malformed eligibility responses to local active products with compatible physical units', () => {
    const draft = { ...product('draft', 'Draft Tea'), status: 'Draft' as const };
    const archived = { ...product('archived', 'Archived Tea'), status: 'Archived' as const };
    const teaware = { ...product('tray', 'Tea Tray'), type: 'Teaware' as const };
    const misc = { ...product('misc', 'Misc Item'), type: 'Misc' as const };
    const missing = { ...product('missing', 'Missing Type'), type: 'MISSING_TYPE' as const };
    const unclassified = { ...product('unclassified', 'Unclassified'), type: '' as Product['type'] };
    const suggestions = buildEligibleQuickInvoiceSuggestions(
      [product('active', 'Active Tea'), draft, archived, teaware, misc, missing, unclassified],
      [eligible('active'), eligible('draft'), eligible('archived'), eligible('tray'), eligible('misc'), eligible('missing'), eligible('unclassified')],
    );
    expect(suggestions.map(suggestion => suggestion.productId)).toEqual(['active']);
  });

  it('links eligible counted teaware at its fixed per-piece price',()=>{
    const tray={...product('tray','Tea Tray'),type:'Teaware' as const,quantityUnits:3,pricePerGramUSD:30,fixedRetailPriceUSD:25};
    const suggestions=buildEligibleQuickInvoiceSuggestions([tray],[eligible('tray',{quantity_unit:'unit',physical_quantity:3,available_quantity:3,price_floor:20})]);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({productId:'tray',unit:'pcs',price:25});
    expect(quickInvoiceStockLabel(suggestions[0].eligibility)).toBe('House stock · 3 pieces available · floor $20.00/piece');
  });
  it('refuses fractional linked pieces, altered linked units, and aggregate over-available pieces',()=>{
    const rows=[eligible('tray',{quantity_unit:'unit',available_quantity:3})];
    expect(validateQuickInvoiceLinkedItems([{name:'Tea Tray',productId:'tray',quantity:1.5,unit:'pcs',price:25}], 'ready',rows)).toContain('whole number of pieces');
    expect(validateQuickInvoiceLinkedItems([{name:'Tea Tray',productId:'tray',quantity:1,unit:'g',price:25}], 'ready',rows)).toContain('counted in pieces');
    expect(validateQuickInvoiceLinkedItems([{name:'Tea Tray',productId:'tray',quantity:4,unit:'pcs',price:25}], 'ready',rows)).toBe('Tea Tray has 3 pieces available; this invoice links 4 pieces.');
  });

  it('labels location-owned inventory as House stock and never uses physical total', () => {
    const row = eligible('house', { physical_quantity: 100, held_quantity: 35, available_quantity: 65 });
    expect(quickInvoiceStockLabel(row)).toBe('House stock · 65g available');
    expect(quickInvoiceStockLabel(row)).not.toContain('100');
  });

  it('blocks repeated linked quantities that exceed aggregate availability', () => {
    const error = validateQuickInvoiceLinkedItems([
      { name: 'House Oolong', productId: 'house', quantity: 7, price: 0.4 },
      { name: 'House Oolong refill', productId: 'house', quantity: 6, price: 0.4 },
    ], 'ready', [eligible('house', { available_quantity: 12 })]);

    expect(error).toBe('House Oolong has 12g available; this invoice links 13g.');
  });

  it('blocks a linked price below its grant floor', () => {
    const error = validateQuickInvoiceLinkedItems(
      [{ name: 'Private Oolong', productId: 'private', quantity: 5, price: 0.29 }],
      'ready',
      [eligible('private', { price_floor: 0.3 })],
    );
    expect(error).toBe('Private Oolong must be priced at $0.30/g or above.');
  });

  it('keeps no-longer-eligible linked items unavailable instead of treating them as custom', () => {
    const error = validateQuickInvoiceLinkedItems(
      [{ name: 'Private Oolong', productId: 'private', quantity: 5, price: 0.4 }],
      'ready',
      [],
    );
    expect(error).toBe('Private Oolong is no longer eligible for linked stock. Choose an eligible product or remove the line.');
  });

  it('fails closed while eligibility is loading or unavailable, but permits custom lines', () => {
    const linked = [{ name: 'House Oolong', productId: 'house', quantity: 5, price: 0.4 }];
    const custom = [{ name: 'Tea service', quantity: 1, price: 20 }];
    expect(validateQuickInvoiceLinkedItems(linked, 'loading', [])).toBe('Sales inventory is still loading. Retry before saving linked stock.');
    expect(validateQuickInvoiceLinkedItems(linked, 'error', [])).toBe('Sales inventory could not be verified. Retry before saving linked stock.');
    expect(validateQuickInvoiceLinkedItems(custom, 'error', [])).toBeNull();
  });
});

it('keeps an eligible unpriced product selectable without inventing a quote', () => {
  const unknown = { ...product('unknown', 'Unknown'), pricePerGramUSD: null };
  const zero = { ...product('zero', 'Zero'), pricePerGramUSD: 0 };
  const suggestions = buildEligibleQuickInvoiceSuggestions([unknown, zero], [eligible('unknown'), eligible('zero')]);
  expect(suggestions.map(suggestion => [suggestion.productId, suggestion.price])).toEqual([['unknown', null], ['zero', 0]]);
});

it('keeps an unavailable prefill blank and accepts explicitly entered zero',async()=>{
 const {quickInvoicePrefillPrice}=await import('./QuickInvoiceModal');
 const unknown={...product('unknown','Unknown'),pricePerGramUSD:null};
 expect(quickInvoicePrefillPrice(undefined,unknown)).toBeNull();
 expect(quickInvoicePrefillPrice(0,unknown)).toBe(0);
 expect(quickInvoicePrefillPrice(undefined,{...unknown,fixedRetailPriceUSD:0})).toBe(0);
 expect(validateQuickInvoiceLinkedItems([{name:'Unknown',productId:'unknown',quantity:1,price:null}], 'ready',[eligible('unknown')])).toContain('valid price');
 expect(validateQuickInvoiceLinkedItems([{name:'Zero',productId:'unknown',quantity:1,price:0}], 'ready',[eligible('unknown')])).toBeNull();
});

it('retains unpriced SKU eligibility while requiring a manual price and its floor', () => {
  const unknown = { ...product('unknown', 'Unknown'), pricePerGramUSD: null };
  const suggestions = buildEligibleQuickInvoiceSuggestions([unknown], [eligible('unknown', { price_floor: 0.3 })]);
  expect(suggestions[0].price).toBeNull();
  const verified = suggestions.map(suggestion => suggestion.eligibility);
  const line = { name: 'Unknown', productId: 'unknown', quantity: 1, price: null };
  expect(validateQuickInvoiceLinkedItems([line], 'ready', verified)).toContain('valid price');
  expect(validateQuickInvoiceLinkedItems([{ ...line, price: 0.2 }], 'ready', verified)).toContain('or above');
  expect(validateQuickInvoiceLinkedItems([{ ...line, price: 0.4 }], 'ready', verified)).toBeNull();
  expect(validateQuickInvoiceLinkedItems([{ ...line, price: 0 }], 'ready', [eligible('unknown')])).toBeNull();
});

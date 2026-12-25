/**
 * What an order request comes to as invoice lines, priced from the shop's own
 * catalogue. The Orders screen's convert and the agent's convert_order_request
 * both ask here, so a request becomes the same order through either door.
 *
 * The amounts the shopper's browser sent are an estimate and never a price.
 */
import { catalogProductIds, inquiryPacking, inquiryPackingLabel, quoteInquiryLine } from './inquiryDomain';
import { accountFreightDefaults, addPricingFields, lookupRateToUsd } from './productPricing';
import { atLinkRate, collectionCartTeas } from './collectionCart';
import { isStoredTeaType } from '../../src/wisdom/vocabulary';
import { ID_LIST, idList } from './idList';

export interface OrderRequestLine {
  product_id: string | null;
  custom_name: string;
  quantity: number;
  quantity_unit: 'g' | 'unit';
  price_at_sale: number;
  /** The tea's own name, without its pack. */
  name: string;
}

export async function priceOrderRequest(
  env: { DB: D1Database }, accountId: string, rawItems: unknown,
): Promise<{ items: Array<Record<string, any>>; lines: OrderRequestLine[] } | { error: string }> {
  let items: Array<Record<string, any>> = [];
  try {
    const parsed = JSON.parse(String(rawItems || '[]'));
    if (Array.isArray(parsed)) items = parsed.filter(item => item && typeof item === 'object');
  } catch {
    items = [];
  }
  if (items.length === 0) return { error: 'This request has no items to price.' };

  // Use the same catalogue data and pack arithmetic as the storefront. A client
  // amount is an estimate, never authority to set an invoice's price.
  const productIds = catalogProductIds(items);
  const [productRows, rateRows] = await Promise.all([
    productIds.length ? env.DB.prepare(
      `SELECT p.*, COALESCE(tp.form, p.form) AS form
         FROM products p LEFT JOIN tea_profiles tp ON tp.id = 'prof_' || p.id
        WHERE p.account_id = ? AND p.id IN ${ID_LIST}`
    ).bind(accountId, idList(productIds)).all() : Promise.resolve({ results: [] }),
    env.DB.prepare('SELECT currency, rate_to_usd FROM exchange_rates').all(),
  ]);
  const rates = new Map<string, number>((rateRows.results as any[]).map(row => [row.currency, row.rate_to_usd]));
  const freightDefaults = await accountFreightDefaults(env, accountId, rates);
  const products = new Map<string, Record<string, any>>();
  for (const row of (productRows.results ?? []) as Array<Record<string, any>>) {
    const priced = addPricingFields(row, rates, freightDefaults);
    const currency = String(row.cost_currency || '').trim();
    const missingRate = currency && currency.toUpperCase() !== 'UNK' && !lookupRateToUsd(rates, currency);
    // addPricingFields' browse fallback is zero; an invoice must not turn an
    // unknown cost/rate into a pack charged only for handling.
    if (row.fixed_retail_price_usd==null&&(row.cost_amount == null || missingRate)) priced.retail_price_per_gram_usd = null;
    products.set(row.id as string, priced);
  }

  // A line added from a collection link keeps the link's price (collectionCart.ts).
  const fromLinks = await collectionCartTeas(env.DB, accountId, items);
  const linkRate = (item: Record<string, any>) => typeof item.collectionSlug === 'string' ? fromLinks.get(String(item.id || ''))?.pricePerGram ?? null : null;
  try {
    const lines = items.map((item): OrderRequestLine => {
      const packing = inquiryPacking(item);
      if (!packing) throw new Error('This request contains an invalid pack quantity.');
      const quantity = packing.packGrams * packing.packs;
      const product = products.get(String(item.id || ''));
      const name = String(product?.given_name || product?.product_name || item.name || 'Item');
      const linked = product && (isStoredTeaType(String(product.type || ''))||product.type==='Teaware');
      return {
        product_id: linked ? String(product.id) : null,
        custom_name: `${name} (${inquiryPackingLabel({ ...item, category: product?.type === 'Teaware' ? 'ware' : item.category })})`,
        quantity,
        quantity_unit: product?.type === 'Teaware' ? 'unit' : 'g',
        name,
        price_at_sale: !product ? 0
          : quoteInquiryLine(item, linkRate(item) != null ? atLinkRate(product, linkRate(item)!) : product) / quantity,
      };
    });
    return { items, lines };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not price this request.' };
  }
}

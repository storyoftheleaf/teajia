/**
 * The made-up buyer, seller details and invoice this journey is walked with.
 * The two teas are read from the shop's own public list so the screens look
 * as a buyer's do; every person, number, price and payment detail is invented.
 */
import { q, sql } from './walk.mjs';

export const BUYER = { name: 'Rosa Lindqvist', email: 'rosa@sandbox.test' };
export const TOKEN = 'c'.repeat(32);
export const NUMBER = 'PRACTICE-104';
const BALI = 'acc_teajia_bali';
const TEAS = [
  { slugOrName: 'Jilong Kan Mother Tree', grams: 50, perGram: 0.82 },
  { slugOrName: 'Organic Liu Bao Grade 5', grams: 100, perGram: 0.33 },
];
export const SHIPPING = 18;
export const TOTAL = TEAS.reduce((sum, tea) => sum + tea.grams * tea.perGram, SHIPPING);

export async function seed() {
  const answer = await fetch('https://www.teajia.com/api/products/public');
  if (!answer.ok) throw new Error(`The public tea list answered ${answer.status}`);
  const list = await answer.json();
  const products = Array.isArray(list) ? list : list.products;
  const teas = TEAS.map(want => {
    const tea = products.find(item => item.given_name === want.slugOrName);
    if (!tea) throw new Error(`${want.slugOrName} is not in the shop today: choose another tea`);
    return { ...tea, ...want };
  });
  const columns = ['id', 'slug', 'type', 'form', 'given_name', 'chinese_name', 'product_name', 'year', 'origin_country', 'origin_region', 'description', 'tasting_notes', 'image_url', 'additional_images', 'lore', 'terroir', 'tasting', 'cultivar'];
  const cell = value => q(value && typeof value === 'object' ? JSON.stringify(value) : value ?? null);
  // A new order each time: one that was already taken out of stock is never taken twice.
  const invoice = `pb-invoice-${Date.now()}`;
  // Rosa is a newcomer each time: an account an earlier walk made steps aside.
  sql(`BEGIN;
    DELETE FROM verification_challenges WHERE contact_normalized = '${BUYER.email}';
    UPDATE users SET email = id || '@earlier.sandbox.test' WHERE email = '${BUYER.email}';
    DELETE FROM payment_share_links WHERE token = '${TOKEN}';
    DELETE FROM payment_methods WHERE id LIKE 'pb-%';
    UPDATE invoices SET deleted_at = datetime('now') WHERE account_id = '${BALI}' AND id != '${invoice}' AND deleted_at IS NULL;
    UPDATE accounts SET name = 'Teajia, practice', whatsapp_number = '+12025550104' WHERE id = '${BALI}';
    UPDATE users SET name = 'Adrian' WHERE id = 'sandbox-operator';
    UPDATE contributors SET display_name = 'Adrian', business_name = 'Teajia', is_published = 1 WHERE id = 'ft-host';
    INSERT OR IGNORE INTO contributor_accounts (contributor_id, account_id) VALUES ('ft-host', '${BALI}');
    INSERT INTO payment_methods (id, contributor_id, account_id, method_type, label, recipient_name, account_identifier, instructions, position, is_published)
      VALUES ('pb-bank', 'ft-host', NULL, 'bank_transfer', 'Bank transfer', 'Practice Account', '0000 0000 0000', 'Put the invoice number on the transfer.', 0, 1);
    ${teas.map(tea => `INSERT OR IGNORE INTO products (${columns.join(', ')}, account_id, status, is_public, shown_in_shop, catalog_visible, stock_grams, cost_amount, cost_currency, cost_currency_source, fixed_retail_price_usd)
      VALUES (${columns.map(name => cell(tea[name])).join(', ')}, '${BALI}', 'Active', 1, 1, 1, 400, 100, 'Yuan', 'stated', ${tea.perGram});`).join('\n')}
    UPDATE products SET stock_grams = 400, status = 'Active' WHERE account_id = '${BALI}' AND id IN (${teas.map(tea => q(tea.id)).join(', ')});
    INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name, sold_by_user_id, display_currency, shipping_cost_usd, created_at)
      VALUES ('${invoice}', '${BALI}', '${NUMBER}', 'Pending', 'unpaid', ${q(BUYER.name)}, 'sandbox-operator', 'USD', ${SHIPPING}, datetime('now'));
    ${teas.map((tea, i) => `INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale, quantity_unit) VALUES ('${invoice}-line-${i}', '${BALI}', '${invoice}', ${q(tea.id)}, ${tea.grams}, ${tea.perGram}, 'g');`).join('\n')}
    INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token) VALUES ('${invoice}-link', '${BALI}', 'ft-host', '${invoice}', '${TOKEN}');
  COMMIT;`);
  return teas;
}
export const INVOICE_PATH = `/people/ft-host/pay?account=bali&amount=${TOTAL.toFixed(2)}&currency=USD&reference=${NUMBER}&t=${TOKEN}`;

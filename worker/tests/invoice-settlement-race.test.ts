import { afterEach, describe, expect, it } from 'vitest';
import { loadInvoiceLedgerTotals, loadLedgerInvoice, reconcileLedgerWithColumn } from '../src/invoiceDomain';
import { SqliteD1, seedIdentity } from './helpers/sqliteD1';

/**
 * An order can be marked paid on the invoice before the payment ledger holds a
 * row for it. The first ledger write then records that money. Two writes at the
 * same moment used to record it twice, and a cancelled order would then have
 * said twice the money was due back.
 */
const databases: SqliteD1[] = [];
afterEach(() => { for (const db of databases.splice(0)) db.close(); });

function paidOnTheInvoiceOnly() {
  const db = new SqliteD1('schema');
  databases.push(db);
  seedIdentity(db, { userId: 'owner', accountId: 'shop' });
  db.exec(`INSERT INTO invoices(id,account_id,invoice_number,status,payment_status) VALUES('invoice','shop','TEST-001','Pending','paid');
    INSERT INTO invoice_line_items(id,account_id,invoice_id,custom_name,quantity,price_at_sale) VALUES('line','shop','invoice','Made-up tea',1,40)`);
  const env = { DB: db as any };
  const confirmed = () => db.sqlite.prepare("SELECT amount_usd FROM invoice_payments WHERE status='confirmed'").all().map(row => row.amount_usd);
  return { db, env, confirmed };
}

describe('money marked on the invoice enters the payment ledger once', () => {
  it('records it once when two actions arrive together', async () => {
    const { env, confirmed } = paidOnTheInvoiceOnly();
    const invoice = (await loadLedgerInvoice(env, 'invoice', 'shop'))!;
    await Promise.all([reconcileLedgerWithColumn(env, invoice), reconcileLedgerWithColumn(env, invoice)]);
    expect(confirmed()).toEqual([40]);
    expect((await loadInvoiceLedgerTotals(env, ['invoice'])).get('invoice')!.paid_usd).toBe(40);
  });

  it('still records only the shortfall beside an earlier part payment', async () => {
    const { db, env, confirmed } = paidOnTheInvoiceOnly();
    db.exec("INSERT INTO invoice_payments(id,invoice_id,account_id,amount_usd,status,claimed_by,claimed_at,confirmed_at) VALUES('part','invoice','shop',15,'confirmed','operator',datetime('now'),datetime('now'))");
    const invoice = (await loadLedgerInvoice(env, 'invoice', 'shop'))!;
    await reconcileLedgerWithColumn(env, invoice);
    expect(confirmed()).toEqual([15, 25]);
  });
});

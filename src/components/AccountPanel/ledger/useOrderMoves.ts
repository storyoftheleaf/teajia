// What pressing an order's button on Your Table does: the same writes Sales
// makes, one a kind, one at a time or several together. A done row stays where
// it is, dimmed, until its pile is left, so nothing jumps under the thumb.
import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';
import type { AttentionItem } from '../../../lib/attentionTypes';
import { doneWords, needsStock } from '../../../admin/components/today/todayWords';
import { itemKey } from './piles';

/** Every list an order's move changes, so Sales, Your Table and the counts agree. */
const SETTLE_KEYS = [['panel-invoice-counts'], ['panel-attention'], ['orders'], ['invoice-row'], ['invoice-payments'], ['send-record'], ['invoices-pending-summary'], ['invoices-claims-summary'], ['admin-inquiries'], ['inquiries-new-count']];

async function act(item: AttentionItem): Promise<string | undefined> {
  const invoice = item.invoice_id ?? item.id;
  if (item.kind === 'claim') await api.invoicePayments.confirm(item.id);
  else if (item.note) await api.inquiries.updateStatus(item.id, 'replied');
  else if (item.kind === 'request') return (await api.inquiries.convert(item.id)).invoice_number;
  else if (item.kind === 'unpriced') await api.invoices.update(invoice, { status: 'Pending' });
  else if (needsStock(item)) {
    const result = await api.rpc.retryPaidStock(invoice);
    if (result.stock.state !== 'deducted' && result.stock.state !== 'already_deducted') throw new Error('The stock could not be taken. Open the order in Sales to see why.');
  } else if (item.kind === 'unsent') await api.rpc.shipInvoice(invoice);
  return undefined;
}

export const errorWords = (failure: unknown) => (failure instanceof Error && failure.message ? failure.message : 'That did not go through. Try again.');

export interface OrderMoves {
  /** The orders to draw: what the shop reads now, and what was just done here. */
  hold: (items: AttentionItem[]) => AttentionItem[];
  done: ReadonlyMap<string, { item: AttentionItem; words: string }>;
  busy: ReadonlySet<string>;
  failed: ReadonlyMap<string, string>;
  run: (item: AttentionItem) => Promise<boolean>;
  /** One after another, so one refusal never hides the rest. Answers how many did not go through. */
  runAll: (items: AttentionItem[]) => Promise<number>;
  markDone: (item: AttentionItem, words: string) => void;
  fail: (item: AttentionItem, failure: unknown) => void;
  settle: () => void;
  /** Leaving a pile puts its finished rows away. */
  tidy: () => void;
}

export function useOrderMoves(): OrderMoves {
  const queryClient = useQueryClient();
  const [done, setDone] = React.useState<OrderMoves['done']>(new Map());
  const [busy, setBusy] = React.useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = React.useState<ReadonlyMap<string, string>>(new Map());
  // A paid order whose stock was just taken stays on its row, now ready to send.
  const [taken, setTaken] = React.useState<ReadonlySet<string>>(new Set());

  const settle = React.useCallback(() => { for (const queryKey of SETTLE_KEYS) void queryClient.invalidateQueries({ queryKey }); }, [queryClient]);
  const markDone = React.useCallback((item: AttentionItem, words: string) => setDone(current => new Map(current).set(itemKey(item), { item, words })), []);
  const fail = React.useCallback((item: AttentionItem, failure: unknown) => setFailed(current => new Map(current).set(itemKey(item), errorWords(failure))), []);
  const tidy = React.useCallback(() => { setDone(new Map()); setFailed(new Map()); }, []);

  const one = async (item: AttentionItem) => {
    const key = itemKey(item);
    setBusy(current => new Set(current).add(key));
    setFailed(current => { const next = new Map(current); next.delete(key); return next; });
    try {
      const made = await act(item);
      if (needsStock(item)) setTaken(current => new Set(current).add(key));
      else markDone(item, doneWords(item, made));
      return true;
    } catch (failure) {
      fail(item, failure);
      return false;
    } finally {
      setBusy(current => { const next = new Set(current); next.delete(key); return next; });
    }
  };

  return {
    hold: items => {
      const now = new Set(items.map(itemKey));
      return [
        ...items.map(item => (taken.has(itemKey(item)) ? { ...item, stock_taken: true } : item)),
        ...[...done.values()].filter(({ item }) => !now.has(itemKey(item))).map(({ item }) => item),
      ];
    },
    done, busy, failed, markDone, fail, settle, tidy,
    run: async item => { const went = await one(item); settle(); return went; },
    runAll: async items => {
      let missed = 0;
      for (const item of items) if (!await one(item)) missed += 1;
      settle();
      return missed;
    },
  };
}

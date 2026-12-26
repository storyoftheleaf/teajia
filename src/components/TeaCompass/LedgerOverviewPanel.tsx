import React from 'react';
import { ArrowDownLeft, ArrowUpRight, ShoppingBag } from 'lucide-react';
import { useLedgerStore } from '../../lib/ledgerStore';
import { useAppStore } from '../../lib/store';

/** Ways to start an order, a note or a sale on this device. What was spent is counted in On the way (`WaySpending`), from every order the shop has. */
export const LedgerOverviewPanel: React.FC = () => {
  const createTransaction = useLedgerStore((s) => s.createTransaction);
  const openPurchaseOrder = useAppStore((s) => s.openPurchaseOrder);
  return (
    <aside aria-label="Start an order, note or sale" className="flex h-full flex-col gap-3 overflow-y-auto p-4">
      <div className="flex flex-wrap gap-x-3">
        <button type="button" onClick={() => openPurchaseOrder()} className="tap-target inline-flex min-h-tap items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text">
          <ShoppingBag size={13} aria-hidden="true" /> Purchase Order Builder
        </button>
        <button type="button" onClick={() => createTransaction('purchase', '', 'NT')} className="tap-target inline-flex min-h-tap items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text">
          <ArrowDownLeft size={13} aria-hidden="true" /> Quick Note
        </button>
        <button type="button" onClick={() => createTransaction('sale', '', 'USD')} className="tap-target inline-flex min-h-tap items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text">
          <ArrowUpRight size={13} aria-hidden="true" /> Quick Sale
        </button>
      </div>
    </aside>
  );
};

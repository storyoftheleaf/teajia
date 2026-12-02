import React from 'react';
import { ArrowLeft } from 'lucide-react';
import type { LedgerTransaction } from '../../lib/ledgerStore';
import type { TeaCompassEntry } from './types';
import { SampleLabelSheet, type LabelItem } from '../../samples/SampleLabelSheet';

/** Where a tea's tag opens when scanned: the tea's own panel in Curate's Library. */
export function teaTagUrl(origin: string, entryId: string): string {
  return `${origin}/admin/compass?tab=library&entry=${encodeURIComponent(entryId)}`;
}

/** One tag per tea on the order (a tea on two lines gets one tag; the count is chosen on the sheet). */
export function tagItemsFor(transaction?: LedgerTransaction, entries?: readonly TeaCompassEntry[]): LabelItem[] {
  const seen = new Set<string>();
  const items: LabelItem[] = transaction
    ? transaction.items.filter(item => item.compassEntryId).map(item => ({
      id: item.compassEntryId!, name: item.name, chineseName: item.chineseName, type: item.type, year: item.year,
    }))
    : (entries ?? []).map(entry => ({
      id: entry.id, name: entry.name || 'Unnamed', chineseName: entry.chineseName, type: entry.type, year: entry.year, originRegion: entry.originRegion,
    }));
  return items.filter(item => !seen.has(item.id) && !!seen.add(item.id));
}

interface TeaTagSheetProps {
  /** Print tags for the teas on a supplier order */
  transaction?: LedgerTransaction;
  /** Print tags for specific Curate teas */
  entries?: TeaCompassEntry[];
  onClose: () => void;
}

/**
 * Tea tags: a sheet of QR labels for the teas on an order, as many of each as
 * asked for (Adrian, 2026-12-02: "create sheets by selecting which ones I want
 * and how many of each"). Scanning a tag opens that tea in Curate. The labels
 * are the shared label sheet the sample batches print with.
 */
export const TeaTagSheet: React.FC<TeaTagSheetProps> = ({ transaction, entries, onClose }) => {
  const items = tagItemsFor(transaction, entries);
  const origin = window.location.origin;
  return (
    <div className="fixed inset-0 z-modal bg-tea-bg flex flex-col" role="dialog" aria-label="Tea tags">
      <div className="flex-shrink-0 bg-tea-bg/95 backdrop-blur-sm px-4 py-3 flex items-center gap-3 border-b border-tea-border">
        <button type="button" onClick={onClose} className="tap-target min-h-tap flex items-center gap-1.5 text-tea-text-sec hover:text-tea-text transition-colors" aria-label="Back to the order">
          <ArrowLeft size={18} aria-hidden="true" />
          <span className="text-ui-12">Back</span>
        </button>
        <span className="text-ui-16 font-medium text-tea-text ml-1">Tea tags</span>
      </div>
      <div className="flex-1 overflow-auto pb-nav-gap">
        <SampleLabelSheet samples={items} copies showSetName={transaction?.counterpartyName || undefined}
          qrUrlFor={item => teaTagUrl(origin, item.id)} qrSays="Scan a tag to open the tea in Curate" />
      </div>
    </div>
  );
};

export default TeaTagSheet;

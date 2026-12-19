import React, { useEffect, useState } from 'react';
import { Loader2, Undo2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, api } from '../../../lib/api';
import { UNDO_MESSAGES, UNDO_REASON, undoEndsAt, type UndoRefusal } from '../../../../shared/stockUndo';

/**
 * The tea's latest stock change, with Undo while it can still be taken back
 * (shared/stockUndo.ts). Read from the stock history, so it is there again
 * when the panel is closed and opened within the window.
 */
export const StockUndoLine: React.FC<{
  productId: string;
  unit: 'g' | 'unit';
  onUndone: (afterBalance: number) => Promise<void> | void;
}> = ({ productId, unit, onUndone }) => {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const latest = useQuery({
    queryKey: ['stock_ledger', productId, 1, 0],
    queryFn: () => api.stockLedger.list(productId, 1, 0),
  });
  const row = latest.data?.entries?.[0];
  const endsAt = row ? undoEndsAt(row) : null;
  const open = endsAt !== null && now < endsAt;

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [open]);

  if (!row || (!open && !error)) return null;
  if (row.reason === UNDO_REASON) return null;

  const delta = Number(row.delta);
  const label = String(row.movement_type || '').replace('_', ' ');
  const amount = `${delta > 0 ? '+' : '−'}${Math.abs(delta)}${unit === 'unit' ? ' units' : 'g'}`;
  const until = endsAt ? new Date(endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';

  const undo = async () => {
    setBusy(true); setError('');
    try {
      const result = await api.stockMovements.undo(String(row.id));
      await onUndone(Number(result.after_balance));
      await latest.refetch();
    } catch (caught) {
      const code = caught instanceof ApiError ? caught.data?.code as UndoRefusal | undefined : undefined;
      setError(code && UNDO_MESSAGES[code] ? UNDO_MESSAGES[code] : (caught as Error)?.message || 'Undo did not go through.');
    } finally { setBusy(false); }
  };

  return (
    <div aria-live="polite" className="rounded-md border border-tea-border bg-tea-surface px-3 py-2 text-ui-12">
      {open && <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-tea-text-sec">
          <span className="capitalize">{label}</span> <span className="tabular-nums text-tea-text">{amount}</span> · until {until}
        </span>
        <button type="button" onClick={undo} disabled={busy} className="btn-secondary tap-target inline-flex items-center gap-1.5">
          {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Undo2 size={14} aria-hidden="true" />} Undo
        </button>
      </div>}
      {error && <p role="alert" className="mt-1 text-tea-error">{error}</p>}
    </div>
  );
};

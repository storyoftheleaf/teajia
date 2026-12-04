import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';
import type { InvoiceStockPlaces as Data } from '../../../lib/stockPlacesApi';

export const invoiceStockPlacesKey = (invoiceId: string) => ['invoice_stock_places', invoiceId] as const;

/**
 * Where each tea on an invoice is taken from, for the shop only (Adrian,
 * 2026-12-04). Each line quietly says "from The shop": the place chosen, or
 * else the place holding the most of it. One tap changes it until the paid
 * invoice takes its stock (worker/src/invoiceStockPlaces.ts). Shown only when
 * the shop keeps stock in more than one place.
 */
export const InvoiceStockPlaces: React.FC<{ invoiceId: string; className?: string }> = ({ invoiceId, className = '' }) => {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const query = useQuery({ queryKey: invoiceStockPlacesKey(invoiceId), queryFn: () => api.stockPlaces.forInvoice(invoiceId) });
  const data = query.data;
  if (!data || !Array.isArray(data.places) || data.places.length < 2 || !Array.isArray(data.lines) || data.lines.length === 0) return null;

  const choose = async (lineId: string, placeId: string) => {
    setSaving(lineId); setError('');
    try {
      const next: Data = await api.stockPlaces.chooseForLine(invoiceId, lineId, placeId);
      queryClient.setQueryData(invoiceStockPlacesKey(invoiceId), next);
    } catch (caught) {
      setError((caught as Error)?.message || 'The place was not saved.');
      void query.refetch();
    } finally { setSaving(null); }
  };

  const nameOf = (placeId: string | null) => data.places.find(place => place.id === placeId)?.name ?? 'Not placed';
  const unitWord = (unit: 'g' | 'unit') => (unit === 'unit' ? ' pieces' : 'g');

  return (
    <section className={className} aria-label="Where the teas come from">
      <ul className="space-y-1.5">
        {data.lines.map(line => (
          <li key={line.line_id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-ui-12">
            <span className="min-w-0 text-tea-text-sec">
              <span className="text-tea-text">{line.name}</span> <span className="tabular-nums">{line.quantity}{unitWord(line.unit)}</span>
            </span>
            {data.taken ? (
              <span className="text-tea-text-sec">from {nameOf(line.place_id)}</span>
            ) : (
              <label className="inline-flex items-center gap-1.5 text-tea-text-sec">
                from
                <select
                  aria-label={`Where ${line.name} comes from`}
                  value={line.place_id ?? ''}
                  disabled={saving === line.line_id}
                  onChange={event => { void choose(line.line_id, event.target.value); }}
                  className="admin-input tap-target py-1 text-ui-12"
                >
                  {!line.place_id && <option value="">Not placed</option>}
                  {data.places.map(place => {
                    const held = line.at.find(at => at.place_id === place.id)?.amount ?? 0;
                    return <option key={place.id} value={place.id}>{place.name} · {held}{unitWord(line.unit)}</option>;
                  })}
                </select>
              </label>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-1 text-ui-12 text-tea-error">{error}</p>}
    </section>
  );
};

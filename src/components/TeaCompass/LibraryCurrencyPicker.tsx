import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useRates } from '../../admin/hooks/useAdminData';
import { SHOP_CURRENCY_KEYS, isoCurrencyCode, rateToUsd } from '../../lib/currency';
import { BottomSheet, SheetOption } from '../shared/BottomSheet';
import { LIBRARY_PRICE_KEY, type LibraryPricePreference } from './libraryPriceDisplay';

/** The price-currency choice for Library cards. `row` draws it as a line in a
 * sheet (the Library's View sheet) instead of the square $ button. */
export function LibraryCurrencyPicker({ preference, onChange, row = false }: { preference: LibraryPricePreference; onChange: (next: LibraryPricePreference) => void; row?: boolean }) {
  const [open, setOpen] = useState(false);
  const { data: rates = [] } = useRates();
  const code = preference.currency === 'source' ? null : isoCurrencyCode(preference.currency);
  const symbol = code ? new Intl.NumberFormat('en-US', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find(part => part.type === 'currency')?.value ?? code : '¤';
  return <>
    {row ? <button type="button" className="tap-target flex min-h-tap w-full items-center justify-between gap-3 border-b border-tea-border py-2 text-left text-ui-14 text-tea-text" aria-label="Price display settings" onClick={() => setOpen(true)}>
      <span>Prices in</span>
      <span className="flex items-center gap-1 text-ui-13 text-tea-text-sec">{code ?? 'Original currency'}<ChevronRight size={14} aria-hidden="true" /></span>
    </button> : <button type="button" className="flex h-11 min-w-tap shrink-0 items-center justify-center rounded-md border border-tea-border bg-tea-surface px-2 text-ui-17 text-tea-text hover:bg-tea-elevated" aria-label="Price display settings" title={`Display currency: ${code ?? 'Original currency'}`} onClick={() => setOpen(true)}>{symbol}</button>}
    <BottomSheet open={open} onOpenChange={setOpen} title="Price display">
      <div className="grid grid-cols-2 gap-1 pb-4" aria-label="Price display currency">
        {['source', ...SHOP_CURRENCY_KEYS.filter(currency => currency !== 'UNK')].map(currency => <SheetOption key={currency}
          label={currency === 'source' ? 'Original currency' : isoCurrencyCode(currency)}
          hint={currency === 'source' ? 'As quoted by the supplier' : currency !== 'USD' && rateToUsd(rates, currency) == null ? 'Rate unavailable' : undefined}
          selected={preference.currency === currency}
          onSelect={() => {
            const next = { ...preference, currency };
            onChange(next);
            try { localStorage.setItem(LIBRARY_PRICE_KEY, JSON.stringify(next)); } catch { /* Selection works without storage. */ }
            setOpen(false);
          }} />)}
      </div>
    </BottomSheet>
  </>;
}

import React from 'react';
import { useAppStore } from '../../lib/store';
import { useShopPrice } from './shopPrice';
import type { Currency } from '../../admin/types';

/**
 * The currency every figure on the page is quoted in, named once and
 * changeable there.
 *
 * The order panel used to print the currency on each of eleven figures, which
 * is a word the reader chose themselves read back at them eleven times, and it
 * held the numbers apart so no two of them started in the same place. Naming
 * it once beside the heading frees the columns to line up, and makes the one
 * place it is said the one place it can be changed.
 *
 * The change is page-wide, not panel-wide: this writes the same store field
 * the cart and the admin bar already read, so a reader who switches here meets
 * the same currency in the basket and on the next tea they open.
 *
 * The native select provides keyboard and touch behavior. Where the browser
 * supports styling its picker, the options open clear of the amount rows.
 */
export const ShopCurrencyPicker: React.FC<{ className?: string }> = ({ className }) => {
  const { code: currency, currencyCodes: codes } = useShopPrice();
  const setCurrency = useAppStore(s => s.setCurrency);

  return (
    /* The visible control is a chip the size of the label beside it; the
       select itself is a transparent 44px pad laid over it, because the tap
       floor is 44 and a 44px-tall select would set the height of the whole
       heading row it sits in. */
    <span className={`relative inline-flex shrink-0 items-center border border-tea-border px-1.5 py-[3px] transition-colors hover:border-tea-gold/40 focus-within:border-tea-gold ${className ?? ''}`}>
      <span className="pointer-events-none font-sans text-ui-10 uppercase tracking-[0.14em] text-tea-text-sec">
        {currency}
      </span>
      <span aria-hidden="true" className="pointer-events-none ml-1 font-sans text-ui-8 text-tea-text-dim">
        {'\u25BE'}
      </span>
      <select
        value={currency}
        onChange={e => setCurrency(e.target.value as Currency)}
        onKeyDown={event => {
          if (event.key === 'Escape' && CSS.supports('selector(:open)') && event.currentTarget.matches(':open')) {
            event.stopPropagation();
          }
        }}
        aria-label="Currency for every price on this page"
        className="shop-currency-select absolute left-1/2 top-1/2 h-[44px] min-w-tap -translate-x-1/2 -translate-y-1/2 cursor-pointer appearance-none border-0 bg-transparent p-0 text-ui-10 opacity-0 outline-none"
        style={{ width: '100%' }}
      >
        {codes.map(code => (
          <option key={code} value={code}>
            {code}
          </option>
        ))}
      </select>
    </span>
  );
};

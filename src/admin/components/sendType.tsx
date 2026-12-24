import React from 'react';

/**
 * The small type the Sales list shares between its index, its sheet and the
 * record: the shop's spaced capitals, in the two sizes the shop uses them
 * (TeaInventory's filter words, TeaWeighControl's "Weigh").
 */
export const CAPS = 'font-sans text-ui-10 uppercase tracking-[0.15em]';
export const MICRO = 'font-sans text-ui-9 uppercase tracking-[0.12em]';
/** A line of what happened, as the shop sets a tea's note. */
export const NOTE = 'font-body italic leading-snug text-tea-text-sec';

export const Dot: React.FC = () => <span className="px-1.5 text-tea-text-dim" aria-hidden>&middot;</span>;

/**
 * Something that waits on the seller. Told apart by shape as well as colour:
 * what is settled is an italic sentence or dim capitals, what waits is upright
 * gold capitals.
 */
export const Waits: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className={`${MICRO} not-italic text-tea-gold dark:text-tea-gold-lt`}>{children}</span>
);

export const usd = (n: number) => `$${n.toFixed(2)}`;

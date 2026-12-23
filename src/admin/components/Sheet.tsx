import React from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { Button } from '../../components/shared/Button';
import { CAPS, NOTE } from './sendType';

/**
 * One thing written out the way an invoice reads: what it is and its number,
 * who it is for, its parts under hairlines, and what can be done with it.
 * Beside the index on a wide screen, under its row on a phone. The Sales list
 * and Sales both write their sheets with it.
 */

type ButtonProps = Omit<React.ComponentProps<typeof Button>, 'variant'>;

/** An action as a word in spaced capitals. `strong` is the one that answers what waits. */
export const ActionWord: React.FC<ButtonProps & { strong?: boolean }> = ({ strong, className = '', children, ...rest }) => (
  <Button variant="plain" type="button" {...rest}
    className={`flex min-h-tap items-center ${CAPS} ${strong ? 'text-tea-gold-lt' : 'text-tea-text-sec'} transition-colors hover:text-tea-gold-lt focus:outline-none focus-visible:text-tea-gold-lt disabled:opacity-50 ${className}`}>
    {children}
  </Button>
);

/** The one boxed control on a surface, as the shop boxes its price. */
export const BoxAction: React.FC<ButtonProps> = ({ className = '', children, ...rest }) => (
  <Button variant="plain" type="button" {...rest}
    className={`inline-flex min-h-9 items-center gap-1.5 border border-tea-border px-3.5 ${CAPS} text-tea-text transition-colors hover:border-tea-gold/50 focus:outline-none focus-visible:border-tea-gold/50 disabled:opacity-50 ${className}`}>
    {children}
  </Button>
);

/** Something did not go through: the sentence, then the one word that tries again. The same line everywhere. */
export const Trouble: React.FC<{ children: React.ReactNode; onRetry?: () => void; detail?: string; className?: string }> = ({ children, onRetry, detail, className = '' }) => (
  <div role="alert" className={`flex flex-wrap items-center gap-x-4 ${className}`}>
    <p className="font-body text-ui-13 italic leading-snug text-tea-text">{children}</p>
    {onRetry && <ActionWord strong onClick={onRetry}>Try again</ActionWord>}
    {detail && <span className="sr-only">{detail}</span>}
  </div>
);

export const Sheet: React.FC<{
  kind: string;
  refText?: React.ReactNode;
  refIsFigure?: boolean;
  title: React.ReactNode;
  /** The title is a way through to the person's own page. */
  titleLink?: { title: string; onClick: () => void };
  sub?: React.ReactNode;
  /** The next move on something that waits. It sits in a band under the name. */
  next?: React.ReactNode;
  label?: string;
  className?: string;
  children?: React.ReactNode;
}> = ({ kind, refText, refIsFigure, title, titleLink, sub, next, label, className = '', children }) => (
  <article aria-label={label} className={`overflow-hidden rounded-md border border-tea-border bg-tea-surface ${className}`}>
    <div className="h-px bg-tea-gold/40" aria-hidden />
    <div className="px-5 py-6 sm:px-9 sm:py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className={`${CAPS} shrink-0 text-tea-text-sec`}>{kind}</span>
        {refText && <span className={`min-w-0 text-ui-12 text-tea-text-sec ${refIsFigure ? 'num tabular-nums' : 'font-sans tracking-[0.02em]'}`}>{refText}</span>}
      </div>
      <h2 className="mt-3 font-display text-ui-32 font-normal leading-tight tracking-[0.02em] text-tea-text">
        {titleLink ? (
          <Button variant="plain" type="button" title={titleLink.title} onClick={titleLink.onClick}
            className="group/title inline-flex items-baseline gap-2 text-left hover:text-tea-gold-lt focus:outline-none focus-visible:text-tea-gold-lt">
            {title}
            <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 self-center text-tea-text-dim group-hover/title:text-tea-gold-lt" />
          </Button>
        ) : title}
      </h2>
      {sub && <p className={`${NOTE} mt-1 text-ui-13`}>{sub}</p>}
      {next && <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-md bg-tea-bg px-4 py-3">{next}</div>}
      {children}
    </div>
  </article>
);

export const SheetSection: React.FC<{ label?: string; count?: number; children: React.ReactNode; trailing?: React.ReactNode; className?: string }> = ({ label, count, children, trailing, className = '' }) => (
  <section className={`mt-6 border-t border-tea-border pt-4 ${className}`}>
    {label && (
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 pb-1.5">
        <h3 className={`${CAPS} text-tea-text-sec`}>{label}{count != null && <span className="num pl-2 text-ui-11 tabular-nums tracking-normal text-tea-text-dim">{count}</span>}</h3>
        {trailing}
      </div>
    )}
    {children}
  </section>
);

/** A line of a sheet's list: a name in the display face, an amount after it, a figure at the right. */
export const SheetLine: React.FC<{ name: React.ReactNode; amount?: React.ReactNode; figure?: React.ReactNode; under?: React.ReactNode }> = ({ name, amount, figure, under }) => (
  <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-tea-border py-2.5">
    <span className="min-w-0">
      <span className="font-display text-ui-18 font-medium leading-tight text-tea-text">{name}</span>
      {amount && <span className="num pl-2 text-ui-12 text-tea-text-dim">{amount}</span>}
    </span>
    {figure}
    {under && <span className="flex basis-full flex-wrap items-center gap-x-4 font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">{under}</span>}
  </li>
);

/** A part of a sheet put away under its name, with how it stands said beside it. */
export const SheetFold: React.FC<{ label: string; note?: React.ReactNode; startOpen?: boolean; children: React.ReactNode }> = ({ label, note, startOpen = false, children }) => {
  const [open, setOpen] = React.useState(startOpen);
  return (
    <section className="border-b border-tea-border last:border-b-0">
      <h3>
        <Button variant="plain" type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className="flex min-h-tap w-full items-center gap-3 text-left hover:text-tea-text focus:outline-none focus-visible:text-tea-gold-lt">
          <span className={`${CAPS} text-tea-text-sec`}>{label}</span>
          {note && <span className={`${NOTE} ml-auto min-w-0 truncate text-ui-13`}>{note}</span>}
          <ChevronDown aria-hidden className={`h-3.5 w-3.5 shrink-0 text-tea-text-sec transition-transform ${note ? '' : 'ml-auto'} ${open ? 'rotate-180' : ''}`} />
        </Button>
      </h3>
      {open && <div className="pb-5 pt-1">{children}</div>}
    </section>
  );
};

export const SheetFoot: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-tea-border pt-3">{children}</div>
);

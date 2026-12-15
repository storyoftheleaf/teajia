import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * The Tea details sheet as tinted cards, one per question (Adrian, 2026-12-15:
 * "I like the two structuring and separation. I like the feeling of three").
 * `TeaSheetCard` is one card with its name as a quiet 13 px label (round 6: four sizes on the sheet);
 * `TeaSheetFact` is one fact inside it, a small capital label and a sentence;
 * `Figures` sets every digit in the sheet in the UI font with lining figures on
 * one baseline ("All numbers need to sit on same baseline. The font is wrong").
 */
/**
 * Each card has its own tone so the sheet does not read as one repeated box
 * (Adrian, 2026-12-15: "a little more diversity in sectioning and coloring and
 * clumping while still keeping it elegant"): `plate` the tea itself, a raised
 * surface edged in the tea type's colour; `words` his words, warm gold; `band`
 * the next step and decision, open on the page between hairlines; `ledger`
 * money and travel (the default); `sunken` what it stands on, set into the page;
 * `quiet` orders and files, plain rows with a small title.
 */
export type TeaSheetTone = 'plate' | 'words' | 'band' | 'ledger' | 'sunken' | 'quiet' | 'fold';

/**
 * A folded part (round 8, "One screen"): closed, the card is one line, its name
 * and what is in it; a tap opens it in place. `action` stays on the closed line
 * (the mic on Your words), `aside` shows once it is open.
 */
export type TeaSheetFold = { open: boolean; onToggle: () => void; summary: React.ReactNode; action?: React.ReactNode };

export function TeaSheetCard({ title, aside, id, flush = false, tone = 'ledger', accent, testId, part, fold, children }: {
  title: string;
  /** Which part of the sheet this is, for the phone's order and the jump row (tea, price, next, words, description, stands, orders). */
  part?: string;
  tone?: TeaSheetTone;
  /** The plate's edge colour (the tea type's colour). */
  accent?: string;
  /** Words or buttons at the right of the title (a count, Tag and Share). */
  aside?: React.ReactNode;
  id?: string;
  /** The last rows run to the card's edges (ruled words). */
  flush?: boolean;
  testId?: string;
  fold?: TeaSheetFold;
  children: React.ReactNode;
}) {
  if (fold) return <section id={id} aria-label={title} className="tea-sheet-card tea-sheet-fold" data-tone="fold" data-part={part} data-open={fold.open ? 'true' : undefined} data-testid={testId}>
    <div className="tea-sheet-fold__row">
      <button type="button" className="tea-sheet-fold__toggle" aria-expanded={fold.open} onClick={fold.onToggle}>
        <span className="tea-sheet-fold__words">
          <span className="tea-sheet-fold__title">{title}</span>
          {!fold.open && <span className="tea-sheet-fold__sum">{fold.summary}</span>}
        </span>
        {!fold.action && <ChevronDown size={16} aria-hidden="true" className={`tea-sheet-fold__chev${fold.open ? ' rotate-180' : ''}`} />}
      </button>
      {fold.open && aside ? <div className="tea-sheet-card__aside">{aside}</div> : null}
      {fold.action}
    </div>
    {fold.open && <div className="tea-sheet-fold__body">{children}</div>}
  </section>;
  return <section id={id} aria-label={title} className={`tea-sheet-card${flush ? ' tea-sheet-card--flush' : ''}`} data-tone={tone} data-part={part} data-testid={testId}
    style={accent ? { '--tea-sheet-accent': accent } as React.CSSProperties : undefined}>
    <div className="tea-sheet-card__head">
      <h3 className="tea-sheet-card__q">{title}</h3>
      {aside && <div className="tea-sheet-card__aside">{aside}</div>}
    </div>
    {children}
  </section>;
}

/** One fact: a small capital label, the sentence, and a right arrow when the row opens its own page. */
export function TeaSheetFact({ label, children, to, onSelect, ariaLabel, testId, wide = false }: {
  label: string;
  /** A long label takes the width it needs ("Not yet explained"). */
  wide?: boolean;
  children: React.ReactNode;
  /** The row's own page; the arrow at the right opens it. */
  to?: string;
  onSelect?: () => void;
  ariaLabel?: string;
  testId?: string;
}) {
  const arrow = <ChevronRight size={15} aria-hidden="true" />;
  return <div className={`tea-sheet-fact${wide ? ' tea-sheet-fact--wide' : ''}`} data-testid={testId}>
    <span className="tea-sheet-fact__label">{label}</span>
    <div className="tea-sheet-fact__read">{children}</div>
    {to ? <Link to={to} className="tea-sheet-fact__go tap-target" aria-label={ariaLabel ?? `Open ${label.toLowerCase()}`}>{arrow}</Link>
      : onSelect ? <button type="button" className="tea-sheet-fact__go tap-target" aria-label={ariaLabel ?? `Open ${label.toLowerCase()}`} onClick={onSelect}>{arrow}</button> : null}
  </div>;
}

/** A word in a sentence that opens a pick sheet: dotted when it can change, solid when its Wisdom page is written, a gold "Add" when empty. */
export function TeaSheetWord({ children, empty = 'Add', onSelect, written = false, ariaLabel, testId }: {
  children?: React.ReactNode;
  empty?: string;
  onSelect: () => void;
  written?: boolean;
  ariaLabel: string;
  testId?: string;
}) {
  const has = children != null && children !== '' && children !== false;
  return <button type="button" className={`tea-sheet-word${has ? '' : ' tea-sheet-word--add'}${written ? ' tea-sheet-word--written' : ''}`}
    aria-haspopup="dialog" aria-label={ariaLabel} data-testid={testId} onClick={onSelect}>{has ? children : empty}</button>;
}

const DIGITS = /(\d[\d,.:/]*\d|\d)/;

/** Every run of digits in the words, set in the UI font with lining, tabular figures on the line. */
export function Figures({ children }: { children: string | number | null | undefined }): React.ReactElement {
  const text = children == null ? '' : String(children);
  return <>{text.split(DIGITS).map((part, index) => index % 2 === 1
    ? <span key={index} className="tea-fig">{part}</span> : part)}</>;
}

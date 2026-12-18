import '../../styles/manage-rooms.css';
import type { MouseEvent } from 'react';
import { Button } from './Button';
import { teaNumberOnly } from '../../lib/shortCodes';

/**
 * A tea's code ("V1T12"), and tapping it opens that tea's details. The rest of
 * the row stays plain selectable text (Adrian, 2026-11-28). One part for
 * Curate's Library cards, Stock's rows and the count bar.
 */
export function TeaCodeButton({ code, name, onOpen, stacked = false, short = false, className = '', testId = 'tea-code' }: {
  code: string;
  /** The tea's name, for the label read aloud. */
  name: string;
  onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
  /** V1 over T12, as the new Library card shows it. */
  stacked?: boolean;
  /** Only T12, where the supplier's V1 already heads the list. */
  short?: boolean;
  className?: string;
  testId?: string;
}) {
  const parts = stacked ? (code.match(/^(V\d+)([TO]\d+)$/)?.slice(1) ?? [code]) : null;
  return <Button variant="plain" type="button"
    className={`tap-target library-card-code text-ui-10 text-tea-text-sec tabular-nums bg-transparent${stacked ? ' library-card-code-stacked' : ''}${className ? ` ${className}` : ''}`}
    data-testid={testId} title="Open this tea's details" aria-label={`${code}: open details for ${name}`}
    onClick={event => { event.stopPropagation(); onOpen(event); }}>
    {parts ? parts.map(part => <span key={part} aria-hidden="true">{part}</span>) : short ? teaNumberOnly(code) : code}
  </Button>;
}

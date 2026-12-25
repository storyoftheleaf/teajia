// The six things a shop person starts from Your Table (Adrian, 2026-12-24:
// "quick access button"): beside the name on a laptop, one storey above the
// bottom bar on a phone. Each opens the screen that already does it.
// PLACEHOLDER words.
import React from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Invoice } from '@phosphor-icons/react/dist/csr/Invoice';
import { TrayArrowDown } from '@phosphor-icons/react/dist/csr/TrayArrowDown';
import { Coins } from '@phosphor-icons/react/dist/csr/Coins';
import { Microphone } from '@phosphor-icons/react/dist/csr/Microphone';
import { UserPlus } from '@phosphor-icons/react/dist/csr/UserPlus';
import { HOST_TABLE_PATH } from '../../../hooks/useMayHost';
import { TeaCup } from '../../TeaCupIcon';

type Mark = (props: { size: number; className?: string }) => React.ReactElement;
export interface QuickStart { id: string; label: string; short: string; Icon: Mark; to?: string; onClick?: () => void }

export function quickStarts({ sells, stocks, hosts, owns, onNote }: { sells: boolean; stocks: boolean; hosts: boolean; owns: boolean; onNote: () => void }): QuickStart[] {
  return [
    ...(sells ? [{ id: 'invoice', label: 'New invoice', short: 'Invoice', to: '/admin/activity?tab=orders&qi=1', Icon: ((p => <Invoice weight="light" {...p} />) as Mark) }] : []),
    ...(stocks ? [{ id: 'tea', label: 'Bring in a tea', short: 'Tea', to: '/admin/stock?bring=1', Icon: ((p => <TrayArrowDown weight="light" {...p} />) as Mark) }] : []),
    ...(hosts ? [{ id: 'table', label: 'Host a table', short: 'Table', to: HOST_TABLE_PATH, Icon: ((p => <TeaCup strokeWidth={1.15} {...p} />) as Mark) }] : []),
    ...(sells ? [{ id: 'sale', label: 'Record a sale', short: 'Sale', to: '/admin/activity?tab=orders&qi=1&sale=1', Icon: ((p => <Coins weight="light" {...p} />) as Mark) }] : []),
    { id: 'note', label: 'Say a thought', short: 'Thought', onClick: onNote, Icon: p => <Microphone weight="light" {...p} /> },
    ...(owns ? [{ id: 'invite', label: 'Invite', short: 'Invite', to: '/admin/access?add=1', Icon: ((p => <UserPlus weight="light" {...p} />) as Mark) }] : []),
  ];
}

/** One storey above the phone's bottom bar. Drawn on the page itself, so the fade behind the bars stays under it.
    The storey is dark in both themes, so its words keep the dark theme's colours. */
export function Storey({ label, testId, children }: { label: string; testId: string; children: React.ReactNode }) {
  return createPortal(<nav aria-label={label} data-testid={testId} className="nav-storey dark z-nav">{children}</nav>, document.body);
}

export function QuickStarts({ starts, storey }: { starts: QuickStart[]; storey: boolean }) {
  const look = storey
    ? 'flex min-h-tap flex-col items-center justify-center gap-1 py-1 font-sans text-ui-12 leading-none text-tea-text-sec focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold'
    : 'btn-quiet';
  const draw = (start: QuickStart) => {
    const inside = <><start.Icon size={storey ? 20 : 16} className="shrink-0 text-tea-gold-lt" />{storey ? start.short : start.label}</>;
    return start.to
      ? <Link key={start.id} to={start.to} className={look} aria-label={storey ? start.label : undefined}>{inside}</Link>
      : <button key={start.id} type="button" onClick={start.onClick} className={look} aria-label={storey ? start.label : undefined}>{inside}</button>;
  };
  return storey
    ? <Storey label="Start" testId="ledger-starts"><div className="grid auto-cols-fr grid-flow-col">{starts.map(draw)}</div></Storey>
    : <nav aria-label="Start" data-testid="ledger-starts" className="-mr-2 flex flex-wrap justify-end">{starts.map(draw)}</nav>;
}

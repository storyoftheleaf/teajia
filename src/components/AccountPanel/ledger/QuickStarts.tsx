// What a shop person starts from Your Table. Beside the name on a laptop, six
// quick starts (Adrian, 2026-12-24: "quick access button"), each opening the
// screen that already does it. On a phone, the brown row over the bottom bar
// (Adrian, 2027-01-01: "Are there too many links? We come up with
// consolidation"): the four rooms, each holding its own start at its top, and
// a thought, which has no room. PLACEHOLDER words.
import React from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { HOST_TABLE_PATH } from '../../../hooks/useMayHost';
import { BillMark, CoinMark, InvitationMark, PeopleMark, SprigMark, VoiceMark } from '../../StartMarks';
import { TeaCup } from '../../TeaCupIcon';

type Mark = React.ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string }>;
export interface QuickStart { id: string; label: string; short: string; Icon: Mark; to?: string; onClick?: () => void }

export function quickStarts({ sells, stocks, hosts, owns, onNote }: { sells: boolean; stocks: boolean; hosts: boolean; owns: boolean; onNote: () => void }): QuickStart[] {
  return [
    ...(sells ? [{ id: 'invoice', label: 'New invoice', short: 'Invoice', to: '/admin/activity?tab=orders&qi=1', Icon: BillMark }] : []),
    ...(stocks ? [{ id: 'tea', label: 'Bring in a tea', short: 'Tea', to: '/admin/stock?bring=1', Icon: SprigMark }] : []),
    ...(hosts ? [{ id: 'table', label: 'Host a table', short: 'Table', to: HOST_TABLE_PATH, Icon: TeaCup }] : []),
    ...(sells ? [{ id: 'sale', label: 'Record a sale', short: 'Sale', to: '/admin/activity?tab=orders&qi=1&sale=1', Icon: CoinMark }] : []),
    { id: 'note', label: 'Say a thought', short: 'Thought', onClick: onNote, Icon: VoiceMark },
    ...(owns ? [{ id: 'invite', label: 'Invite', short: 'Invite', to: '/admin/access?add=1', Icon: InvitationMark }] : []),
  ];
}

const ROOM_MARKS: ReadonlyArray<[room: string, Icon: Mark]> = [['orders', CoinMark], ['inventory', SprigMark], ['events', TeaCup], ['people', PeopleMark]];

/** The brown row's links: the rooms this person may open, under the rooms' own words, then a thought. */
export function workLinks(rooms: ReadonlyArray<{ id: string; label: string; path: string }>, onNote: () => void): QuickStart[] {
  return [
    ...ROOM_MARKS.flatMap(([id, Icon]) => rooms.filter(room => room.id === id).map(room => ({ id, label: room.label, short: room.label, to: room.path, Icon }))),
    { id: 'note', label: 'Say a thought', short: 'Thought', onClick: onNote, Icon: VoiceMark },
  ];
}

/** One storey above the phone's bottom bar, on the tea page's brown ledge: edge to edge, the navigation inside it
    (.nav-ledge). Drawn on the page itself, so the fade behind the bars stays under it. */
export function Storey({ label, testId, children }: { label: string; testId: string; children: React.ReactNode }) {
  return createPortal(<nav aria-label={label} data-testid={testId} className="nav-storey nav-ledge">{children}</nav>, document.body);
}

export function QuickStarts({ starts, storey }: { starts: QuickStart[]; storey: boolean }) {
  const look = storey
    ? 'flex min-w-[var(--nav-ledge-row)] flex-col items-center justify-center gap-1 rounded-md font-display text-ui-14 font-normal lowercase leading-none text-tea-text-sec focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tea-gold'
    : 'btn-quiet';
  const draw = (start: QuickStart) => {
    const inside = <><start.Icon size={storey ? 20 : 16} strokeWidth={1.5} className="shrink-0 text-tea-gold" />{storey ? start.short : start.label}</>;
    return start.to
      ? <Link key={start.id} to={start.to} className={look} aria-label={storey ? start.label : undefined}>{inside}</Link>
      : <button key={start.id} type="button" onClick={start.onClick} className={look} aria-label={storey ? start.label : undefined}>{inside}</button>;
  };
  return storey
    ? <Storey label="Start" testId="ledger-starts"><div className={`flex ${starts.length > 3 ? 'justify-between' : 'justify-evenly'}`}>{starts.map(draw)}</div></Storey>
    : <nav aria-label="Start" data-testid="ledger-starts" className="-mr-2 flex flex-wrap justify-end">{starts.map(draw)}</nav>;
}

// What a table asks of its host, in order, for the moment it is in. A table
// still to come: who has asked, who is coming, the teas, the way in, who pours.
// A table that has ended: who came, the words, the teas, the photographs, the
// thank-you. Each moment carries its glyph, the question it asks while it is
// unanswered ("Who came?"), the words that answer it once it is, and its part.
// The page (HostedTablePage.tsx) writes them as lines under the card.
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { PART_QUERY } from '../../lib/closedPart';
import { circlesOpen } from '../../lib/circles';
import { dayWords, tableClock } from '../../lib/tableWords';
import { useStepParam } from '../../hooks/useStepParam';
import { DoorDrawing, SeatCup } from '../teaSpace/drawings';
import { TEAPOT_LINE } from '../shop/TeawareGlyph';
import { Button } from '../shared/Button';
import { ShareLinkRow } from '../shared/ShareLinkRow';
import { useLinkCopy } from '../../hooks/useLinkCopy';
import { CircleGuests, useCircleGuests } from './CircleGuests';
import { HostTableAfter } from './HostTableAfter';
import { HostTableGuests, guestsIn } from './HostTableGuests';
import { tableEnded } from './HostTableHeader';
import { HostTableLinks } from './HostTableLinks';
import { hostedTableRecapKey } from './HostTableRecap';
import { HostTableReading } from './HostTableReading';
import { useHostThanks } from './HostTableThanks';
import { HostTeaPicker } from './HostTeaPicker';
import { PourInvites } from './PourInvites';
import { TablePourLink } from './PourLink';
import { PlanGlyph } from './tableCard/TableCard';
import { WalkthroughEditor } from './WalkthroughEditor';
import type { HostTablePartProps } from './hostTableParts';
import './hostTablePage.css';

export type MomentKey = 'asked' | 'coming' | 'teas' | 'way' | 'pour' | 'came' | 'words' | 'photos' | 'thanks';
export interface TableMoment {
  key: MomentKey;
  /** Its short name, for a heading. */
  title: string;
  /** What it asks while unanswered. */
  ask: string;
  /** What is there, in a few words; '' while unanswered. */
  words: string;
  glyph: ReactNode;
  /** Not yet open: it follows an earlier moment (the words follow who came). */
  waits?: boolean;
  body: ReactNode;
}

const Drawn = ({ children }: { children: ReactNode }) => (
  <svg className="tsb-dr htc-glyph htp-glyph" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
);
const GLYPH: Record<MomentKey, ReactNode> = {
  asked: <DoorDrawing kind="request" className="htc-glyph htc-glyph-door" />,
  coming: <SeatCup className="htc-glyph htp-glyph" />,
  came: <SeatCup className="htc-glyph htp-glyph" />,
  words: <PlanGlyph />,
  teas: <Drawn><path d="M4 20 C4 10 11 4 20 4 C20 13 14 20 4 20 Z M4 20 L13 11" /></Drawn>,
  way: <DoorDrawing kind="open" className="htc-glyph htc-glyph-door" />,
  // The shop's own round clay pot, in line (TeawareGlyph).
  pour: (
    <svg className="tsb-dr htc-glyph htp-glyph" viewBox="7 16 32 24" aria-hidden="true">
      {TEAPOT_LINE.paths.map(d => <path key={d} d={d} />)}
    </svg>
  ),
  photos: <Drawn><path d="M3 5 H21 V19 H3 Z M3 16 L8 11 L12 15 L15 12 L21 18" /><circle cx="16.5" cy="8.5" r="1.4" /></Drawn>,
  thanks: <Drawn><path d="M3 6 H21 V18 H3 Z M3 7 L12 14 L21 7" /></Drawn>,
};

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const countWords = (n: number, one: string, many: string) => `${NUMBER_WORDS[n] ?? n} ${n === 1 ? one : many}`;
/** "Mei, Sari and Noah"; past four, the first three "and others". */
export function firstNames(names: string[]): string {
  const first = names.map(name => name.trim().split(/\s+/)[0]).filter(Boolean);
  if (first.length <= 1) return first[0] ?? '';
  if (first.length > 4) return `${first.slice(0, 3).join(', ')} and others`;
  return `${first.slice(0, -1).join(', ')} and ${first[first.length - 1]}`;
}

/** The moments of this table, for now. */
export function useTableMoments(props: HostTablePartProps): { ended: boolean; moments: TableMoment[]; ready: boolean } {
  const { tableId, detail } = props;
  const ended = tableEnded(detail.table);
  const finished = ['completed', 'archived'].includes(detail.table.lifecycle_status);
  const recap = useQuery({ queryKey: hostedTableRecapKey(tableId), queryFn: () => api.tables.recap(tableId), enabled: ended, ...PART_QUERY });
  const thanks = useHostThanks(tableId, ended && finished);
  const pourers = useQuery({ queryKey: ['host-table', tableId, 'pourers'] as const, queryFn: () => api.tables.pourers(tableId), enabled: !ended });

  const circle = useCircleGuests(tableId, !ended && circlesOpen());
  const earlier = circle.data?.circle ? circle.data.guests ?? [] : [];

  const asked = guestsIn(detail.guests, 'waiting');
  const coming = guestsIn(detail.guests, 'coming');
  const notComing = guestsIn(detail.guests, 'not-coming');
  const came = coming.filter(guest => guest.attended === 1);
  const teas = detail.teas.filter(tea => tea.name);
  const teaMoment: TableMoment = {
    key: 'teas', title: 'The teas', ask: ended ? 'Which teas were poured?' : 'Which teas?', glyph: GLYPH.teas,
    words: teas.length ? countWords(teas.length, 'tea', 'teas') : '',
    body: <div className="space-y-6"><HostTeaPicker {...props} /><HostTableReading tableId={tableId} /></div>,
  };
  const wayMoment: TableMoment = { key: 'way', title: 'The way in', ask: '', words: 'The way in', glyph: GLYPH.way, body: <WalkthroughEditor {...props} /> };
  const askedMoment: TableMoment = {
    key: 'asked', title: 'Asked for a seat', ask: '', glyph: GLYPH.asked,
    words: asked.length ? `${firstNames(asked.map(guest => guest.full_name))} ${asked.length === 1 ? 'asks' : 'ask'} for a seat` : '',
    body: <HostTableGuests {...props} only={['waiting']} />,
  };

  if (!ended) {
    const withYou = (pourers.data?.pourers ?? []).filter(pourer => pourer.status !== 'no' && pourer.name);
    return { ended, ready: true, moments: [
      ...(asked.length ? [askedMoment] : []),
      ...(coming.length || notComing.length || earlier.length ? [{
        key: 'coming', title: 'Coming', ask: earlier.length ? 'Ask an earlier guest back' : 'Not coming', glyph: GLYPH.coming,
        words: coming.length ? `${firstNames(coming.map(guest => guest.full_name))} ${coming.length === 1 ? 'is' : 'are'} coming` : '',
        body: <><HostTableGuests {...props} only={['coming', 'not-coming']} />{circlesOpen() && <CircleGuests {...props} />}</>,
      } satisfies TableMoment] : []),
      teaMoment,
      wayMoment,
      {
        key: 'pour', title: 'Pouring with you', ask: 'Who pours with you?', glyph: GLYPH.pour,
        words: withYou.length ? `${firstNames(withYou.map(pourer => pourer.name ?? ''))} ${withYou.length === 1 ? 'pours' : 'pour'} with you` : '',
        body: <PourInvites {...props} />,
      },
    ] };
  }
  const page = thanks.data?.page;
  // Until the words and the thank-you are read, what is next is not known.
  const ready = !recap.isPending && (!finished || !thanks.isPending);
  return { ended, ready, moments: [
    {
      key: 'came', title: 'Who came', ask: 'Who came?', glyph: GLYPH.came,
      words: finished && came.length ? `${firstNames(came.map(guest => guest.full_name))} came` : '',
      body: <HostTableAfter {...props} only={['came', 'book']} />,
    },
    {
      key: 'words', title: 'The words', ask: 'What stayed with you?', glyph: GLYPH.words, waits: !finished,
      words: recap.data?.words?.trim() ?? '',
      body: <HostTableAfter {...props} only={['words']} />,
    },
    teaMoment,
    {
      key: 'photos', title: 'Photographs', ask: 'Photographs of the table', glyph: GLYPH.photos, waits: !finished,
      words: page?.photos?.length ? countWords(page.photos.length, 'photograph', 'photographs') : '',
      body: <HostTableAfter {...props} only={['photos']} />,
    },
    {
      key: 'thanks', title: 'The thank-you', ask: 'Send the thank-you', glyph: GLYPH.thanks, waits: !finished,
      words: thanks.data?.open ? 'The thank-you is open' : '',
      body: <HostTableAfter {...props} only={['thanks']} />,
    },
    ...(asked.length || notComing.length ? [{ ...askedMoment, title: 'Others who asked', words: 'Others who asked', body: <HostTableGuests {...props} only={['waiting', 'not-coming']} /> }] : []),
    wayMoment,
  ] };
}

/** The moment that is next: a guest waiting for a yes, else the first still unanswered and open, else none. */
export const nextMoment = (moments: TableMoment[]): MomentKey | null =>
  // Someone waiting on the host's yes comes before anything else.
  moments.find(moment => moment.key === 'asked' && moment.title === 'Asked for a seat')?.key
  ?? moments.find(moment => !moment.words && !moment.waits && moment.ask && moment.key !== 'coming')?.key ?? null;

/** The link to send, written out, with the two ways to pass it on: as when the table was set. */
export function TableSend({ detail }: HostTablePartProps) {
  const { table } = detail;
  const day = tableClock(table.event_date, table.timezone).date;
  return (
    <div className="htp-send" data-host-send>
      <input className="htc-link" type="text" aria-label="Table link" value={table.link} readOnly
        onFocus={event => event.target.select()} onClick={event => event.currentTarget.select()} />
      <ShareLinkRow linkShown className="mt-3" url={table.link} message={`Join my tea table on ${dayWords(day)}.`} />
    </div>
  );
}

/**
 * The quiet doors at the foot: pour, the table's page, its link once it has
 * ended, the lines of an ended table opened again, and (as `children`) the
 * same table again.
 */
export function TableDoors({ tableId, detail, children }: HostTablePartProps & { children?: ReactNode }) {
  const ended = tableEnded(detail.table);
  const [changing, setChanging] = useStepParam('card');
  const { copy, copiedUrl } = useLinkCopy();
  return (
    <div className="htp-doors" data-host-doors>
      <TablePourLink tableId={tableId} />
      {children}
      {ended && detail.table.lifecycle_status === 'published' && changing !== 'change' && (
        <Button type="button" variant="quiet" className="tap-target" onClick={() => setChanging('change')}>Change the table</Button>
      )}
      <HostTableLinks tableId={tableId} detail={detail} only={['page', 'card']} />
      {ended && (
        <Button type="button" variant="quiet" className="tap-target" onClick={() => void copy(detail.table.link)}>
          {copiedUrl === detail.table.link ? 'Copied' : 'Copy link'}
        </Button>
      )}
    </div>
  );
}

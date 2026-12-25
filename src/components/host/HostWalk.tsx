/**
 * The walk a new host meets at /account/host: what Teajia takes care of, from
 * the day to the same table again, told in Adrian's own photographs (his yes,
 * 2026-12-25). It never says how to host, pour or brew (Adrian, 2026-12-24:
 * "You don't have to tell the hosts how to host").
 *
 * A step's button does what it says. Someone with no table yet can only set
 * one, so the steps that need a table are read, not tapped, and the walk ends
 * on "Set your table". A host with tables gets each step's own door
 * (`walkDoors`), on the table it is true of.
 *
 * Each photograph is an `EditablePhoto`, so the page around it carries the
 * `StoryEditProvider` and Adrian changes one where it stands.
 */
import { Link } from 'react-router-dom';
import EditablePhoto from '../../pages/read/EditablePhoto';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import type { HostedTableSummary } from '../../lib/hostingApi';
import { dayWords, tableClock } from '../../lib/tableWords';
import { sessionMoment } from '../../../shared/sessionEnd';
import './hostWalk.css';

type StepKey = 'table' | 'day' | 'link' | 'way' | 'teas' | 'thanks' | 'again';
interface WalkStep {
  key: StepKey;
  title: string;
  words: string;
  /** What its button says, for a host who has the table it needs. */
  action: string;
  photos: { file: string; alt: string }[];
  /** Two photographs stay side by side on a phone; otherwise they stack. */
  pair?: boolean;
}

const SET = 'Set your table';
const STEPS: WalkStep[] = [
  { key: 'table', title: 'Host a table', words: 'What Teajia takes care of for you.', action: SET,
    photos: [{ file: 'table', alt: 'Guests around a low wooden table by candlelight.' }] },
  { key: 'day', title: 'Set the day.', words: 'Choose the day, the hour and the seats. Teajia makes the invitation.', action: SET,
    photos: [{ file: 'day', alt: 'Morning sun across a low tea table.' }] },
  { key: 'link', title: 'Send one link.', words: 'Everyone you invite opens the same link and asks for a seat. You say yes or no.', action: 'Send in WhatsApp',
    photos: [{ file: 'cups', alt: 'A long table laid with a row of small cups, one for each guest.' }] },
  { key: 'way', title: 'Show the way in.', words: 'Your photographs of the gate and the door lead each guest to you. Only the people you said yes to can see them.', action: 'Add a photograph', pair: true,
    photos: [{ file: 'gate', alt: 'A mossy stone garden gate.' }, { file: 'door', alt: 'Carved wooden doors standing slightly open.' }] },
  { key: 'teas', title: 'The teas, before or after.', words: 'If you are tasting certain teas, name them ahead and guests can read about each one. If you decide on the day, add them afterwards.', action: 'Add a tea',
    photos: [{ file: 'tea', alt: 'An old tea brick with its two paper labels on a wooden table.' }] },
  { key: 'thanks', title: 'Thank your guests.', words: 'Mark who came. Teajia makes each guest their own link to send, with the teas you poured.', action: 'Mark who came',
    photos: [{ file: 'hands', alt: 'Two hands holding a small cup of dark tea.' }] },
  { key: 'again', title: 'Then the same table again.', words: 'One tap copies this table to a new day.', action: 'Same table again',
    photos: [{ file: 'room-day', alt: 'A low table in a tea room by day.' }, { file: 'room-fire', alt: 'The same table by firelight.' }] },
];

/**
 * Where each step leads for a host with tables: the link, the way in and the
 * teas on the next table to come, who came on the last one that ended, and the
 * same table again on whichever is latest. A step with no table it is true of
 * has no door.
 */
export function walkDoors(tables: HostedTableSummary[], now = Date.now()): Partial<Record<StepKey, string>> {
  const at = (table: HostedTableSummary, step: string) => `/account/host/${encodeURIComponent(table.id)}?${step}`;
  const kept = tables
    .filter(table => table.lifecycle_status !== 'cancelled')
    .sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date));
  const ended = kept.filter(table => sessionMoment({ ...table, event_end_date: table.event_end_date ?? null }, now) === 'after').pop();
  const next = kept.find(table => sessionMoment({ ...table, event_end_date: table.event_end_date ?? null }, now) !== 'after');
  const latest = ended ?? next;
  // At someone else's tea space the link opens only on the owner's yes.
  const sendable = next && (!next.space_ask || next.space_ask === 'yes') ? next : undefined;
  return {
    ...(sendable && { link: buildWhatsAppUrl('', `Join my tea table on ${dayWords(tableClock(sendable.event_date, sendable.timezone).date)}. ${sendable.link}`) }),
    ...(next && { way: at(next, 'part=way') }),
    ...((next ?? ended) && { teas: at((next ?? ended)!, 'part=teas') }),
    ...(ended && { thanks: at(ended, 'part=came') }),
    ...(latest && { again: at(latest, 'again=form') }),
  };
}

export function HostWalk({ setTable, doors = {} }: {
  /** Where "Set your table" leads: the card, or sign-in on the way to it. */
  setTable: string;
  doors?: Partial<Record<StepKey, string>>;
}) {
  return (
    <div className="hwk" data-testid="host-walk">
      {STEPS.map((step, i) => {
        const Heading = i === 0 ? 'h1' : 'h2';
        const last = i === STEPS.length - 1;
        const door = doors[step.key];
        const setsTable = step.action === SET || (last && !door);
        const two = step.photos.length > 1;
        return (
          <section key={step.key} className="hwk-step" data-walk-step={step.key}>
            <div className={`hwk-photos${two ? ' hwk-two' : ''}${step.pair ? ' hwk-pair' : ''}`}>
              {step.photos.map(photo => (
                <div key={photo.file} className="hwk-photo">
                  <EditablePhoto slot={`host-${photo.file}`} alt={photo.alt} fill eager={i === 0}
                    defaultPhoto={{ url: `/photos/host/${photo.file}.webp` }} />
                </div>
              ))}
            </div>
            <div className="hwk-words">
              <Heading>{step.title}</Heading>
              <p>{step.words}</p>
              {setsTable
                ? <Link to={setTable} className="btn-primary">{SET}</Link>
                : door && (step.key === 'link'
                  ? <a href={door} target="_blank" rel="noopener noreferrer" className="btn-primary">{step.action}</a>
                  : <Link to={door} className="btn-primary">{step.action}</Link>)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

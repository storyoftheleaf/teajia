import React, { useMemo, useState } from 'react';
import { seatsTakenWord } from '../../lib/seatsWord';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Loader2, ArrowRight, Minus, Plus } from 'lucide-react';
import { useStepParam } from '../../hooks/useStepParam';
import { Button } from '../../components/shared/Button';
import { usePendingAttendees, PendingAttendee } from '../hooks/useEventData';
import { usePendingInvoicesSummary } from '../hooks/usePrivateQueryScope';
import { timeAgo, useRsvpDecision } from './ApprovalCard';
import { TeaCreditSection } from './TeaCreditSection';
import { Book, Figure, GroupHead, IndexFrame, IndexRow, JumpLine, Settled, SheetUnder, SubHead } from './IndexRow';
import { ActionWord, BoxAction, Sheet, SheetFoot, SheetLine, SheetSection } from './Sheet';
import { CAPS, Dot, NOTE, Waits } from './sendType';
import { isQuoteDraft, orderTotal, orderWords, quoteAcceptance, type OrderFacts } from './orderRows';
import { baliReceipt } from '../../lib/baliReceipt';

/**
 * Sales > Waiting, in the hand of the Sales list: one framed index of what
 * someone is waiting on (tea credit, pending orders, RSVPs, inquiries), with
 * the chosen one written out on a sheet beside it, or under its row on a phone.
 * The open one is a step in the address (`open`).
 */

// Placeholder words, Adrian's to settle: the words in the tiles, and the mark
// on an event that happens today.
const TILE_ORDER = 'Order';
const TILE_RSVP = 'RSVP';
const TODAY_MARK = 'Tonight';
const ON_THIS_SHEET = 'On this sheet';

/** The inquiries, set into this index by ActivityView, which owns their data. */
export interface InquirySlot {
  /** The key of the first inquiry, shown on the sheet when nothing else is. */
  firstKey: string | null;
  /** The number on the jump word; "(?)" while it cannot be read. */
  count: React.ReactNode;
  group: (index: { open: string; shown: string; toggle: (key: string) => void }) => React.ReactNode;
  sheet: (key: string) => React.ReactNode | null;
}

function asLocalDay(dateStr: string): Date {
  const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  return dayOnly ? new Date(Number(dayOnly[1]), Number(dayOnly[2]) - 1, Number(dayOnly[3])) : new Date(dateStr);
}

function formatEventDate(dateStr: string): string {
  try {
    return asLocalDay(dateStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
}

function shortDay(dateStr: string): string {
  const day = asLocalDay(dateStr);
  return Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const isToday = (dateStr: string) => asLocalDay(dateStr).toDateString() === new Date().toDateString();

function getDaysAge(createdAt: string): number {
  return Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000);
}

const guestsWord = (count: number) => `+${count} guest${count !== 1 ? 's' : ''}`;

const journey = (attendee: PendingAttendee): React.ReactNode => ((attendee.sessionsAttended ?? 0) > 0 ? (
  <>
    {attendee.sessionsAttended} session{attendee.sessionsAttended !== 1 ? 's' : ''} attended
    {attendee.favoriteTypes && attendee.favoriteTypes.length > 0 && <><Dot />fav: {attendee.favoriteTypes.join(', ')}</>}
  </>
) : null);

interface EventGroup { eventId: string; title: string; date: string; seats?: number; seatsTaken?: number; attendees: PendingAttendee[] }

/** Approve in one tap, with every guest asked for. Opening the row still gives the slots, Waitlist and Deny. */
const ApproveWord: React.FC<{ attendee: PendingAttendee; onRefresh: () => void }> = ({ attendee, onRefresh }) => {
  const { loading, handleApprove } = useRsvpDecision(attendee, onRefresh);
  return (
    <ActionWord strong disabled={!!loading} onClick={handleApprove} aria-label={`Approve ${attendee.fullName}`}>
      {loading === 'approve' ? <Loader2 size={11} className="animate-spin" /> : 'Approve'}
    </ActionWord>
  );
};

/** Another guest waiting on the same event, answered from the sheet that is open. */
const OtherRsvpLine: React.FC<{ attendee: PendingAttendee; onRefresh: () => void; onOpen: () => void }> = ({ attendee, onRefresh, onOpen }) => {
  const { loading, requestedGuests, handleApprove, handleWaitlist } = useRsvpDecision(attendee, onRefresh);
  const about = [requestedGuests > 0 ? guestsWord(requestedGuests) : null,
    (attendee.sessionsAttended ?? 0) > 0 ? `${attendee.sessionsAttended} session${attendee.sessionsAttended !== 1 ? 's' : ''} attended` : null].filter(Boolean).join(' · ');
  return (
    <SheetLine
      name={attendee.fullName}
      amount={about || undefined}
      figure={(
        <span className="flex items-center gap-x-5">
          <ActionWord strong disabled={!!loading} onClick={handleApprove}>Approve</ActionWord>
          <ActionWord disabled={!!loading} onClick={handleWaitlist}>Waitlist</ActionWord>
          {/* Deny carries a note, so it opens that guest's own sheet. */}
          <ActionWord disabled={!!loading} onClick={onOpen}>Deny</ActionWord>
        </span>
      )}
    />
  );
};

const RsvpSheet: React.FC<{ attendee: PendingAttendee; group: EventGroup; onRefresh: () => void; onOpenOther: (id: string) => void }> = ({ attendee, group, onRefresh, onOpenOther }) => {
  const navigate = useNavigate();
  const {
    loading, denyExpanded, setDenyExpanded, denyMessage, setDenyMessage, whatsappNotifyUrl, answered, done,
    requestedGuests, maxGuests, approvedGuestCount, setApprovedGuestCount, isGolden,
    handleApprove, handleWaitlist, handleDeny,
  } = useRsvpDecision(attendee, onRefresh, { holdForMessage: true });
  const openEvent = () => navigate(`/admin/events/${group.eventId}?tab=requests`);
  const journeyLine = journey(attendee);
  return (
    <Sheet
      label={`${attendee.fullName}, ${group.title}`}
      kind="Pending Event RSVP"
      refText={`${group.title} · ${formatEventDate(group.date)}`}
      title={attendee.fullName}
      titleLink={attendee.customerId ? { title: 'View customer profile', onClick: () => navigate(`/admin/people/${attendee.customerId}`) } : undefined}
      sub={<>
        {isGolden && <><Waits>Golden</Waits><Dot /></>}
        {requestedGuests > 0 && <>{guestsWord(requestedGuests)}<Dot /></>}
        {attendee.phoneNumber && <>{attendee.phoneNumber}<Dot /></>}
        {timeAgo(attendee.createdAt)}
      </>}
    >
      {((attendee.guestRequests?.length ?? 0) > 0 || journeyLine) && (
        <SheetSection>
          {attendee.guestRequests && attendee.guestRequests.length > 0 && (
            <ul>{attendee.guestRequests.map((guest, i) => <SheetLine key={i} name={`"${guest.nameHint}"`} />)}</ul>
          )}
          {journeyLine && <p className={`${NOTE} pt-3 text-ui-13`}>{journeyLine}</p>}
        </SheetSection>
      )}

      {requestedGuests > 0 && (
        <SheetSection>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className={`${CAPS} text-tea-text-sec`}>Guest slots:</span>
            <span className="inline-flex items-center gap-0.5 overflow-hidden rounded-md border border-tea-border">
              <Button variant="plain" type="button" aria-label="One guest fewer" disabled={approvedGuestCount === 0}
                onClick={() => setApprovedGuestCount(Math.max(0, approvedGuestCount - 1))}
                className="flex min-h-9 w-9 items-center justify-center text-tea-text-sec hover:text-tea-text disabled:opacity-30"><Minus size={12} /></Button>
              <span className="num w-8 text-center text-ui-14 font-medium tabular-nums text-tea-text">{approvedGuestCount}</span>
              <Button variant="plain" type="button" aria-label="One guest more" disabled={approvedGuestCount === maxGuests}
                onClick={() => setApprovedGuestCount(Math.min(maxGuests, approvedGuestCount + 1))}
                className="flex min-h-9 w-9 items-center justify-center text-tea-text-sec hover:text-tea-text disabled:opacity-30"><Plus size={12} /></Button>
            </span>
            <span className={`${NOTE} text-ui-13`}>of {requestedGuests} requested</span>
          </div>
        </SheetSection>
      )}

      {whatsappNotifyUrl ? (
        <SheetFoot>
          <a href={whatsappNotifyUrl} target="_blank" rel="noopener noreferrer" onClick={done}
            className="btn-secondary">Tell them on WhatsApp</a>
          <Settled>{answered === 'denied' ? 'Denied' : 'Approved'}</Settled>
          <BoxAction onClick={done}>Done</BoxAction>
        </SheetFoot>
      ) : denyExpanded ? (
        <SheetSection label="Deny">
          <textarea
            value={denyMessage}
            onChange={(e) => setDenyMessage(e.target.value)}
            placeholder="Optional note to guest (leave blank for no message)"
            aria-label="Optional note to guest"
            rows={3}
            className="mt-1 w-full resize-none rounded-md border border-tea-border bg-transparent p-3 font-body text-ui-14 text-tea-text outline-none placeholder:text-tea-text-sec focus:border-tea-gold/50"
          />
          <div className="flex flex-wrap items-center gap-x-5 pt-2">
            <BoxAction disabled={!!loading} onClick={handleDeny}>
              {loading === 'deny' && <Loader2 size={11} className="animate-spin" />}Confirm deny
            </BoxAction>
            <ActionWord disabled={!!loading} onClick={handleApprove}>Approve</ActionWord>
            <ActionWord disabled={!!loading} onClick={handleWaitlist}>Waitlist</ActionWord>
            <ActionWord disabled={!!loading} aria-expanded onClick={() => setDenyExpanded(false)}>Deny</ActionWord>
            <ActionWord className="ml-auto" onClick={openEvent}>Open event</ActionWord>
          </div>
        </SheetSection>
      ) : (
        <SheetFoot>
          <BoxAction disabled={!!loading} onClick={handleApprove}>
            {loading === 'approve' && <Loader2 size={11} className="animate-spin" />}Approve
          </BoxAction>
          <ActionWord disabled={!!loading} onClick={handleWaitlist}>
            {loading === 'waitlist' && <Loader2 size={11} className="mr-1.5 animate-spin" />}Waitlist
          </ActionWord>
          <ActionWord disabled={!!loading} aria-expanded={false} onClick={() => setDenyExpanded(true)}>Deny</ActionWord>
          <ActionWord className="ml-auto" onClick={openEvent}>Open event</ActionWord>
        </SheetFoot>
      )}

      {/* The rest of the table, so one evening is decided on one sheet. On a phone the same rows sit right below. */}
      {group.attendees.length > 1 && (
        <SheetSection label="Pending event RSVPs" count={group.attendees.length} trailing={isToday(group.date) ? <Waits>{TODAY_MARK}</Waits> : undefined} className="hidden lg:block">
          <p className={`${NOTE} pb-1 text-ui-13`}>{group.title}<Dot />{formatEventDate(group.date)}{group.seats != null && group.seatsTaken != null && <><Dot />{seatsTakenWord(group.seatsTaken, group.seats)}</>}</p>
          <ul>
            {group.attendees.map(other => (other.id === attendee.id
              ? <SheetLine key={other.id} name={other.fullName} amount={requestedGuests > 0 ? guestsWord(requestedGuests) : undefined} figure={<Settled>{ON_THIS_SHEET}</Settled>} />
              : <OtherRsvpLine key={other.id} attendee={other} onRefresh={onRefresh} onOpen={() => onOpenOther(other.id)} />))}
          </ul>
        </SheetSection>
      )}
    </Sheet>
  );
};

const rsvpKey = (id: string) => `rsvp:${id}`;

export const PendingView: React.FC<{ inquiries?: InquirySlot }> = ({ inquiries }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: pendingAttendees = [], isLoading: loadingRSVPs } = usePendingAttendees();

  const { data: orders = [], isLoading: loadingOrders } = usePendingInvoicesSummary();

  // The one that is open is a step in history (CLAUDE.md, "Back and forward").
  const [open, setOpen] = useStepParam('open');
  const toggle = (key: string) => setOpen(open === key ? null : key);
  const [creditWaiting, setCreditWaiting] = useState<number | null>(null);

  // Group pending RSVPs by eventId: stable unique key, not title+date
  const eventGroups = useMemo(() => {
    const groups = new Map<string, EventGroup>();
    for (const a of pendingAttendees) {
      if (!groups.has(a.eventId)) {
        groups.set(a.eventId, { eventId: a.eventId, title: a.eventTitle, date: a.eventDate, seats: a.eventSeats, seatsTaken: a.eventSeatsTaken, attendees: [] });
      }
      groups.get(a.eventId)!.attendees.push(a);
    }
    return Array.from(groups.values());
  }, [pendingAttendees]);

  const refreshRSVPs = (eventId?: string) => {
    // Invalidate the cross-event pending list
    queryClient.invalidateQueries({ queryKey: ['pending-attendees'] });
    // Invalidate the specific event's attendee cache so EventDetail stays fresh
    if (eventId) {
      queryClient.invalidateQueries({ queryKey: ['event-attendees', eventId] });
    }
    // Invalidate the events list (requested_count badge on event cards)
    queryClient.invalidateQueries({ queryKey: ['events'] });
  };

  const sheetFor = (key: string): React.ReactNode | null => {
    if (!key) return null;
    if (key.startsWith('rsvp:')) {
      for (const group of eventGroups) {
        const attendee = group.attendees.find(a => rsvpKey(a.id) === key);
        // Keyed by the guest, so the slots and the note never carry over to the next one.
        if (attendee) return <RsvpSheet key={key} attendee={attendee} group={group} onRefresh={() => refreshRSVPs(group.eventId)} onOpenOther={id => setOpen(rsvpKey(id))} />;
      }
      return null;
    }
    return inquiries?.sheet(key) ?? null;
  };
  // Beside the index on a wide screen: the open one, or the first thing that waits.
  const firstKey = pendingAttendees[0] ? rsvpKey(pendingAttendees[0].id) : inquiries?.firstKey ?? '';
  const openSheet = sheetFor(open);
  const shown = openSheet ? open : firstKey;
  const sheet = openSheet ?? sheetFor(firstKey);
  const anyToday = eventGroups.some(group => isToday(group.date));

  // What waits stands first; a group with nothing in it goes under the ones that have something.
  // Inquiries keep their place: their count follows their own filter, and the row must not move under a finger.
  const stands = (group: { id: string; count: number }) => group.count > 0 || group.id === 'inquiries';
  const groups = [
    { id: 'orders', count: orders.length, jump: { label: 'Pending orders', count: orders.length, to: 'waiting-orders' }, body: <>
      <GroupHead id="waiting-orders" label="Pending orders" count={orders.length > 0 ? orders.length : undefined}>
        <ActionWord onClick={() => navigate('/admin/activity?tab=orders')}>View all <ArrowRight size={12} className="ml-1" /></ActionWord>
      </GroupHead>
      {loadingOrders ? (
        <li className="flex items-center justify-center border-b border-tea-border py-6"><Loader2 size={18} className="animate-spin text-tea-text-dim" /></li>
      ) : orders.length === 0 ? (
        <li className={`${NOTE} border-b border-tea-border px-3 py-3 text-ui-13`}>No pending orders.</li>
      ) : orders.map((order: OrderFacts) => {
        const local = order.bali && baliReceipt({ ...order, bali: order.bali });
        const quoteDraft = isQuoteDraft(order);
        const savedQuote = quoteAcceptance(order);
        const total = savedQuote?.total ?? orderTotal(order);
        const age = getDaysAge(order.created_at);
        return (
          <IndexRow
            key={order.id}
            word={TILE_ORDER}
            caption={shortDay(order.created_at)}
            ground="Oolong"
            name={order.customer_name || 'No name'}
            after={order.invoice_number}
            afterIsFigure
            wrapReference
            note={local ? orderWords(order, null).join(' · ') : age >= 7 ? `${age}d` : undefined}
            figure={local ? <Figure>{local.amount}</Figure> : total > 0 ? <Figure>{quoteDraft && !savedQuote ? 'Subtotal ' : ''}${total.toFixed(2)}</Figure> : undefined}
            // Requests awaiting review and accepted pending orders share this queue.
            state={<Waits>{local ? (local.bali.total_idr == null ? 'Subtotal' : order.payment_status === 'paid' ? 'Paid' : 'Not paid yet')
              : quoteDraft ? (savedQuote ? 'Review shipping' : 'Quote shipping') : order.status === 'Draft' ? 'Pending request' : 'Pending'}</Waits>}
            onToggle={() => navigate(quoteDraft || local ? `/admin/activity?tab=orders&invoice=${encodeURIComponent(order.id)}` : `/admin/activity?tab=orders&search=${encodeURIComponent(order.invoice_number || '')}`)}
          />
        );
      })}
    </> },
    { id: 'rsvps', count: pendingAttendees.length, jump: { label: 'Pending event RSVPs', count: pendingAttendees.length, to: 'waiting-rsvps', mark: anyToday ? <Waits>{TODAY_MARK}</Waits> : undefined }, body: <>
      <GroupHead id="waiting-rsvps" label="Pending event RSVPs" count={pendingAttendees.length > 0 ? pendingAttendees.length : undefined} />
      {loadingRSVPs ? (
        <li className="flex items-center justify-center border-b border-tea-border py-6"><Loader2 size={18} className="animate-spin text-tea-text-dim" /></li>
      ) : eventGroups.length === 0 ? (
        <li className={`${NOTE} border-b border-tea-border px-3 py-3 text-ui-13`}>No pending RSVPs.</li>
      ) : eventGroups.map((group) => (
        <React.Fragment key={group.eventId}>
          <SubHead title={group.title} note={group.seats != null && group.seatsTaken != null ? `${formatEventDate(group.date)} · ${seatsTakenWord(group.seatsTaken, group.seats)}` : formatEventDate(group.date)} mark={isToday(group.date) ? <Waits>{TODAY_MARK}</Waits> : undefined}>
            <ActionWord className="!min-h-0 shrink-0" onClick={() => navigate(`/admin/events/${group.eventId}?tab=requests`)}>Open event</ActionWord>
          </SubHead>
          {group.attendees.map((attendee) => {
            const key = rsvpKey(attendee.id);
            const guests = attendee.guestRequests?.length ?? 0;
            const after = [attendee.accessTier === 'golden' ? 'Golden' : null, guests > 0 ? guestsWord(guests) : null].filter(Boolean).join(' · ');
            return (
              <IndexRow
                key={attendee.id}
                word={TILE_RSVP}
                caption={shortDay(group.date)}
                ground="Green"
                name={attendee.fullName}
                after={after || undefined}
                note={journey(attendee) ?? undefined}
                state={<Settled>{timeAgo(attendee.createdAt)}</Settled>}
                press={<ApproveWord attendee={attendee} onRefresh={() => refreshRSVPs(group.eventId)} />}
                onToggle={() => toggle(key)}
                open={open === key}
                shown={shown === key}
              >
                {open === key && <SheetUnder>{sheetFor(key)}</SheetUnder>}
              </IndexRow>
            );
          })}
        </React.Fragment>
      ))}
    </> },
    ...(inquiries ? [{ id: 'inquiries', count: Number(inquiries.count) || 0, jump: { label: 'Inquiries', count: inquiries.count as number | string, to: 'waiting-inquiries' }, body: inquiries.group({ open, shown, toggle }) }] : []),
    // Tea credit for hosts (Launch 5): owner only, and only while it is open.
    { id: 'credit', count: creditWaiting ?? 0, jump: creditWaiting != null ? { label: 'Tea credit', count: creditWaiting, to: 'waiting-credit' } : null, body: <TeaCreditSection id="waiting-credit" onCount={setCreditWaiting} /> },
  ].sort((left, right) => Number(stands(right)) - Number(stands(left)));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-nav-gap md:px-6">
      <JumpLine jumps={groups.flatMap(group => group.jump ? [group.jump] : [])} />
      <Book sheet={sheet}>
        <IndexFrame className="mt-6">
          {groups.map(group => <React.Fragment key={group.id}>{group.body}</React.Fragment>)}
        </IndexFrame>
      </Book>
    </div>
  );
};

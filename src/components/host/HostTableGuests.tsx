// The `guests` part of /account/host/:id (Launch 2, H4): who is coming, in
// three plain groups, with the host's yes or no in one tap. Since J9 the host
// can also give back a confirmed guest's seat (asked twice, since it cannot be
// undone here), and reads what happened to the seats.
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { api } from '../../lib/api';
import { anyoneHostsOpen } from '../../lib/anyoneHosts';
import type { HostedTableGuest } from '../../lib/hostingApi';
import { guestWhatsApp, hostHead, hostSubhead, seatWhatsApp, tableQuiet, hostTableQueryKey, tableText, type HostTablePartProps } from './hostTableParts';

export const GUEST_GROUPS = [
  { key: 'waiting', heading: 'Asked for a seat', statuses: ['requested', 'waitlist'] },
  { key: 'coming', heading: 'Coming', statuses: ['confirmed'] },
  { key: 'not-coming', heading: 'Not coming', statuses: ['denied', 'cancelled'] },
] as const satisfies ReadonlyArray<{ key: string; heading: string; statuses: ReadonlyArray<HostedTableGuest['status']> }>;
export type GuestGroup = typeof GUEST_GROUPS[number]['key'];
export const guestsIn = (guests: HostedTableGuest[], key: GuestGroup): HostedTableGuest[] =>
  guests.filter(guest => (GUEST_GROUPS.find(group => group.key === key)!.statuses as ReadonlyArray<string>).includes(guest.status));

/** A group with nobody in it is not drawn; `only` keeps the part to some groups (the looks set who has asked apart from who is coming). */
export function HostTableGuests({ tableId, detail, only }: HostTablePartProps & { only?: ReadonlyArray<GuestGroup> }) {
  const queryClient = useQueryClient();
  const answer = useMutation({
    mutationFn: ({ guestId, yes }: { guestId: string; yes: boolean }): Promise<{ ok: true; status: string }> =>
      yes ? api.tables.sayYes(tableId, guestId) : api.tables.sayNo(tableId, guestId),
    retry: false,
    onSettled: () => queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) }),
  });
  const release = useMutation({
    mutationFn: (guestId: string) => api.tables.releaseSeat(tableId, guestId),
    retry: false,
    onSettled: () => queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) }),
  });
  const open = detail.table.lifecycle_status === 'published';
  // Releasing a seat is Launch 3's (J9): offered only while its switch is on (A3).
  const mayRelease = anyoneHostsOpen();

  const drawn = GUEST_GROUPS.filter(group => (!only || only.includes(group.key)) && guestsIn(detail.guests, group.key).length > 0);
  return (
    <section aria-labelledby="host-part-guests" data-host-part="guests" className="space-y-4">
      <h2 id="host-part-guests" className={hostHead}>Guests</h2>
      {answer.isError && <p className={tableText} role="alert">{answer.error.message}</p>}
      {release.isError && <p className={tableText} role="alert">{release.error.message}</p>}
      {drawn.map(group => {
        const guests = guestsIn(detail.guests, group.key);
        return (
          <section key={group.key} aria-labelledby={`host-guests-${group.key}`} data-host-group={group.key} className="space-y-2">
            {/* One group alone is named by what opened it. */}
            <h3 id={`host-guests-${group.key}`} className={drawn.length === 1 && only ? 'sr-only' : hostSubhead}>{group.heading}</h3>
            <ul>
              {guests.map(guest => (
                <GuestRow key={guest.id} guest={guest} table={detail.table} open={open} byLink={detail.table.door === 'link'}
                  busy={(answer.isPending && answer.variables?.guestId === guest.id) || (release.isPending && release.variables === guest.id)}
                  onAnswer={yes => answer.mutate({ guestId: guest.id, yes })}
                  onRelease={mayRelease ? () => release.mutate(guest.id) : undefined} />
              ))}
            </ul>
          </section>
        );
      })}
    </section>
  );
}

/** What the host reads on a guest who asked once more after a no: "I really should be there", and their line. */
export function askedAgainLine(note: string | null | undefined): string {
  return note?.trim() ? `Asks again: “${note.trim()}”` : 'Asks again.';
}

function offerTime(at: string): string {
  const parsed = Date.parse(at);
  if (!Number.isFinite(parsed)) return at;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(parsed));
}

function GuestRow({ guest, table, open, byLink, busy, onAnswer, onRelease }: {
  guest: HostedTableGuest; table: HostTablePartProps['detail']['table']; open: boolean; byLink: boolean; busy: boolean; onAnswer: (yes: boolean) => void; onRelease?: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const whatsapp = open && guest.status === 'confirmed' ? seatWhatsApp(guest, table) : guestWhatsApp(guest);
  // A guest with a live offer is answered by the offer, not by the host.
  const waiting = open && (guest.status === 'requested' || (guest.status === 'waitlist' && !guest.offer_until));
  const releasable = Boolean(onRelease) && open && guest.status === 'confirmed';
  return (
    <li className="htp-row space-y-1" data-host-guest={guest.id}>
      <p className="htp-name">
        {guest.full_name}{guest.plus_one ? ` and ${guest.plus_one} more` : ''}
      </p>
      {guest.note && <p className={tableQuiet}>“{guest.note}”</p>}
      {guest.asked_again && guest.status === 'requested' && (
        <p className={`${tableQuiet} text-tea-text`} data-host-asked-again>{askedAgainLine(guest.asked_again_note)}</p>
      )}
      {guest.no_photographs && <p className={tableQuiet}>Please, no photographs of me</p>}
      {guest.status === 'waitlist' && (
        <p className={tableQuiet}>
          {guest.offer_until
            ? `Offered a seat that opened, until ${offerTime(guest.offer_until)}`
            : guest.offer_lapsed ? 'Was offered a seat and did not take it in time' : 'Waiting for a seat to open'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {waiting && guest.status === 'requested' && (
          <Button type="button" size="sm" className="tap-target" disabled={busy} onClick={() => onAnswer(true)}
            aria-label={`Yes to ${guest.full_name}`}>Yes</Button>
        )}
        {waiting && (
          <Button type="button" size="sm" variant="secondary" className="tap-target" disabled={busy} onClick={() => onAnswer(false)}
            aria-label={`No to ${guest.full_name}`}>No</Button>
        )}
        {whatsapp && (
          <a className="btn-quiet btn-sm tap-target" href={whatsapp} target="_blank" rel="noreferrer">Message in WhatsApp</a>
        )}
        {releasable && !asking && (
          <Button type="button" size="sm" variant="secondary" className="tap-target" disabled={busy} onClick={() => setAsking(true)}
            aria-label={`Release the seat of ${guest.full_name}`}>Release seat</Button>
        )}
      </div>
      {releasable && asking && (
        <div className="flex flex-wrap items-center gap-2" data-host-release-ask={guest.id}>
          <p className={tableQuiet}>
            Give back {guest.full_name}’s seat? {byLink
              ? 'It goes to whoever has waited longest.'
              // By request, a freed seat is never given: the guest waiting longest asks again (J13 finding 1).
              : 'Whoever has waited longest asks for it again, and you say yes or no.'}
          </p>
          <Button type="button" size="sm" variant="secondary" className="tap-target" disabled={busy} onClick={() => setAsking(false)}>
            Keep it
          </Button>
          <Button type="button" size="sm" className="tap-target" disabled={busy}
            onClick={() => { setAsking(false); onRelease?.(); }} aria-label={`Yes, release the seat of ${guest.full_name}`}>
            Release
          </Button>
        </div>
      )}
    </li>
  );
}

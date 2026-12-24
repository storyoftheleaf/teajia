// The `after` part of /account/host/:id (Launch 2, H4): once the table's time
// has come, the host marks who came and copies each one their thank-you link.
// Below it sits the host's private guest book (GuestBookPrivate, H9).
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GuestBookReview } from '../../admin/components/GuestBookReview';
import { Button } from '../shared/Button';
import { SeatCup } from '../teaSpace/drawings';
import { api } from '../../lib/api';
import { anyoneHostsOpen } from '../../lib/anyoneHosts';
import type { HostedTableGuest } from '../../lib/hostingApi';
import { GuestBookPrivate } from './GuestBookPrivate';
import { PhoneNumberInput } from '../shared/PhoneNumberInput';
import { HostTableRecap, hostedTableRecapKey } from './HostTableRecap';
import { HostTableThanks, useHostThanks } from './HostTableThanks';
import { hostThanksKey } from '../../lib/tableThanks';
import { sessionMoment } from '../../../shared/sessionEnd';
import { hostHead, tableQuiet, hostTableQueryKey, thanksSends, tableHasBegun, type HostTablePartProps } from './hostTableParts';

/** Which pieces of the after part to draw; the looks place them one by one, the whole part draws them all. */
export type AfterPiece = 'came' | 'words' | 'photos' | 'thanks' | 'book';
export function HostTableAfter(props: HostTablePartProps & { only?: ReadonlyArray<AfterPiece> }) {
  const show = (piece: AfterPiece) => !props.only || props.only.includes(piece);
  const { detail } = props;
  const begun = tableHasBegun(detail.table.event_date);
  // Who came is marked once the table has ended, by the same end the worker
  // reads (shared/sessionEnd.ts); saving it finishes the table (review A9-4).
  const ended = sessionMoment({
    event_date: detail.table.event_date, event_end_date: detail.table.event_end_date,
    timezone: detail.table.timezone, lifecycle_status: detail.table.lifecycle_status,
  }) === 'after';
  const finished = ['completed', 'archived'].includes(detail.table.lifecycle_status);
  return (
    <section aria-labelledby="host-part-after" data-host-part="after" className="space-y-5">
      <h2 id="host-part-after" className={hostHead}>After</h2>
      {ended && show('came') && <WhoCame {...props} />}
      {ended && show('words') && <HostTableRecap tableId={props.tableId} />}
      {ended && finished && (show('photos') || show('thanks')) && (
        <HostTableThanks tableId={props.tableId} show={!props.only ? 'all' : show('photos') && show('thanks') ? 'all' : show('photos') ? 'photos' : 'send'} />
      )}
      {anyoneHostsOpen() && finished && show('book') &&
        <GuestBookReview eventId={props.tableId} reviewer="host" />}
      {begun && show('book') && <GuestBookPrivate {...props} />}
    </section>
  );
}

/**
 * Who came, on the list itself once the table has ended (review A9-13,
 * W2-6): every guest who had a seat, ticked as coming until the host says
 * otherwise, one Save, and a thank-you link beside each guest saved as having
 * come. Recording one absence is untick and Save; a link is Save and Copy.
 * Who gets a link is unchanged: only a guest the worker has as having come.
 */
function WhoCame({ tableId, detail }: HostTablePartProps) {
  const coming = detail.guests.filter(guest => guest.status === 'confirmed');
  // Kept here, since the list below starts afresh from each saved answer.
  const [justSaved, setJustSaved] = useState(false);
  return (
    <div className="space-y-5">
      {coming.length > 0 && <MarkWhoCame key={coming.map(guest => `${guest.id}:${guest.attended}`).join(',')} tableId={tableId} title={detail.table.title} guests={coming}
        justSaved={justSaved} onSaved={() => setJustSaved(true)}
        finished={['completed', 'archived'].includes(detail.table.lifecycle_status)} />}
      <AddWhoCame tableId={tableId} first={coming.length === 0} />
    </div>
  );
}

/**
 * Someone came who never took a seat through the link (asked on WhatsApp, a
 * friend at the door): the host adds them here, and they get their thank-you
 * like everyone else (Adrian, 2026-12-15).
 */
function AddWhoCame({ tableId, first }: { tableId: string; first: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const add = useMutation({
    mutationFn: () => api.tables.addGuestWhoCame(tableId, { name: name.trim(), phone: phone || null }),
    retry: false,
    onSuccess: () => {
      setName('');
      setPhone('');
      return queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) });
    },
  });
  return (
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); if (name.trim()) add.mutate(); }} data-host-add-who-came>
      <input type="text" className="htp-write htp-write-lead" value={name} maxLength={80} autoComplete="off" aria-label="Name"
        placeholder={first ? 'A guest’s name' : 'Someone else came'} onChange={event => setName(event.target.value)} />
      {name.trim() && <PhoneNumberInput label="Their WhatsApp, for the thank-you" value={phone} onChange={setPhone} />}
      {add.isError && <p className={tableQuiet} role="alert">{add.error.message}</p>}
      {name.trim() && (
        <div className="flex justify-end">
          <Button type="submit" className="tap-target" disabled={add.isPending}>{add.isPending ? 'Adding…' : 'Add'}</Button>
        </div>
      )}
    </form>
  );
}

/** What the list starts from: everyone not saved as absent. */
export function startingWhoCame(guests: ReadonlyArray<Pick<HostedTableGuest, 'id' | 'attended'>>): Set<string> {
  return new Set(guests.filter(guest => guest.attended !== 0).map(guest => guest.id));
}

function MarkWhoCame({ tableId, title, guests, finished, justSaved, onSaved }: {
  tableId: string; title: string; guests: HostedTableGuest[];
  /** Who came has been saved once, which is what finishes the table. */
  finished: boolean;
  justSaved: boolean;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState(() => startingWhoCame(guests));
  // While the one link for the whole table is open, that is the thank-you each guest gets.
  const tableLink = useHostThanks(tableId, finished).data?.link ?? '';
  // A guest the host added arrives already marked as having come. That is not
  // the table saved: until Save has finished the table there is a Save to
  // press, and no thank-you link to make (the worker gives none before then).
  const saved = finished && guests.some(guest => guest.attended === 0 || guest.attended === 1);
  const changed = guests.some(guest => chosen.has(guest.id) !== (guest.attended === 1));
  const save = useMutation({
    mutationFn: () => api.tables.markWhoCame(tableId, [...chosen]),
    retry: false,
    // Saving who came finishes the table, which is what opens the recap box below: read it again too.
    onSuccess: () => {
      onSaved();
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) }),
        queryClient.invalidateQueries({ queryKey: hostedTableRecapKey(tableId) }),
        queryClient.invalidateQueries({ queryKey: hostThanksKey(tableId) }),
      ]);
    },
  });
  const toggle = (id: string) => setChosen(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return (
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); save.mutate(); }} data-host-who-came>
      <fieldset>
        <legend className="sr-only">Who came</legend>
        {guests.map(guest => (
          <div key={guest.id} className="htp-row flex flex-wrap items-center justify-between gap-x-3">
            <label className="htp-came">
              <input type="checkbox" checked={chosen.has(guest.id)} onChange={() => toggle(guest.id)} />
              <SeatCup className={chosen.has(guest.id) ? 'htc-cup-taken' : 'htc-cup-free'} />
              <span className="htp-name">{guest.full_name}</span>
            </label>
            {finished && guest.attended === 1 && chosen.has(guest.id) && <ThanksRow key={tableLink} tableId={tableId} title={title} guest={guest} tableLink={tableLink} />}
          </div>
        ))}
      </fieldset>
      {save.isError && <p className={tableQuiet} role="alert">{save.error.message}</p>}
      {justSaved && saved && !changed && <p className={tableQuiet} role="status">Saved.</p>}
      {!(saved && !changed) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="submit" className="tap-target" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save who came'}
          </Button>
        </div>
      )}
    </form>
  );
}

function ThanksRow({ tableId, title, guest, tableLink }: { tableId: string; title: string; guest: HostedTableGuest; tableLink: string }) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState(tableLink);
  async function issue(): Promise<string | null> {
    if (link) return link;
    setBusy(true);
    try {
      const issued = await api.tables.thanksLink(tableId, guest.id);
      const url = new URL('/after-sit', window.location.origin);
      url.hash = issued.credential;
      setLink(url.href);
      return url.href;
    } catch {
      setFeedback('Could not make the link. Try again.');
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    const href = await issue();
    if (!href) return;
    try {
      await navigator.clipboard.writeText(href);
      setFeedback(tableLink ? 'Copied.' : `Copied. Send it only to ${guest.full_name}.`);
    } catch {
      setFeedback('Could not copy the link. Try again.');
    }
  }
  const sends = link ? thanksSends(guest, title, link) : null;
  return (
    <div className="flex flex-wrap items-center" data-host-came={guest.id}>
      {sends ? (
        sends.whatsapp
          ? <a className="btn-quiet btn-sm tap-target" href={sends.whatsapp} target="_blank" rel="noreferrer"
            aria-label={`Send ${guest.full_name} their thank-you in WhatsApp`}>WhatsApp</a>
          : <a className="btn-quiet btn-sm tap-target" href={sends.email}
            aria-label={`Send ${guest.full_name} their thank-you by email`}>Email</a>
      ) : (
        <Button type="button" size="sm" variant="quiet" className="tap-target" disabled={busy} onClick={() => void issue()}
          aria-label={`Send their thank-you to ${guest.full_name}`}>Thank-you</Button>
      )}
      <Button type="button" size="sm" variant="quiet" className="tap-target" disabled={busy} onClick={() => void copy()}
        aria-label={`Copy their thank-you link for ${guest.full_name}`}>Copy</Button>
      {feedback && <p className={`${tableQuiet} w-full`} role="status">{feedback}</p>}
    </div>
  );
}

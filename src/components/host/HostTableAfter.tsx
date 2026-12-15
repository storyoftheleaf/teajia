// The `after` part of /account/host/:id (Launch 2, H4): once the table's time
// has come, the host marks who came and copies each one their thank-you link.
// Below it sits the host's private guest book (GuestBookPrivate, H9).
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GuestBookReview } from '../../admin/components/GuestBookReview';
import { Button } from '../shared/Button';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { anyoneHostsOpen } from '../../lib/anyoneHosts';
import { teaTableOpen } from '../../lib/teaTable';
import type { HostedTableGuest } from '../../lib/hostingApi';
import { GuestBookPrivate } from './GuestBookPrivate';
import { PhoneNumberInput } from '../shared/PhoneNumberInput';
import { sessionMoment } from '../../../shared/sessionEnd';
import { hostSmallText, hostTablePath, hostTableQueryKey, thanksSends, hostText, tableHasBegun, type HostTablePartProps } from './hostTableParts';

export function HostTableAfter(props: HostTablePartProps) {
  const { detail } = props;
  const begun = tableHasBegun(detail.table.event_date);
  // Who came is marked once the table has ended, by the same end the worker
  // reads (shared/sessionEnd.ts); saving it finishes the table (review A9-4).
  const ended = sessionMoment({
    event_date: detail.table.event_date, event_end_date: detail.table.event_end_date,
    timezone: detail.table.timezone, lifecycle_status: detail.table.lifecycle_status,
  }) === 'after';
  return (
    <section aria-labelledby="host-part-after" data-host-part="after" className="space-y-5">
      <h2 id="host-part-after" className={TYPOGRAPHY_CLASSES.h2}>After</h2>
      {ended ? <WhoCame {...props} /> : <p className={hostText}>When the table has ended, mark who came here.</p>}
      {ended && <RecapLine tableId={props.tableId} />}
      {anyoneHostsOpen() && ['completed', 'archived'].includes(detail.table.lifecycle_status) &&
        <GuestBookReview eventId={props.tableId} reviewer="host" />}
      {begun && <GuestBookPrivate {...props} />}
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
/**
 * The way to the recap from the table's own page (review W2-7): it is written
 * on that table's page in Manage. The Tea Table is named only while it is open.
 */
export function RecapLine({ tableId }: { tableId: string }) {
  const words = teaTableOpen() ? 'Write the recap and share it on the Tea Table' : 'Write the recap';
  return (
    <p className={hostText} data-host-recap-line>
      <Link className="btn-quiet tap-target" to={`/admin/events/${encodeURIComponent(tableId)}?tab=post-session`}
        state={{ backTo: hostTablePath(tableId) }}>{words}</Link>
    </p>
  );
}

function WhoCame({ tableId, detail }: HostTablePartProps) {
  const coming = detail.guests.filter(guest => guest.status === 'confirmed');
  return (
    <div className="space-y-5">
      {coming.length > 0 && <MarkWhoCame key={coming.map(guest => `${guest.id}:${guest.attended}`).join(',')} tableId={tableId} title={detail.table.title} guests={coming} />}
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
      <p className={hostText}>{first ? 'Who came? Add each guest, and send them their thank-you with the teas you poured.' : 'Someone came without a seat? Add them.'}</p>
      <label className="block">
        <span className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Name</span>
        <input type="text" className="btn-field mt-1 block min-h-tap w-full min-w-0" value={name} maxLength={80} autoComplete="off" onChange={event => setName(event.target.value)} />
      </label>
      <PhoneNumberInput label="WhatsApp (to send their thank-you)" value={phone} onChange={setPhone} />
      {add.isError && <p className={hostSmallText} role="alert">{add.error.message}</p>}
      <div className="flex justify-end">
        <Button type="submit" className="tap-target" disabled={add.isPending || !name.trim()}>{add.isPending ? 'Adding…' : 'Add who came'}</Button>
      </div>
    </form>
  );
}

/** What the list starts from: everyone not saved as absent. */
export function startingWhoCame(guests: ReadonlyArray<Pick<HostedTableGuest, 'id' | 'attended'>>): Set<string> {
  return new Set(guests.filter(guest => guest.attended !== 0).map(guest => guest.id));
}

function MarkWhoCame({ tableId, title, guests }: { tableId: string; title: string; guests: HostedTableGuest[] }) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState(() => startingWhoCame(guests));
  const saved = guests.some(guest => guest.attended === 0 || guest.attended === 1);
  const changed = guests.some(guest => chosen.has(guest.id) !== (guest.attended === 1));
  const save = useMutation({
    mutationFn: () => api.tables.markWhoCame(tableId, [...chosen]),
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) }),
  });
  const toggle = (id: string) => setChosen(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return (
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); save.mutate(); }} data-host-who-came>
      <fieldset className="space-y-1">
        <legend className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Who came</legend>
        {guests.map(guest => (
          <div key={guest.id} className="flex flex-wrap items-center justify-between gap-2">
            <label className={`${hostText} flex min-h-tap items-center gap-2`}>
              <input type="checkbox" className="accent-tea-gold" checked={chosen.has(guest.id)} onChange={() => toggle(guest.id)} />
              {guest.full_name}
            </label>
            {guest.attended === 1 && chosen.has(guest.id) && <ThanksRow tableId={tableId} title={title} guest={guest} />}
          </div>
        ))}
      </fieldset>
      {save.isError && <p className={hostSmallText} role="alert">{save.error.message}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {saved && !changed && !save.isPending && <p className={`${hostSmallText} mr-auto`} role="status">Saved.</p>}
        <Button type="submit" className="tap-target" disabled={save.isPending || (saved && !changed)}>
          {save.isPending ? 'Saving…' : 'Save who came'}
        </Button>
      </div>
    </form>
  );
}

function ThanksRow({ tableId, title, guest }: { tableId: string; title: string; guest: HostedTableGuest }) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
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
      setFeedback(`Copied. Send it only to ${guest.full_name}.`);
    } catch {
      setFeedback('Could not copy the link. Try again.');
    }
  }
  const sends = link ? thanksSends(guest, title, link) : null;
  return (
    <div className="flex flex-wrap items-center gap-2" data-host-came={guest.id}>
      {sends ? (
        sends.whatsapp
          ? <a className="btn-secondary btn-sm tap-target" href={sends.whatsapp} target="_blank" rel="noreferrer"
            aria-label={`Send ${guest.full_name} their thank-you in WhatsApp`}>Send in WhatsApp</a>
          : <a className="btn-secondary btn-sm tap-target" href={sends.email}
            aria-label={`Send ${guest.full_name} their thank-you by email`}>Send by email</a>
      ) : (
        <Button type="button" size="sm" variant="secondary" className="tap-target" disabled={busy} onClick={() => void issue()}
          aria-label={`Send their thank-you to ${guest.full_name}`}>Send their thank-you</Button>
      )}
      <Button type="button" size="sm" variant="quiet" className="tap-target" disabled={busy} onClick={() => void copy()}
        aria-label={`Copy their thank-you link for ${guest.full_name}`}>Copy their thank-you link</Button>
      {feedback && <p className={`${hostSmallText} w-full`} role="status">{feedback}</p>}
    </div>
  );
}

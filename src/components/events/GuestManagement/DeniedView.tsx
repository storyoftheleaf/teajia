import React, { Suspense, lazy, useId, useState } from 'react';
import type { EventAttendee, TeaEvent } from '../../../types/events';
import { formatEventDate } from './helpers';
import HostedByFoot from './HostedByFoot';

const InterestCapture = lazy(() => import('../InterestCapture'));

interface DeniedViewProps {
  attendee: EventAttendee;
  event: TeaEvent;
  statusBanner: React.ReactNode;
  /** "I really should be there": sends the guest's optional line to this table's host, once (worker/src/seatAskAgain.ts). */
  askAgain?: { send: (note: string) => void; sending: boolean; failed: string | null };
}

export const ASK_AGAIN_NOTE_MAX = 280;

/** Why a person's own table said no, in two plain sentences, and what the guest can still do. */
export function privateHostNoWhy(hostName: string | null | undefined): string {
  const host = hostName?.trim().split(/\s+/)[0] || 'the host';
  return `This is ${host}’s own table and ${host} chooses who sits. If ${host} would want you there, say so. Only ${host} sees it.`;
}

/** The one line a declined guest reads on a person's own table: the host's name, and no promise the host never made. */
export function privateHostNoLine(hostName: string | null | undefined): string {
  return `${hostName?.trim() || 'The host'} could not seat you this time.`;
}

const DeniedView: React.FC<DeniedViewProps> = ({ attendee, event, statusBanner, askAgain }) => {
  // A person's own table says one plain line; the longer words are the shop's, for Teajia's own tables.
  const ownTable = event.privateHost === true;
  // Once, before the table begins: the guest may tell the host they really should be there (Adrian, 2026-12-16).
  const mayAsk = ownTable && attendee.mayAskAgain === true && Boolean(askAgain);
  const [note, setNote] = useState('');
  const noteId = useId();
  const hostFirst = event.host?.name?.trim().split(/\s+/)[0] || 'the host';
  return (
    <div className="page-bleed min-h-screen bg-tea-bg animate-[fadeIn_0.5s_ease-out] pb-nav">
      {statusBanner}
      <div className="max-w-md mx-auto px-6 py-16">
        {/* Event context */}
        <div className="text-center mb-10">
          <p className="text-ui-10 uppercase tracking-[0.3em] text-tea-text-sec mb-3">
            {formatEventDate(event.eventDate, event.timezone)}
          </p>
          <h1 className="font-serif text-2xl text-tea-text mb-1">{event.title}</h1>
          {event.areaHint && (
            <p className="text-sm text-tea-text-sec mt-1">{event.areaHint}</p>
          )}
        </div>

        {/* Main message */}
        <div className="p-7 bg-tea-surface border border-tea-border rounded-md text-center mb-6">
          <div className="w-10 h-10 rounded-full bg-tea-border flex items-center justify-center mx-auto mb-5">
            <span className="text-xl font-serif text-tea-text-sec">茶</span>
          </div>
          <p className={`font-serif text-lg text-tea-text leading-snug ${ownTable && !attendee.denialMessage && !mayAsk ? '' : 'mb-4'}`} data-testid="denied-line">
            {ownTable ? privateHostNoLine(event.host?.name) : "We couldn't fit you in this time."}
          </p>
          {attendee.denialMessage ? (
            <p className="text-sm text-tea-text-sec leading-relaxed italic pl-4 text-left">
              <span className="text-tea-text-dim font-serif text-base mr-1">“</span>
              {attendee.denialMessage}
              <span className="text-tea-text-dim font-serif text-base ml-1">”</span>
            </p>
          ) : !ownTable && (
            <p className="text-sm text-tea-text-sec leading-relaxed max-w-xs mx-auto">
              Our sessions are small by design. We balance first-time guests, returning
              members, and the tea itself. Sometimes the timing simply doesn't align.
            </p>
          )}
          {mayAsk && askAgain && (
            <form className={`text-left ${attendee.denialMessage ? 'mt-5' : ''}`} data-testid="ask-again"
              onSubmit={submitted => { submitted.preventDefault(); if (!askAgain.sending) askAgain.send(note); }}>
              <p className="text-sm text-tea-text-sec leading-relaxed text-center" data-testid="denied-why">{privateHostNoWhy(event.host?.name)}</p>
              <label htmlFor={noteId} className="sr-only">A line for {hostFirst}, if you like</label>
              <input id={noteId} type="text" value={note} maxLength={ASK_AGAIN_NOTE_MAX} disabled={askAgain.sending} autoComplete="off"
                onChange={changed => setNote(changed.target.value)} placeholder={`A line for ${hostFirst}, if you like`}
                className="mt-4 w-full rounded-md border border-tea-border bg-tea-bg px-3 py-2.5 text-ui-14 text-tea-text placeholder:text-tea-text-dim focus:border-tea-gold focus:outline-none" />
              <button type="submit" disabled={askAgain.sending} className="btn-primary tap-target mt-3 w-full" data-testid="ask-again-send">
                {askAgain.sending ? 'Sending…' : 'I really should be there'}
              </button>
              {askAgain.failed && <p role="alert" className="mt-3 text-center text-ui-13 text-tea-text-sec">{askAgain.failed}</p>}
            </form>
          )}
        </div>

        {!ownTable && (
          <>
        {/* Reassurance */}
        <div className="space-y-3 mb-10">
          <p className="text-sm text-tea-text-sec leading-relaxed text-center">
            This doesn't close the door. Being on the list means you'll be considered
            first when the next session opens.
          </p>
        </div>

        {/* Next session capture */}
        <div className="border-t border-tea-border pt-8">
          <p className="text-xs text-tea-text-sec text-center mb-5">
            Stay on the list for the next one
          </p>
          <Suspense fallback={null}>
            <InterestCapture slug={event.slug} />
          </Suspense>
        </div>
          </>
        )}

        <div className="text-center pt-10 pb-4">
          <HostedByFoot event={event} className="text-ui-10 uppercase tracking-[0.3em] text-tea-text-sec/40" />
        </div>
      </div>
    </div>
  );
};

export default DeniedView;

// Under the tear line once a seat is asked for: the guest's own pass. Their
// seat's state and page, a +1 who gets their own invitation and asks for
// their own seat (Adrian, 2026-12-02: "for +1 they reg also"; "her seat is
// not held until she claims it"), and the account offered once.
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShareLinkRow } from '../shared/ShareLinkRow';
import { guestSignInPath } from '../../lib/authNavigation';
import { holdKeepTeaser } from '../../lib/keepTeaser';

const SEAT_WORDS: Record<string, string> = {
  confirmed: 'Your seat is held',
  requested: 'Seat asked for',
  waitlist: 'On the waiting list',
};

export function YourPass({ status, name, token, inviteUrl, title, signedIn, ownLink, children }: {
  status: string;
  name?: string | null;
  token?: string | null;
  inviteUrl: string;
  title: string;
  signedIn: boolean;
  /** At a by-link door, where no contact was given: the seat's own link to keep. */
  ownLink?: string | null;
  /** More of the guest's own pass, such as asking for a tea. */
  children?: React.ReactNode;
}) {
  const location = useLocation();
  const [friend, setFriend] = useState('');
  const [copied, setCopied] = useState(false);
  const copyOwnLink = () => {
    if (!ownLink) return;
    navigator.clipboard?.writeText(ownLink).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }).catch(() => undefined);
  };
  const friendName = friend.trim().split(/\s+/)[0] ?? '';
  const message = friendName ? `${friendName}, come to ${title} with me:` : `Come to ${title} with me:`;

  return (
    <div className="flex flex-col gap-5" data-testid="your-pass">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="label-caps text-tea-gold" data-testid="my-seat">{SEAT_WORDS[status] ?? 'Seat asked for'}</p>
        {name && <p className="font-display text-ui-20 text-tea-text">{name}</p>}
      </div>
      {status === 'requested' && (
        <p className="text-ui-14 text-tea-text-sec">The host will answer you, and this pass shows the answer.</p>
      )}
      {ownLink && (
        <div className="flex flex-col gap-2" data-testid="seat-by-link-done">
          <p className="text-ui-14 text-tea-text-sec">Keep this link. It is your own page for this table, and the way back to your seat.</p>
          <p className="break-all rounded-md border border-tea-border bg-tea-bg px-3 py-2.5 text-ui-13 text-tea-text">{ownLink}</p>
          <button type="button" onClick={copyOwnLink} className="btn-primary tap-target w-full justify-center">
            {copied ? 'Copied' : 'Copy my link'}
          </button>
        </div>
      )}
      {token && (
        <Link to={`/m/${encodeURIComponent(token)}`} className="btn-secondary tap-target w-full justify-center">
          Open your pass
        </Link>
      )}

      {!signedIn && (
        // A guest who asked with only a name and a number becomes a guest for good with
        // one emailed code: her name and number come with the seat (Adrian, 2026-12-13).
        <div className="flex flex-col gap-3 rounded-md border border-tea-border p-4" data-testid="keep-sit-invite">
          <p className="label-caps text-tea-gold">Keep this sit</p>
          <p className="text-ui-14 text-tea-text-sec">
            Your email is all it takes, no password. The teas, your photos and your words from this table stay with you,
            and the next table already knows your name.
          </p>
          <Link to={guestSignInPath(`${location.pathname}?keep=1`)} className="btn-primary tap-target w-full justify-center"
            // The sign-in page is headed by the seat she is keeping, not "Welcome back" (guest walk, C8).
            onClick={() => holdKeepTeaser({ path: location.pathname, from: '', teas: [], what: { seatAt: title } })}>
            Keep this sit
          </Link>
        </div>
      )}

      <div className="rounded-md border border-dashed border-tea-border p-4" data-testid="bring-someone">
        <label htmlFor="pass-friend" className="label-caps text-tea-text-sec">Bringing someone?</label>
        <input id="pass-friend" type="text" value={friend} maxLength={60} autoComplete="off"
          onChange={event => setFriend(event.target.value)} placeholder="Their name"
          className="mt-2 w-full rounded-md border border-tea-border bg-tea-bg px-3 py-2.5 text-ui-14 text-tea-text placeholder:text-tea-text-dim focus:border-tea-gold focus:outline-none" />
        <p className="mt-2 text-ui-14 text-tea-text-sec">
          Seats are limited, so {friendName || 'they'} claim{friendName ? 's' : ''} their own seat here.
          {' '}Their seat is not held until they claim it.
        </p>
        <ShareLinkRow url={inviteUrl} message={message} className="mt-2" />
      </div>

      {children}
    </div>
  );
}

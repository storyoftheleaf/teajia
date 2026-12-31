import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../components/shared/Button';
import { GuestBook } from '../components/events/GuestBook';
import { PlaylistSection } from '../components/events/PlaylistSection';
import { PrivateKeptSetup } from '../components/events/PrivateKeptSetup';
import { PrivateSessionReflection } from '../components/events/PrivateSessionReflection';
import { SessionGallery } from '../components/events/SessionGallery';
import { ThanksTeas } from '../components/events/ThanksTeas';
import { PaperNotesLine } from '../components/events/PaperNotesLine';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import type { InventoryItem } from '../types';
import { anyoneHostsOpen } from '../lib/anyoneHosts';
import type { SitSignInReturn } from '../lib/sitSignInReturn';
import { ApiError, currentSignInToken } from '../lib/api';
import { useAppStore } from '../lib/store';
import { holdKeepTeaser } from '../lib/keepTeaser';
import { recapPath } from '../lib/publicSitConnections';
import { teaSpacePath } from './teaHouses/teaSpacePath';
import {
  afterSitDeviceKey, askToKeepSit, forgetKeepSit, currentAfterSitCredential, getAfterSitRevision, keepSitAsked, keepSitInAccount,
  lookupAfterSitRecap, subscribeAfterSitCredential, type AfterSitRecap,
} from '../lib/afterSitAccess';

type RecapState =
  | { status: 'loading' | 'missing' | 'error' }
  | { status: 'device-copy'; deviceKey: string }
  | { status: 'ready'; recap: AfterSitRecap; deviceKey: string };

type AddToCart = (item: InventoryItem, grams: number, totalUsd: number) => void;

export default function AfterSitPage({ onAddToCart }: { onAddToCart?: AddToCart }) {
  const { state, key } = useLocation();
  const revision = useSyncExternalStore(subscribeAfterSitCredential, getAfterSitRevision);
  const credential = currentAfterSitCredential(state);
  // Keyed by the link too: a link reopened in this tab can arrive under the same entry key, and one sit's recap must never carry another's credential.
  return <AfterSitContent key={`${key}:${revision}:${credential}`} credential={credential} onAddToCart={onAddToCart} />;
}

/** The after-sit page for one link, also shown on the guest's own seat link once the sit is over. */
export function AfterSitContent({ credential, seatToken, onAddToCart }: { credential: string; seatToken?: string; onAddToCart?: AddToCart }) {
  const [state, setState] = useState<RecapState>({ status: credential ? 'loading' : 'missing' });
  const [attempt, setAttempt] = useState(0);
  const userId = useAppStore(store => store.activeUserId);

  useEffect(() => {
    if (!credential) return;
    let current = true;
    void Promise.all([lookupAfterSitRecap(credential, currentSignInToken()), afterSitDeviceKey(credential)]).then(
      ([recap, deviceKey]) => {
        if (!current) return;
        if (recap) setState({ status: 'ready', recap, deviceKey });
        else {
          const saved = readDeviceSetup(deviceKey);
          setState(saved ? { status: 'device-copy', deviceKey } : { status: 'missing' });
        }
      },
      () => { if (current) setState({ status: 'error' }); },
    );
    return () => { current = false; };
  }, [credential, attempt, userId]);

  return (
    <article aria-label="After the sit" className="mx-auto flex w-full max-w-xl flex-col gap-4 py-6">
      {state.status === 'loading' && <p role="status" className={TYPOGRAPHY_CLASSES.body}>Opening your recap…</p>}
      {state.status === 'missing' && (
        <>
          <h1 className={TYPOGRAPHY_CLASSES.h1}>After the sit</h1>
          <p className={TYPOGRAPHY_CLASSES.body}>Open the personal link from your host. If it has expired, ask your host for a new one.</p>
        </>
      )}
      {state.status === 'error' && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className={TYPOGRAPHY_CLASSES.body}>Couldn’t open your recap.</p>
          <Button variant="secondary" type="button" className="tap-target" onClick={() => {
            setState({ status: 'loading' });
            setAttempt(value => value + 1);
          }}>Try again</Button>
        </div>
      )}
      {state.status === 'device-copy' && (
        <>
          <h1 className={TYPOGRAPHY_CLASSES.h1}>After the sit</h1>
          <p className={TYPOGRAPHY_CLASSES.body}>Ask your host for a new recap link. You still have a copy of the sit on this device.</p>
          <DeviceSetup key={state.deviceKey} deviceKey={state.deviceKey} onRemoved={() => setState({ status: 'missing' })} />
        </>
      )}
      {state.status === 'ready' && <SitRecap {...state} credential={credential} seatToken={seatToken} onAddToCart={onAddToCart}
        onKept={() => setAttempt(value => value + 1)} />}
    </article>
  );
}

function SitRecap({ recap, deviceKey, credential, seatToken, onAddToCart, onKept }: {
  recap: AfterSitRecap; deviceKey: string; credential: string; seatToken?: string; onAddToCart?: AddToCart; onKept: () => void;
}) {
  const { pathname, search } = useLocation();
  const userId = useAppStore(store => store.activeUserId);
  // A seat no account holds yet: signed in, she keeps the sit first, and then
  // the setup, the photographs and the Guest Book open as for any linked guest.
  const keepFirst = recap.seat === 'open' && Boolean(userId);
  const date = new Date(recap.event.event_date);
  const displayDate = Number.isNaN(date.getTime()) ? recap.event.event_date : date.toLocaleDateString(undefined, {
    dateStyle: 'long',
    ...(recap.event.event_date.length === 10 ? { timeZone: 'UTC' } : {}),
  });

  return (
    <>
      <header>
        <h1 className={`${TYPOGRAPHY_CLASSES.h1} break-words`}>{recap.event.title}</h1>
        <time dateTime={recap.event.event_date} className={TYPOGRAPHY_CLASSES.bodyLight}>{displayDate}</time>
        {(recap.host || recap.space) && (
          <p className={`${TYPOGRAPHY_CLASSES.bodyLight} break-words`} data-testid="after-sit-doors">
            {recap.host && <>Hosted by <Link to={`/people/${encodeURIComponent(recap.host.slug)}`} className={TYPOGRAPHY_CLASSES.link}>{recap.host.name}</Link></>}
            {recap.host && recap.space && ' · '}
            {recap.space && <>At <Link to={teaSpacePath(recap.space.id)} className={TYPOGRAPHY_CLASSES.link}>{recap.space.name}</Link></>}
          </p>
        )}
      </header>
      {recap.host_note && <p className={`${TYPOGRAPHY_CLASSES.body} whitespace-pre-wrap break-words`}>{recap.host_note}</p>}
      <ThanksTeas teas={recap.teas} served={recap.served} thanksRef={recap.thanks_ref} onAddToCart={onAddToCart} />
      {recap.reading && (
        <p className={TYPOGRAPHY_CLASSES.body}>
          To read <Link to={`/article/${encodeURIComponent(recap.reading.slug)}`}
            className={TYPOGRAPHY_CLASSES.link}>{recap.reading.title}</Link>
        </p>
      )}
      {recap.playlist_url && <PlaylistSection playlistUrl={recap.playlist_url} />}
      {/* The paper notes offer (J8) and the photographs from the table (J7) are Launch 3's:
          with its switch off the page is main's (A3). */}
      {anyoneHostsOpen() && recap.is_tasting && <PaperNotesLine teas={recap.journal_teas ?? []} />}
      {recap.seat === 'open' && <KeepSit recap={recap} credential={credential} onKept={onKept} />}
      {!keepFirst && (
        <>
          <PrivateKeptSetup token={credential} setupId={recap.event.id} teas={recap.teas}
            afterSit={{ cacheKey: deviceKey, deviceFallback: <DeviceSetup key={deviceKey} recap={recap} deviceKey={deviceKey}
              signInReturn={seatToken ? { path: pathname + search } : { path: '/after-sit', afterSitCredential: credential }} /> }} />
          {anyoneHostsOpen() && <SessionGallery credential={credential} galleryKey={deviceKey} setupId={recap.event.id} />}
          {seatToken && <PrivateSessionReflection token={seatToken} seatScoped />}
          <GuestBook token={credential} afterSitKey={deviceKey} setupId={recap.event.id} teas={recap.teas} />
        </>
      )}
      {(recap.recap_slug || recap.seat === 'yours') && (
        <nav aria-label="From here" className="mt-4 flex flex-wrap items-center gap-2">
          {recap.recap_slug && <Link to={recapPath(recap.recap_slug)} className="btn-secondary tap-target">The recap</Link>}
          {recap.seat === 'yours' && <Link to="/account/sits" className="btn-secondary tap-target">Your tables</Link>}
        </nav>
      )}
    </>
  );
}

function readDeviceSetup(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function DeviceSetup({ recap, deviceKey, onRemoved, signInReturn }: {
  recap?: AfterSitRecap; deviceKey: string; onRemoved?: () => void; signInReturn?: SitSignInReturn;
}) {
  const [saved, setSaved] = useState(() => readDeviceSetup(deviceKey));
  const [error, setError] = useState(false);

  function change(keep: boolean) {
    try {
      const snapshot = keep && recap ? [recap.event.title, recap.event.event_date, ...recap.teas.map(tea => tea.name)].join('\n') : null;
      if (snapshot) localStorage.setItem(deviceKey, snapshot);
      else localStorage.removeItem(deviceKey);
      setSaved(snapshot);
      setError(false);
      if (!keep) onRemoved?.();
    } catch {
      setError(true);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {saved ? (
          <>
            <p role="status" className={TYPOGRAPHY_CLASSES.bodyLight}>Saved on this device</p>
            <a className="btn-secondary tap-target" href={`data:text/plain;charset=utf-8,${encodeURIComponent(saved)}`}
              download="teajia-sit.txt">Download this sit</a>
            <Button variant="quiet" type="button" className="tap-target" onClick={() => change(false)}>Undo</Button>
          </>
        ) : recap && (
          <Button type="button" variant={recap.seat === 'open' ? 'secondary' : 'primary'} className="tap-target" onClick={() => change(true)}>Save on this device</Button>
        )}
      </div>
      {signInReturn && recap?.seat !== 'open' && (
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-2`}>
          To save in Your sits, <Link to="/signin" state={{ sitReturn: signInReturn }} className={TYPOGRAPHY_CLASSES.link}>sign in</Link>
          {' '}with the account linked to your seat.
        </p>
      )}
      {error && <p role="alert" className={TYPOGRAPHY_CLASSES.bodyLight}>This browser couldn’t update your saved sit.</p>}
    </>
  );
}

/**
 * Keep this sit, for a seat no account holds yet. Signed out, it opens the
 * email code (one box makes the account for a newcomer) and comes back here;
 * signed in, it links the seat to her account, by itself when she asked
 * before signing in.
 */
function KeepSit({ recap, credential, onKept }: { recap: AfterSitRecap; credential: string; onKept: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accountId = useAppStore(store => store.activeAccountId);
  const userId = useAppStore(store => store.activeUserId);
  const [state, setState] = useState<'idle' | 'keeping' | 'error' | 'taken'>('idle');
  const asked = useRef(false);

  async function keep(signedIn: string) {
    setState('keeping');
    try {
      await keepSitInAccount(credential, { accountId, userId: signedIn });
      forgetKeepSit();
      void queryClient.invalidateQueries();
      onKept();
    } catch (error) {
      forgetKeepSit();
      setState(error instanceof ApiError && error.status === 409 ? 'taken' : 'error');
    }
  }

  useEffect(() => {
    if (!userId || asked.current || !keepSitAsked(credential)) return;
    asked.current = true;
    void keep(userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on the way back from signing in
  }, [userId, credential]);

  function signInToKeep() {
    askToKeepSit(credential);
    holdKeepTeaser({ path: '/after-sit', from: recap.event.title, teas: recap.teas.map(tea => ({ name: tea.name })) });
    navigate('/signin', { state: { sitReturn: { path: '/after-sit', afterSitCredential: credential } } });
  }

  return (
    <section aria-label="Keep this sit" className="flex flex-col gap-2">
      {/* One row: the button, and beside it what keeping gives (Adrian, 2026-12-16: "too much vertical"). */}
      <div className="flex items-center gap-3">
        {userId ? (
          <Button type="button" className="tap-target shrink-0" disabled={state === 'keeping'} onClick={() => void keep(userId)}>
            {state === 'keeping' ? 'Keeping…' : 'Keep this sit'}
          </Button>
        ) : (
          <Button type="button" className="tap-target shrink-0" onClick={signInToKeep}>Keep this sit</Button>
        )}
        <p className="min-w-0 text-ui-13 leading-snug text-tea-text-sec">
          {userId ? 'Its teas, your photos and your words stay with you.' : 'Its teas and your photos stay with you. Your email is all it takes, no password.'}
        </p>
      </div>
      {state === 'taken' && <p role="alert" className={TYPOGRAPHY_CLASSES.bodyLight}>This seat is kept in another account. Sign in with that one to add to it.</p>}
      {state === 'error' && <p role="alert" className={TYPOGRAPHY_CLASSES.bodyLight}>Couldn’t keep this sit. Try again.</p>}
    </section>
  );
}

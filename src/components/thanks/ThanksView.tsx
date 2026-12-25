// What a guest reads and does on the thank-you for a whole table (Adrian,
// 2026-12-24): the host's words, the teas to take home or taste again, coming
// again, their photographs, and last an account that holds it all. One thing
// at a time, and nothing asked before the thanks is read. The host reads the
// same view over before saying yes (`preview`), where nothing is saved.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sessionInstant } from '../../../shared/sessionEnd';
import type { InventoryItem } from '../../types';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { API_URL } from '../../lib/api';
import { authPagePath, guestSignInPath } from '../../lib/authNavigation';
import { googleSignInHref } from '../../lib/googleSignInNonce';
import { holdKeepTeaser } from '../../lib/keepTeaser';
import { mediaUrl } from '../../lib/mediaUrl';
import type { ThanksGuestState, ThanksPageData } from '../../lib/tableThanks';
import { GoogleDoor } from '../auth/GoogleDoor';
import { PlaylistSection } from '../events/PlaylistSection';
import { sessionOfferItem } from '../sessions/SessionTeaRow';
import { Button } from '../shared/Button';
import { ThanksComeAgain } from './ThanksComeAgain';
import { ThanksPhotos } from './ThanksPhotos';
import { ThanksTeaPath, type AddToCart } from './ThanksTeaPath';

export function thanksDay(date: string, timezone: string | null): string {
  // A time stored without an offset is the table's own wall clock (shared/sessionEnd.ts), never the viewer's.
  const at = sessionInstant(date, timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)?.at;
  if (at === undefined) return '';
  const words = (timeZone?: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(at).replace(',', '');
  try { return words(timezone ?? undefined); } catch { return words(); }
}

export interface ThanksActions {
  code: string;
  guest: ThanksGuestState | undefined;
  signedIn: boolean;
  onGuest: (state: ThanksGuestState) => void;
  onKeep: () => void;
  keeping: boolean;
  keepFailed: boolean;
}

export function ThanksView({ page, onAddToCart, actions }: {
  page: ThanksPageData;
  onAddToCart?: AddToCart;
  /** What the guest can do; absent while the host reads it over. */
  actions?: ThanksActions;
}) {
  const [hero, second, ...rest] = page.photos;
  const [touched, setTouched] = useState<InventoryItem | null>(null);
  const firstTea = page.teas.find(tea => tea.kind === 'tea' && tea.offer);
  const tea = touched ?? (firstTea?.kind === 'tea' && firstTea.offer ? sessionOfferItem(firstTea.offer.product) : null);
  return (
    <article aria-label="Thank you" className="page-bleed" data-testid="table-thanks">
      <div className="mx-auto w-full max-w-lg pb-nav-gap">
        {hero && <img src={hero.src} alt="The table" className="block max-h-[70dvh] w-full object-cover" />}
        <div className="grid gap-14 px-4 pt-6 sm:px-6">
          <header>
            <p className={`${T.label} text-tea-text-sec`}><time dateTime={page.date}>{thanksDay(page.date, page.timezone)}</time></p>
            <h1 className={`${T.h1} m-0 mt-2 break-words`}>{page.title}</h1>
            {page.note && <p className={`${T.body} mt-4 whitespace-pre-wrap break-words`}>{page.note}</p>}
            {page.from && <p className="mt-3 font-body text-ui-18 italic text-tea-text">{page.from}</p>}
          </header>

          <ThanksTeaPath teas={page.teas} thanksRef={page.thanks_ref} onAddToCart={onAddToCart} onTouched={setTouched} preview={!actions} />

          {(page.reading || page.playlist_url) && (
            <section aria-label="From the evening">
              {page.reading && <p className={T.body}>To read: <Link to={`/article/${encodeURIComponent(page.reading.slug)}`} className={T.link}>{page.reading.title}</Link></p>}
              {page.playlist_url && <PlaylistSection playlistUrl={page.playlist_url} />}
            </section>
          )}

          <ThanksComeAgain from={page.from} photo={second} actions={actions} />
          <ThanksPhotos photos={rest} from={page.from} actions={actions} />
          <ThanksAccount page={page} teaPhoto={tea?.image ? mediaUrl(tea.image) : null} actions={actions} />
        </div>
      </div>
    </article>
  );
}

/** The account, after they have something worth holding: what it holds, then the ways in. */
function ThanksAccount({ page, teaPhoto, actions }: { page: ThanksPageData; teaPhoto: string | null; actions?: ThanksActions }) {
  const back = actions ? `/thanks/${actions.code}?keep=1` : '/';
  const hold = () => {
    if (!actions) return;
    holdKeepTeaser({ path: `/thanks/${actions.code}`, from: '', teas: [], what: { evening: page.title } });
  };
  const ownPhoto = actions?.guest?.photos.at(-1)?.src;
  const tiles = [
    page.photos[0] && { src: page.photos[0].src, word: 'The evening' },
    teaPhoto && { src: teaPhoto, word: 'Your tea' },
    ownPhoto && { src: ownPhoto, word: 'Your photograph' },
  ].filter((tile): tile is { src: string; word: string } => Boolean(tile));
  const kept = Boolean(actions?.guest?.kept);
  return (
    <section aria-labelledby="thanks-account" data-testid="thanks-account">
      <h2 id="thanks-account" className={T.h2}>This is yours now</h2>
      <p className={`${T.body} mt-2`}>{kept ? 'It is in your tables, and stays there.'
        : actions?.signedIn ? 'Keep it with your other tables.' : 'Make your account and it stays, with every table after it.'}</p>
      {tiles.length > 0 && (
        <div className={`mt-5 grid h-72 gap-2 ${tiles.length > 1 ? 'grid-cols-[4fr_3fr]' : ''} ${tiles.length > 2 ? 'grid-rows-2' : ''}`}>
          {tiles.map((tile, index) => (
            <figure key={tile.word} className={`relative m-0 min-h-0 overflow-hidden ${tiles.length > 2 && index === 0 ? 'row-span-2' : ''}`}>
              <img src={tile.src} alt="" loading="lazy" className="h-full w-full object-cover" />
              <figcaption className="photo-word">{tile.word}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <div className="mt-6 grid justify-items-center gap-3">
        {kept ? <Link to="/account/sits" className="btn-secondary btn-lg tap-target w-full">Your tables</Link>
          : actions?.signedIn ? (
            <Button type="button" size="lg" fullWidth className="mx-auto tap-target" loading={actions.keeping} onClick={actions.onKeep}>Keep this table</Button>
          ) : actions ? (
            <>
              <GoogleDoor href={googleSignInHref(`${API_URL}/api/auth/google?return=${encodeURIComponent(authPagePath('signin', back))}`)}>Continue with Google</GoogleDoor>
              <Link to={guestSignInPath(back)} onClick={hold} className="btn-secondary btn-lg tap-target w-full">Create an account with email</Link>
              <Link to={authPagePath('signin', back)} className="btn-quiet tap-target">I have an account</Link>
            </>
          ) : (
            <>
              <span className="btn-secondary btn-words w-full">Continue with Google</span>
              <span className="btn-secondary btn-lg w-full">Create an account with email</span>
            </>
          )}
        {actions?.keepFailed && <p role="alert" className={T.bodyLight}>Could not keep it just now. Try again.</p>}
      </div>
    </section>
  );
}

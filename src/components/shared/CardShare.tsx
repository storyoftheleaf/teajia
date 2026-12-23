import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ShareArticle } from '../article/SharePanel';

/**
 * The one way anything on the site is shared (Adrian, 2026-12-20: "The share
 * makes much more sense if you can actually see the tea with the share. This
 * should be throughout my whole site"). Every share carries a picture card,
 * drawn by the Read share's own poster (`renderShareCard`), with the link.
 *
 * On a phone, Share opens the phone's own share menu with the card and the
 * link. The card is drawn ahead of the press: a phone opens its menu only
 * while the tap is fresh, and drawing it after the tap can outlast that. On a
 * computer, or when the menu refuses, the share sheet opens with the card,
 * Copy link, Save image and the rest.
 */
export type ShareCard = Pick<ShareArticle, 'title' | 'kicker' | 'image' | 'line' | 'plate'> & {
  subtitle?: string;
  /** Names the saved image. Defaults to the title. */
  slug?: string;
};

export type ShareTarget = { card: ShareCard; url: string };

/** A whole address on this site for a path, also while the page is drawn on the server. */
export const siteUrl = (path: string) =>
  new URL(path, typeof window === 'undefined' ? 'https://www.teajia.com' : window.location.origin).toString();

/** This page's own address, once there is a page. */
export const hereUrl = () => (typeof window === 'undefined' ? 'https://www.teajia.com/' : window.location.href);

const SharePanel = React.lazy(() =>
  import('../article/SharePanel').then(m => ({ default: m.SharePanel })),
);

const isPhone = () =>
  typeof navigator !== 'undefined' && typeof navigator.share === 'function' &&
  typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

const slugOf = (card: ShareCard) =>
  card.slug || card.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'teajia';

function asArticle(card: ShareCard): ShareArticle {
  const slug = slugOf(card);
  return { id: slug, slug, title: card.title, subtitle: card.subtitle, kicker: card.kicker, image: card.image, line: card.line, plate: card.plate };
}

const keyOf = ({ card, url }: ShareTarget) => `${url}|${card.title}|${card.subtitle ?? ''}|${card.image ?? ''}|${card.line?.text ?? ''}|${JSON.stringify(card.plate ?? '')}`;
const cards = new Map<string, Blob | null>();
const drawing = new Map<string, Promise<void>>();

/** Draws the card for a share ahead of the press. Safe to call often. */
export function prepareShareCard(target: ShareTarget) {
  const key = keyOf(target);
  if (cards.has(key) || drawing.has(key)) return drawing.get(key);
  const done = import('../article/SharePanel')
    .then(m => m.renderShareCard(asArticle(target.card)))
    .then(blob => { cards.set(key, blob); })
    .catch(() => { cards.set(key, null); })
    .finally(() => { drawing.delete(key); });
  drawing.set(key, done);
  return done;
}

// A card still being drawn gets this long before the menu opens without it.
const LATE_CARD_MS = 400;
// How long "Copied" stays on the button after the phone's menu closes.
const LINK_COPIED_MS = 6000;

/**
 * `ready` is the share this screen offers up front (a tea page's own tea): its
 * card is drawn a moment after the screen settles. A list of shares (a Share
 * beside each collection) passes none; each card is drawn as a finger lands
 * on its button (`prepare`).
 */
export function useCardShare(ready?: ShareTarget | null, { inSheet = false, piece = false }: {
  /** A piece of Read: its sheet offers "This page" and "The article". */
  piece?: boolean;
  /** Shared from inside a bottom sheet or a menu, which holds every tap or closes on one: off a phone the link is copied instead of opening a second sheet. */
  inSheet?: boolean;
} = {}) {
  const [open, setOpen] = useState<ShareTarget | null>(null);
  const [copied, setCopied] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const readyKey = ready ? keyOf(ready) : '';
  const readyRef = useRef(ready);
  readyRef.current = ready;

  useEffect(() => {
    if (!readyKey || !isPhone()) return;
    const t = window.setTimeout(() => { if (readyRef.current) void prepareShareCard(readyRef.current); }, 1200);
    return () => window.clearTimeout(t);
  }, [readyKey]);

  const copy = useCallback(async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* no clipboard */ }
  }, []);

  const share = useCallback(async (target: ShareTarget) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (isPhone()) {
      // Instagram, and WhatsApp on an iPhone, keep only the picture when a
      // picture and a link go together, so the link is copied first, inside
      // the tap, ready to paste under the picture (Adrian, 2026-12-23).
      const linkCopied = navigator.clipboard?.writeText(target.url).then(() => true, () => false) ?? Promise.resolve(false);
      void linkCopied.then(ok => { if (ok) setCopied(true); });
      const key = keyOf(target);
      if (!cards.has(key)) {
        const pending = prepareShareCard(target);
        if (pending) await Promise.race([pending, new Promise(r => window.setTimeout(r, LATE_CARD_MS))]);
      }
      // The link and the card, no words: words beside a link make a phone
      // send them as a text file and drop the link's own preview.
      const data: ShareData = { title: target.card.title, url: target.url };
      const blob = cards.get(key);
      if (blob) {
        const file = new File([blob], `teajia-${slugOf(target.card)}.png`, { type: 'image/png' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) data.files = [file];
      }
      try { await navigator.share(data); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
      finally { window.setTimeout(() => setCopied(false), LINK_COPIED_MS); }
      // The menu refused (an old phone, or the tap went stale): the sheet.
    }
    if (inSheet) { await copy(target.url); return; }
    setOpen(target);
  }, [copy, inSheet]);

  const prepare = useCallback((target: ShareTarget) => { if (isPhone()) void prepareShareCard(target); }, []);

  // Portalled to the body, so no page's own stacking puts the sheet under the bottom bar.
  const sheet = open && typeof document !== 'undefined' ? createPortal(
    <React.Suspense fallback={null}>
      <SharePanel page={null} article={asArticle(open.card)} url={open.url} notAPiece={!piece}
        onClose={() => setOpen(null)} returnFocusTo={returnFocus.current} />
    </React.Suspense>,
    document.body,
  ) : null;

  return { share, prepare, copy, copied, sheet };
}

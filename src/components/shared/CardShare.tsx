import React, { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ShareArticle } from '../article/SharePanel';

/**
 * The one way anything on the site is shared (Adrian, 2026-12-20: "The share
 * makes much more sense if you can actually see the tea with the share. This
 * should be throughout my whole site"). Every share carries a picture card,
 * drawn by the Read share's own poster (`renderShareCard`): the link's preview on a phone, the sheet's picture on a computer.
 *
 * On a phone, Share opens the phone's own share menu with the link alone;
 * the card shows as the link's preview. On a computer, or when the menu
 * refuses, the share sheet opens with the card, Copy link, Save image and the
 * rest.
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

export function useCardShare({ inSheet = false, piece = false }: {
  /** A piece of Read: its sheet offers "This page" and "The article". */
  piece?: boolean;
  /** Shared from inside a bottom sheet or a menu, which holds every tap or closes on one: off a phone the link is copied instead of opening a second sheet. */
  inSheet?: boolean;
} = {}) {
  const [open, setOpen] = useState<ShareTarget | null>(null);
  const [copied, setCopied] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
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
      // The link alone, no picture and no words (Adrian, 2026-12-23: "The most
      // important thing is that they click on it and it takes them there").
      // Instagram, and WhatsApp on an iPhone, keep only the picture when one
      // goes with the link, and words beside a link make a phone send a text
      // file. The card is the link's own preview instead: a tea's is drawn by
      // scripts/tea-share-cards.mjs and named by functions/teaShareCard.ts.
      try { await navigator.share({ title: target.card.title, url: target.url }); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
      // The menu refused (an old phone, or the tap went stale): the sheet.
    }
    if (inSheet) { await copy(target.url); return; }
    setOpen(target);
  }, [copy, inSheet]);

  // Portalled to the body, so no page's own stacking puts the sheet under the bottom bar.
  const sheet = open && typeof document !== 'undefined' ? createPortal(
    <React.Suspense fallback={null}>
      <SharePanel page={null} article={asArticle(open.card)} url={open.url} notAPiece={!piece}
        onClose={() => setOpen(null)} returnFocusTo={returnFocus.current} />
    </React.Suspense>,
    document.body,
  ) : null;

  return { share, copy, copied, sheet };
}

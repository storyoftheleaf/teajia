import { Check, Share2 } from 'lucide-react';
import { useCardShare, type ShareCard } from '../shared/CardShare';

/** A collection's public page, the link a person sends. */
export const collectionLink = (slug: string) => `${window.location.origin}/c/${slug}`;

/** The card a collection is shared with: its name, and a tea from it when one is to hand. */
export const collectionCard = (title: string, image?: string, subtitle?: string): ShareCard => ({ title, subtitle, kicker: 'Teajia · Collection', image });

/** The quiet Share beside a collection's name, wherever collections are listed. */
export function ShareCollectionButton({ slug, title, className = '' }: { slug: string; title: string; className?: string }) {
  // It sits in the picker and the Saved drawer, which close on a tap outside them.
  const { share, prepare, copied } = useCardShare(null, { inSheet: true });
  const target = () => ({ card: collectionCard(title), url: collectionLink(slug) });
  return (
    <button
      type="button"
      aria-label={`Share ${title}`}
      onPointerDown={() => prepare(target())}
      onClick={event => { event.stopPropagation(); void share(target()); }}
      className={`inline-flex min-h-tap min-w-tap shrink-0 items-center justify-center gap-1.5 px-2 text-ui-10 uppercase tracking-[0.15em] text-tea-text-sec transition-colors hover:text-tea-gold ${className}`}
    >
      {copied
        ? <><Check size={13} className="text-tea-gold" aria-hidden="true" /><span role="status">Link copied</span></>
        : <Share2 size={13} aria-hidden="true" />}
    </button>
  );
}

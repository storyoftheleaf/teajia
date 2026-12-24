import { Check, Share2 } from 'lucide-react';
import { ManualCopyLink } from '../shared/ManualCopyLink';
import { siteUrl, useCardShare, type ShareCard } from '../shared/CardShare';

/** A collection's public page, the link a person sends. */
export const collectionLink = (slug: string) => siteUrl(`/c/${slug}`);

/** The card a collection is shared with: its name, and a tea from it when one is to hand. */
export const collectionCard = (title: string, image?: string, subtitle?: string): ShareCard => ({ title, subtitle, kicker: 'Teajia · Collection', image });

// A long collection name can push the new field below the drawer's scroll area.
const revealLink = (node: HTMLDivElement | null) => node?.scrollIntoView({ block: 'nearest' });

/** The quiet Share beside a collection's name, wherever collections are listed. */
export function ShareCollectionButton({ slug, title, className = '' }: { slug: string; title: string; className?: string }) {
  // It sits in the picker and the Saved drawer, which close on a tap outside them.
  const { share, copiedUrl, manualUrl } = useCardShare({ inSheet: true });
  const url = collectionLink(slug);
  return (
    <>
      <button
        type="button"
        aria-label={`Share ${title}`}
        onClick={event => { event.stopPropagation(); void share({ card: collectionCard(title), url }); }}
        className={`inline-flex min-h-tap min-w-tap shrink-0 items-center justify-center gap-1.5 px-2 text-ui-10 uppercase tracking-[0.15em] text-tea-text-sec transition-colors hover:text-tea-gold ${className}`}
      >
        {copiedUrl === url
          ? <><Check size={13} className="text-tea-gold" aria-hidden="true" /><span role="status">Link copied</span></>
          : <Share2 size={13} aria-hidden="true" />}
      </button>
      {manualUrl === url && (
        <div ref={revealLink} className="col-span-full mb-2 w-full min-w-0 scroll-mb-1">
          <ManualCopyLink url={url} />
        </div>
      )}
    </>
  );
}

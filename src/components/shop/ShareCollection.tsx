import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';

/** A collection's public page, the link a person sends. */
export const collectionLink = (slug: string) => `${window.location.origin}/c/${slug}`;

/**
 * Sending a link: the phone's own share sheet where there is one, otherwise
 * the link is copied and `copied` is true for two seconds.
 */
export function useShareLink() {
  const [copied, setCopied] = useState(false);
  const copy = async (url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* no clipboard */ }
  };
  const share = async (title: string, url: string) => {
    if (navigator.share) {
      try { await navigator.share({ title, url }); } catch { /* closed the sheet */ }
      return;
    }
    await copy(url);
  };
  return { copied, copy, share };
}

/** The quiet Share beside a collection's name, wherever collections are listed. */
export function ShareCollectionButton({ slug, title, className = '' }: { slug: string; title: string; className?: string }) {
  const { copied, share } = useShareLink();
  return (
    <button
      type="button"
      aria-label={`Share ${title}`}
      onClick={event => { event.stopPropagation(); void share(title, collectionLink(slug)); }}
      className={`inline-flex min-h-tap min-w-tap shrink-0 items-center justify-center gap-1.5 px-2 text-ui-10 uppercase tracking-[0.15em] text-tea-text-sec transition-colors hover:text-tea-gold ${className}`}
    >
      {copied
        ? <><Check size={13} className="text-tea-gold" aria-hidden="true" /><span role="status">Link copied</span></>
        : <Share2 size={13} aria-hidden="true" />}
    </button>
  );
}

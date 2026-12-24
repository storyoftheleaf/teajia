import React from 'react';
import { useLinkCopy } from '../../hooks/useLinkCopy';
import { ManualCopyLink } from './ManualCopyLink';
import { Check, Copy } from 'lucide-react';
import { buildWhatsAppUrl } from '../../lib/whatsapp';

/**
 * A link a person passes on themselves: "Send on WhatsApp" opens WhatsApp with
 * the link written in, ready to pick who gets it; "Copy link" puts it on the
 * clipboard to paste anywhere. Nothing is sent by the site.
 */
export function ShareLinkRow({ url, message, label, linkShown = false, className = '' }: {
  /** The full address, with its origin. */
  url: string;
  /** The words before the link in the WhatsApp message. */
  message: string;
  /** One plain line above the two words, when the place needs one. */
  label?: string;
  /** The host's confirmation already displays a selectable copy of this exact link. */
  linkShown?: boolean;
  className?: string;
}) {
  const { copy, copiedUrl, manualUrl } = useLinkCopy();
  return (
    <div className={className} data-testid="share-link-row">
      {label && <p className="text-ui-12 text-tea-text-sec mb-1">{label}</p>}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
        <a
          href={buildWhatsAppUrl('', `${message} ${url}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="tap-target inline-flex items-center text-ui-13 font-semibold text-tea-readgold hover:text-tea-text transition-colors"
        >
          Send on WhatsApp
        </a>
        <button
          type="button"
          onClick={() => void copy(url)}
          className="tap-target inline-flex items-center gap-1.5 text-ui-13 font-semibold text-tea-text-sec hover:text-tea-text transition-colors"
        >
          {copiedUrl === url ? <><Check className="w-3.5 h-3.5" />Copied</> : <><Copy className="w-3.5 h-3.5" />Copy link</>}
        </button>
      </div>
      {manualUrl === url && (linkShown
        ? <p role="status" className="text-ui-13 text-tea-text-sec text-center">Select the link above and copy it manually.</p>
        : <ManualCopyLink url={url} className="mt-2" />)}
    </div>
  );
}

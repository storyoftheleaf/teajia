import { Check, Copy } from 'lucide-react';
import { ManualCopyLink } from '../../../components/shared/ManualCopyLink';
import { useLinkCopy } from '../../../hooks/useLinkCopy';

/** Stock and the collection editor both offer the link already issued by Publish. */
export function PublicationLink({ url }: { url: string }) {
  const { copy, copiedUrl, manualUrl } = useLinkCopy();
  const manual = manualUrl === url;
  return (
    <div>
      {!manual && <p className="text-ui-10 uppercase tracking-caps text-tea-text-dim mb-1.5">Shareable link</p>}
      <div className={manual ? 'flex flex-wrap items-center gap-x-2' : 'flex items-stretch gap-2'}>
        {manual ? (
          <ManualCopyLink url={url} className="contents selection:text-tea-text [&>p]:flex-1 [&>input]:order-last" />
        ) : (
          <div className="flex-1 min-w-0 px-3 py-2 bg-tea-bg border border-tea-border rounded-xl overflow-hidden">
            <p className="text-ui-12 text-tea-text font-mono truncate">{url}</p>
          </div>
        )}
        <button type="button" onClick={() => void copy(url)} className="btn-secondary tap-target shrink-0">
          {copiedUrl === url ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
        </button>
      </div>
    </div>
  );
}

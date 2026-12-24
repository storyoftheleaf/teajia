import React from 'react';
import { useLinkCopy } from '../../hooks/useLinkCopy';
import { Button } from '../shared/Button';
import { ManualCopyLink } from '../shared/ManualCopyLink';

/** Only the guest's own pass goes here. Sharing an invitation is a separate action. */
export function GuestPassLink({ url }: { url: string }) {
  const { copy, copiedUrl, manualUrl } = useLinkCopy();
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <p className="text-ui-14 text-tea-text-sec">Keep this link. It is your own page for this table, and the way back to your seat.</p>
      {manualUrl === url
        ? <ManualCopyLink url={url} privateLink />
        : <p className="select-all break-all rounded-md border border-tea-border bg-tea-bg px-3 py-2.5 text-ui-13 text-tea-text">{url}</p>}
      <Button type="button" variant="primary" fullWidth onClick={() => void copy(url)}>
        {copiedUrl === url ? 'Copied' : 'Copy my link'}
      </Button>
    </div>
  );
}

import React from 'react';

/** When the browser refuses a copy, keep the exact address available by hand. */
export function ManualCopyLink({ url, className = '', privateLink = false }: { url: string; className?: string; privateLink?: boolean }) {
  const select = (event: React.SyntheticEvent<HTMLInputElement>) => event.currentTarget.select();
  return (
    <div className={`w-full min-w-0 space-y-1 ${className}`}>
      <p role="status" className="text-ui-13 text-tea-text-sec">{privateLink ? 'Select your private link below and copy it manually.' : 'Select the link below and copy it manually.'}</p>
      <input
        type="text" readOnly aria-label={privateLink ? 'Private link to copy' : 'Link to copy'} value={url}
        className="input-field min-h-tap px-3 py-2 text-ui-16"
        onFocus={select} onClick={select}
      />
    </div>
  );
}

import { useMutation } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api, currentSignInToken } from '../../lib/api';

/**
 * One JSON file of the signed-in host's own record. `door`: a quiet line among
 * the doors under the table card (Adrian, 2026-12-15), instead of a button.
 */
export function HostRecordDownload({ door = false }: { door?: boolean } = {}) {
  const download = useMutation({
    mutationFn: async () => {
      const token = currentSignInToken();
      const record = await api.hosting.record();
      return token === currentSignInToken() ? record : undefined;
    },
    retry: false,
    onSuccess: record => {
      if (!record) return;
      const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = `teajia-record-${record.made_at.slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    },
  });
  const words = download.isPending ? 'Preparing your record…' : door ? 'Keep a copy of your record' : 'Download my record';
  if (door) {
    return (
      <>
        <button type="button" className="htc-foot-door" disabled={download.isPending} onClick={() => download.mutate()}>{words}</button>
        {download.isError && <p className={`${TYPOGRAPHY_CLASSES.body} w-full text-tea-text-sec`} role="alert">Could not prepare your record. Try again in a moment.</p>}
      </>
    );
  }
  return (
    <div className="space-y-2">
      <Button type="button" variant="secondary" className="btn-words tap-target" disabled={download.isPending}
        onClick={() => download.mutate()}>
        {words}
      </Button>
      {download.isError && <p className={`${TYPOGRAPHY_CLASSES.body} text-tea-text-sec`} role="alert">Could not prepare your record. Try again in a moment.</p>}
    </div>
  );
}

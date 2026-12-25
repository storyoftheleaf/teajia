import { Button } from './Button';

/**
 * A read that failed (a 5xx, a timeout): one plain sentence and a Try again
 * button, the pattern the Tea Table, Favourites and After the sit set (W5).
 * Never the server's words; the failure itself already went to the incident
 * ledger (src/lib/closedPart.ts). `centred` is for a page that holds nothing else.
 */
export function LoadFailed({ sentence, onRetry, className = '', centred = false }: { sentence: string; onRetry: () => void; className?: string; centred?: boolean }) {
  return (
    <div role="alert" className={`flex items-center ${centred ? 'flex-col gap-4 text-center' : 'flex-wrap gap-2'} ${className}`} data-testid="load-failed">
      <p className="text-ui-14 text-tea-text-sec">{sentence}</p>
      <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={onRetry}>Try again</Button>
    </div>
  );
}

// UX preview of the invoice grid: /preview/invoice-grid?v=1|2|3. Three ways
// to build an invoice on a phone from a grid of types or sellers (Adrian,
// 2026-12-06), on made-up teas. Nothing is saved or sent: every API call is
// answered or refused in the page (uxCurateStock/installStub.ts). Reachable
// while developing only (App.tsx). Do not merge.
import { installPreviewStub } from '../uxCurateStock/installStub';
import { Button } from '../../../components/shared/Button';
import { useStepParam } from '../../../hooks/useStepParam';
import { DraftProvider } from './draft';
import { OptionOne } from './OptionOne';
import { OptionTwo } from './OptionTwo';
import { OptionThree } from './OptionThree';

installPreviewStub();

// The names are placeholders, Adrian's to choose after the pick.
const VERSIONS = [
  { id: '1', line: 'Shelves: the shop’s rows' },
  { id: '2', line: 'Counter: tiles and one pad' },
  { id: '3', line: 'One page: tap an amount' },
] as const;

export default function InvoiceGridPreview() {
  const [v, setV] = useStepParam('v', '1');
  const current = VERSIONS.find(x => x.id === v) ?? VERSIONS[0];
  return (
    <div className="fixed inset-0 z-modal flex flex-col bg-tea-bg text-tea-text" data-testid="invoice-grid-preview" data-version={current.id}>
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-1 border-b border-tea-border px-3">
          <div role="group" aria-label="Version" className="flex items-center">
            {VERSIONS.map(x => (
              <Button key={x.id} variant="plain" type="button" aria-pressed={x.id === current.id}
                // Each version is a step: Back moves between them. Other keys belong to the version left.
                onClick={() => setV(x.id, { only: true })}
                className={`h-8 w-9 text-ui-14 ${x.id === current.id ? 'font-semibold text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}>{x.id}</Button>
            ))}
          </div>
          <p className="m-0 min-w-0 flex-1 truncate text-right text-ui-12 text-tea-text-sec" data-testid="version-line">{current.line}</p>
        </div>
        <DraftProvider key={current.id}>
          {current.id === '1' && <OptionOne />}
          {current.id === '2' && <OptionTwo />}
          {current.id === '3' && <OptionThree />}
        </DraftProvider>
      </div>
    </div>
  );
}

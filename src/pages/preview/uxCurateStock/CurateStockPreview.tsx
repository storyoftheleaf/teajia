// UX preview of Curate and Stock: /ux-preview/curate-stock?v=now|1|2|3.
// Made-up shop, every API call answered in the page (installStub.ts), nothing
// sent. Lives on the preview branch only; todo/ux-upgrade/curate-and-stock.md.
import { installPreviewStub } from './installStub';
import { Button } from '../../../components/shared/Button';
import { useStepParam } from '../../../hooks/useStepParam';
import { NowVersion } from './NowVersion';
import { CountFromRow } from './CountFromRow';
import { OneLinePerTea } from './OneLinePerTea';
import { SupplierMorning } from './SupplierMorning';

installPreviewStub();

// The names of 1, 2 and 3 are placeholders, Adrian's to choose after the pick.
const VERSIONS = [
  { id: 'now', label: 'Now', line: 'Stock as it is today' },
  { id: '1', label: '1', line: 'Count from the row' },
  { id: '2', label: '2', line: 'One line per tea' },
  { id: '3', label: '3', line: 'Supplier morning' },
] as const;

export default function CurateStockPreview() {
  const [v, setV] = useStepParam('v', 'now');
  const current = VERSIONS.find(x => x.id === v) ?? VERSIONS[0];
  return (
    <div className="mx-auto flex h-dvh w-full min-w-0 max-w-xl flex-col overflow-hidden bg-tea-bg text-tea-text" data-testid="ux-preview" data-version={current.id}>
      <div className="sticky top-0 z-sticky shrink-0 border-b border-tea-border bg-tea-bg px-3">
        <div role="group" aria-label="Version" className="flex items-center justify-center gap-1">
          {VERSIONS.map(x => (
            <Button
              key={x.id}
              variant="plain"
              type="button"
              aria-pressed={x.id === current.id}
              // Each version is a step: Back moves between them. Other keys belong to the version left.
              onClick={() => setV(x.id === 'now' ? null : x.id, { only: true })}
              className={`tap-target min-w-[3rem] px-3 text-ui-14 ${x.id === current.id ? 'text-tea-gold font-semibold' : 'text-tea-text-sec hover:text-tea-text'}`}
            >{x.label}</Button>
          ))}
        </div>
        <p className="m-0 pb-1.5 text-center text-ui-12 text-tea-text-sec" data-testid="version-line">{current.line}</p>
      </div>
      {current.id === 'now' && <NowVersion />}
      {current.id === '1' && <CountFromRow />}
      {current.id === '2' && <OneLinePerTea />}
      {current.id === '3' && <SupplierMorning />}
    </div>
  );
}

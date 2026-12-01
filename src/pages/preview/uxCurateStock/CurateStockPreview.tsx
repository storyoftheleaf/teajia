// UX preview of Curate and Stock: /ux-preview/curate-stock?v=now|1|2|3|today|new.
// "Today" and "New" are Curate with all three rooms (CurateRooms.tsx): today's
// screen, and the same screen with the redesign's answers on
// (todo/ux-upgrade/curate-redesign.md).
// Each version is the shop's own screen on made-up data, with only Fable's
// addition on top (todo/ux-upgrade/curate-and-stock-fable.md). Every API call
// is answered in the page (installStub.ts) and nothing is sent. Lives on the
// preview branch only.
import { installPreviewStub, previewKeepsStorage } from './installStub';
import './previewAnswers';
import { Button } from '../../../components/shared/Button';
import { useStepParam } from '../../../hooks/useStepParam';
import { CurateScreen } from './CurateScreen';
import { StockScreen } from './StockScreen';
import { CurateRooms } from './CurateRooms';

installPreviewStub();

// The names of 1, 2 and 3 are placeholders, Adrian's to choose after the pick.
const VERSIONS = [
  { id: 'now', label: 'Now', line: 'Curate and Stock as they are today' },
  { id: '1', label: '1', line: 'Count with a sum or a place' },
  { id: '2', label: '2', line: 'Count mode on the phone' },
  { id: '3', label: '3', line: 'Stay with one supplier' },
  { id: 'today', label: 'Today', line: 'Curate today: Source, Library, Orders' },
  { id: 'new', label: 'New', line: 'New Curate: one panel, Reject and Want on every tea' },
] as const;

// Three looks for New, on the same structure (todo/ux-upgrade/curate-redesign.md, Three looks).
const DIRECTIONS = [
  { id: 'A', label: 'A', line: 'A. Today, polished' },
  { id: 'B', label: 'B', line: 'B. Flat rows, like the shop' },
  { id: 'C', label: 'C', line: 'C. Every answer under the thumb' },
] as const;

// Drafts of look B's tea card (Library, Waiting, Source). 4 is what B shows.
const CARDS = [
  { id: '1', label: '1', line: 'B, card 1. Today\'s tinted card, sleeker' },
  { id: '2', label: '2', line: 'B, card 2. A ledger, the type as a stripe' },
  { id: '3', label: '3', line: 'B, card 3. Two columns, figures at the right' },
  { id: '4', label: '4', line: 'B, card 4. One and two together' },
] as const;

const SCREENS = [{ id: 'curate', label: 'Curate' }, { id: 'stock', label: 'Stock' }] as const;

const switchClass = (on: boolean) => `tap-target min-w-[2.75rem] px-2 text-ui-14 ${on ? 'text-tea-gold font-semibold' : 'text-tea-text-sec hover:text-tea-text'}`;

export default function CurateStockPreview() {
  // Reached from another page of the site: start the page again so the
  // preview's own storage is in place before the shop's stores are made.
  if (!previewKeepsStorage()) {
    if (typeof window !== 'undefined') window.location.reload();
    return null;
  }
  return <Preview />;
}

function Preview() {
  const [v, setV] = useStepParam('v', 'now');
  const [screen, setScreen] = useStepParam('screen', 'curate');
  const current = VERSIONS.find(x => x.id === v) ?? VERSIONS[0];
  const rooms = current.id === 'today' || current.id === 'new';
  const [dir, setDir] = useStepParam('dir');
  const direction = current.id === 'new' ? DIRECTIONS.find(x => x.id === dir.toUpperCase()) : undefined;
  const [cardParam, setCard] = useStepParam('card');
  const card = direction?.id === 'B' ? CARDS.find(x => x.id === (cardParam || '4')) : undefined;
  return (
    // Today and New are the whole of Curate, so on a wide screen they get Curate's own width.
    <div className={`mx-auto flex h-dvh w-full min-w-0 flex-col overflow-hidden bg-tea-bg text-tea-text ${rooms ? 'max-w-xl lg:max-w-6xl' : 'max-w-xl'}`} data-testid="ux-preview" data-version={current.id}>
      <div className="sticky top-0 z-sticky shrink-0 border-b border-tea-border bg-tea-bg px-3">
        <div role="group" aria-label="Version" className="flex flex-wrap items-center justify-center gap-1">
          {VERSIONS.map(x => (
            <Button
              key={x.id}
              variant="plain"
              type="button"
              aria-pressed={x.id === current.id}
              // Each version is a step: Back moves between them. Other keys belong to the version left.
              onClick={() => setV(x.id === 'now' ? null : x.id, { only: true })}
              className={switchClass(x.id === current.id)}
            >{x.label}</Button>
          ))}
        </div>
        <p className="m-0 pb-1 text-center text-ui-12 text-tea-text-sec" data-testid="version-line">{card?.line ?? direction?.line ?? current.line}</p>
        {current.id === 'new' && (
          <div role="group" aria-label="Look" className="flex items-center justify-center gap-1 pb-1">
            {DIRECTIONS.map(x => (
              <Button key={x.id} variant="plain" type="button" aria-pressed={x.id === direction?.id}
                // history: refine (the look of the same screen; tapping the lit one goes back to New as first built)
                onClick={() => setDir(x.id === direction?.id ? null : x.id, { refine: true })}
                className={switchClass(x.id === direction?.id)}>{x.label}</Button>
            ))}
            {direction?.id === 'B' && (
              <span role="group" aria-label="Card" className="flex items-center gap-1 border-l border-tea-border pl-1">
                {CARDS.map(x => (
                  <Button key={x.id} variant="plain" type="button" aria-pressed={x.id === card?.id}
                    // history: refine (a draft of the same card; 4 is what B shows, so it leaves the address)
                    onClick={() => setCard(x.id === '4' ? null : x.id, { refine: true })}
                    className={switchClass(x.id === card?.id)}>{x.label}</Button>
                ))}
              </span>
            )}
          </div>
        )}
        {current.id === 'now' && (
          <div role="group" aria-label="Screen" className="flex items-center justify-center gap-1 pb-1">
            {SCREENS.map(x => (
              <Button key={x.id} variant="plain" type="button" aria-pressed={x.id === screen}
                // A step too; the screen left keeps nothing in the address.
                onClick={() => { if (x.id !== screen) setScreenOnly(x.id); }}
                className={switchClass(x.id === screen)}>{x.label}</Button>
            ))}
          </div>
        )}
      </div>
      {current.id === 'now' && (screen === 'stock' ? <StockScreen version="now" /> : <CurateScreen version="now" />)}
      {current.id === '1' && <StockScreen version="1" />}
      {current.id === '2' && <StockScreen version="2" />}
      {current.id === '3' && <CurateScreen version="3" />}
      {(current.id === 'today' || current.id === 'new') && <CurateRooms key={current.id} version={current.id} direction={direction?.id} />}
    </div>
  );

  function setScreenOnly(id: string) {
    setScreen(id === 'curate' ? null : id, { only: true });
  }
}

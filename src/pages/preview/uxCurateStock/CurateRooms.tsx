// Curate with all three rooms, Source / Library / Orders: the shop's own
// TeaCompass, the very screen /admin/compass draws, on the preview's made-up
// shop. "Today" is it as it is. "New" is the same screen with the redesign's
// answers switched on (src/components/curate/curateRedesign.tsx); every change
// sits in the real parts behind that switch, so nothing here is a copy.
import { TeaCompass, type CompassMode } from '../../../components/TeaCompass';
import { CurateRedesignProvider, NEW_CURATE, type CurateDirection } from '../../../components/curate/curateRedesign';
import '../../../styles/curate-directions.css';
import { useStepParam } from '../../../hooks/useStepParam';
import { useAdminBack } from '../../../admin/hooks/useAdminBack';
import { startPreviewSession } from './previewSession';

startPreviewSession();

const modeFrom = (tab: string): CompassMode => tab === 'library' ? 'library' : tab === 'buying' || tab === 'orders' ? 'buying' : 'sourcing';

export function CurateRooms({ version, direction }: { version: 'today' | 'new'; direction?: CurateDirection }) {
  const [tab, setTab] = useStepParam('tab', 'sourcing');
  const back = useAdminBack('/ux-preview/curate-stock');
  // The three looks for the pair (pair-look-1/2/3): ?look=2 draws New with the second.
  const [look] = useStepParam('look', '1');
  const pairLook = (look === '2' ? 2 : look === '3' ? 3 : 1) as 1 | 2 | 3;
  // Waiting in look B is the Library guided; ?wait=1, 2 or 3 are the word-only drafts and ?wait=0 the first board.
  const [wait] = useStepParam('wait');
  const waiting = wait === '0' ? 0 : wait === '1' ? 1 : wait === '2' ? 2 : wait === '3' ? 3 : wait === '4' ? 4 : undefined;
  // Look B's tea card: 4 unless ?card=1, 2 or 3 asks for another draft; ?card=0 is B as it was.
  const [cardParam] = useStepParam('card');
  const card = cardParam === '1' ? 1 : cardParam === '2' ? 2 : cardParam === '3' ? 3 : cardParam === '4' ? 4 : cardParam === '0' ? 0 : undefined;
  const curate = (
    <div className="flex min-h-0 flex-1 flex-col font-sans" data-testid="curate-rooms" data-curate-version={version}>
      <TeaCompass
        initialMode={modeFrom(tab)}
        // Each room is a step: Back moves between them, as /admin/compass does.
        onModeChange={mode => setTab(mode === 'sourcing' ? null : mode)}
        onBack={back}
      />
    </div>
  );
  return version === 'new' ? <CurateRedesignProvider value={{ ...NEW_CURATE, pairLook, direction, waiting, card }}>{curate}</CurateRedesignProvider> : curate;
}

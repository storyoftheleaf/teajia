import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { TeaCompass, type CompassMode } from '../../components/TeaCompass';
import { CurateRedesignProvider, NEW_CURATE } from '../../components/curate/curateRedesign';
import { useAdminBack } from '../hooks/useAdminBack';

const MODES: Record<string, CompassMode> = {
  buying: 'buying', ledger: 'buying', orders: 'buying',
  library: 'library', browse: 'library', tasting: 'library',
};

/** Curate's parts on one page, for the browser suite. Adrian closed the Curate page
 *  on 2026-12-27; Stock uses these same parts (the form, the record, imports, tasting),
 *  and their tests open them here until each moves to Stock. Development only: the live
 *  site has no such page, and `/admin/compass` opens Stock (`stockPathFromCurate`). */
export default function CurateParts() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const back = useAdminBack('/');
  const capture = params.get('capture');
  return <CurateRedesignProvider value={NEW_CURATE}>
    <TeaCompass
      onBack={back}
      initialMode={params.has('tab') ? MODES[params.get('tab')!] ?? 'sourcing' : undefined}
      initialEntryId={params.get('entry') || undefined}
      initialCaptureOption={capture === 'teaware' || capture === 'tea' ? capture : undefined}
      initialBringIn={params.get('bring') === '1'}
      onModeChange={mode => navigate({ pathname, search: `?tab=${mode}` })}
    />
  </CurateRedesignProvider>;
}

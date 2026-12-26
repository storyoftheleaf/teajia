import { Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import { lazyWithRetry } from '../../lib/lazyWithRetry';

const Samples = lazyWithRetry(async () => {
  const [{ SampleOrderAction }, { CurateRedesignProvider, NEW_CURATE }] = await Promise.all([
    import('../TeaCompass/SampleOrderAction'),
    import('./curateRedesign'),
  ]);
  type Props = { onCaptureTea: () => void; onBrowseLibrary: () => void };
  const stay = () => {};
  return { default: (props: Props) => <CurateRedesignProvider value={NEW_CURATE}>
    <SampleOrderAction open={false} managing={false} onOpenChange={stay} onManagingChange={stay} withoutPill {...props} />
  </CurateRedesignProvider> };
});

/** The sample list and its batches, over Stock (`sampleBatchesHref`: `?samples=1`, a step,
 *  and `&sampleBatch=` for one batch). Loaded only when asked for. */
export function SampleBatchesDoor() {
  const [open] = useStepParam('samples');
  const navigate = useNavigate();
  return open === '1' ? <Suspense fallback={null}>
    <Samples onCaptureTea={() => navigate('/admin/stock?view=samples&bring=1')} onBrowseLibrary={() => navigate('/admin/stock?view=samples')} />
  </Suspense> : null;
}

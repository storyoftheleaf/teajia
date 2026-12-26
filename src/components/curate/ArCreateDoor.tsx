import { Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { lazyWithRetry } from '../../lib/lazyWithRetry';

const ArTranscriptHandoff = lazyWithRetry(() => import('../TeaCompass/ArTranscriptHandoff').then(m => ({ default: m.ArTranscriptHandoff })));
const ArCreatePairing = lazyWithRetry(() => import('../TeaCompass/ArTeaSources').then(m => ({ default: m.ArCreatePairing })));

/** What a link from AR Create asks for, over Stock: link a transcript to teas
 *  (`?arSource=`), or connect a computer to this shop (`?arPair=`). Loaded only then. */
export function ArCreateDoor() {
  const [params] = useSearchParams();
  return <Suspense fallback={null}>
    {params.has('arSource') && <ArTranscriptHandoff />}
    {params.has('arPair') && <ArCreatePairing />}
  </Suspense>;
}

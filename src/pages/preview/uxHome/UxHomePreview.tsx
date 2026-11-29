// The home page UX preview: the real home page on a fake shop, with a
// Now | 1 | 2 | 3 switch kept in the address (?v=), so back and forward move
// between versions. Lives on the preview branch only and is never merged.
import React from 'react';
import { Helmet } from 'react-helmet-async';
import HomeV2Page from '../../HomeV2Page';
import { useStepParam } from '../../../hooks/useStepParam';
import { HomeVersionProvider, type HomeVersion } from './variant';
import { installHomePreviewStub } from './stubApi';

installHomePreviewStub();

const VERSIONS: { id: HomeVersion; label: string; says: string }[] = [
  { id: 'now', label: 'Now', says: 'The home page as it is live today.' },
  { id: '1', label: '1', says: 'Every door opens onto something real. Deepen opens Lessons and Create opens the design page while the tables and houses are empty. Tap them.' },
  { id: '2', label: '2', says: 'Find any tea, story or place by typing, right under the doors.' },
  { id: '3', label: '3', says: 'Coming back as Lina, who paid an invoice in November: her teas and her seat at the top, and Same again.' },
];

const UxHomePreview: React.FC = () => {
  const [v, setV] = useStepParam('v', 'now');
  const version = (VERSIONS.find(x => x.id === v) ?? VERSIONS[0]);
  return (
    <HomeVersionProvider version={version.id}>
      <Helmet><meta name="robots" content="noindex" /></Helmet>
      <div className="sticky top-0 z-modal -mx-4 md:-mx-6 border-b border-tea-border bg-tea-elevated px-4 py-2 lg:ml-0" data-testid="ux-switch">
        <div role="tablist" aria-label="Versions" className="flex flex-wrap items-center gap-2">
          {VERSIONS.map(x => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === version.id}
              onClick={() => setV(x.id === 'now' ? null : x.id)}
              className={`btn-chip tap-target ${x.id === version.id ? 'border-tea-gold text-tea-text' : ''}`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <p className="mt-1 font-sans text-ui-12 leading-[1.5] text-tea-text-sec">{version.says}</p>
      </div>
      <HomeV2Page />
    </HomeVersionProvider>
  );
};

export default UxHomePreview;

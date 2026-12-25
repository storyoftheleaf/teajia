import React from 'react';
import { useHeldTitle } from '../hooks/useHeldTitle';
import { Link, useNavigate } from 'react-router-dom';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { barSections } from './navSections';

// The site's one "page not found" view. The catch-all route renders it, and so
// does the Tea Atlas for anyone without access (docs/TEA_ATLAS.md): the two
// must be identical, or the difference would say the library is there.
// `onReturnHome` lets App reset its own section state on the way out; without
// it the button simply goes home.
const NOT_FOUND_TITLE = 'Page not found · Teajia';

export const SiteNotFound: React.FC<{ onReturnHome?: () => void }> = ({ onReturnHome }) => {
  const navigate = useNavigate();
  // The tab says "Page not found", never the section's name (a closed door
  // titled "Your Table" said what was behind it).
  useHeldTitle(NOT_FOUND_TITLE);
  // Every section the bar carries, so a wrong address still leads somewhere
  // near what the visitor was after, not only back to the start.
  const sections = barSections().map(section => ({ ...section, to: section.path ?? (section.id === 'shop' ? '/shop' : null) })).filter(section => section.to);
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6 py-12 animate-[fadeIn_0.5s_ease-out]">
      <p aria-hidden="true" className="font-display text-ui-48 leading-none text-tea-text-dim mb-4 num">404</p>
      <h1 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text mb-2`}>Page not found</h1>
      <p className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec mb-8 max-w-md`}>The page you're looking for doesn't exist or may have been moved.</p>
      <button onClick={() => (onReturnHome ? onReturnHome() : navigate('/'))} className="btn-primary">Return home</button>
      {sections.length > 0 && (
        <nav aria-label="Sections" className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2">
          {sections.map(section => (
            <Link key={section.id} to={section.to!} className="tap-target inline-flex items-center font-display text-ui-20 text-tea-text-sec hover:text-tea-text">
              {section.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
};

export default SiteNotFound;

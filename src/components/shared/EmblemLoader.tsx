import React, { useState } from 'react';
import { LogoEmblem } from '../Logos/LogoEmblem';

/** One breath, in milliseconds. PullToRefreshIndicator breathes at the same pace. */
export const EMBLEM_BREATH_MS = 1900;

/**
 * EmblemLoader: the brand emblem, slowly breathing (fading + gently scaling)
 * in and out. Pages no longer wait behind it: a page change shows the
 * outline of what is coming instead (PageOutline in SectionSkeleton; Adrian,
 * 2026-12-15, "watching the logo spin makes the site feel slow"). It is kept
 * for the few waits that are not a page, such as the cart and the photo editor.
 *
 * Opening a section often passes through more than one wait in a row: the
 * app shell's code, then the section's code, then the section's own data.
 * Each wait mounts its own loader, and each used to sit in its own box and
 * start its breath from the dim end. On a phone that read as the page
 * starting to load, blinking, and loading again (Adrian, 2026-11-29). So
 * every EmblemLoader is the same one:
 *
 * - it sits at the centre of the screen (beside the desktop rail, which sets
 *   --teajia-sidebar-w), whatever box it was mounted in, so the next wait's
 *   loader appears exactly where the last one was;
 * - its breath follows one clock for the whole page, so a loader that takes
 *   over from another carries on mid-breath instead of starting again.
 *
 * The outer box still takes room in the page, so a page that is waiting
 * keeps its height. It is purely presentational and has no timers or state
 * of its own beyond reading the clock once, so it can never "get stuck"
 * itself; whatever mounts it decides when it unmounts.
 */
export const EmblemLoader: React.FC<{ size?: number; className?: string }> = ({
  size = 92,
  className = '',
}) => {
  // Where in the shared breath this loader joins, read once when it mounts.
  const [delay] = useState(() => `-${Math.round(performance.now() % EMBLEM_BREATH_MS)}ms`);
  return (
    <div
      className={`flex items-center justify-center w-full h-full min-h-[45vh] ${className}`}
      role="status"
      aria-label="Loading"
    >
      <div className="emblem-loader-anchor">
        <div className="emblem-breathe" style={{ animationDelay: delay }}>
          <LogoEmblem size={size} className="text-tea-gold" />
        </div>
      </div>
    </div>
  );
};

export default EmblemLoader;

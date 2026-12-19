import React from 'react';

/** Whether the screen is desk-wide (1024px and up, or `minPx`). A part that must exist once is placed by this, not by hiding a copy. */
export function useIsWide(minPx = 1024): boolean {
  const query = `(min-width: ${minPx}px)`;
  const [wide, setWide] = React.useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  React.useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return wide;
}

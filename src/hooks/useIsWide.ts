import React from 'react';

/** Whether the screen is desk-wide (1024px and up). A part that must exist once is placed by this, not by hiding a copy. */
export function useIsWide(): boolean {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = React.useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  React.useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

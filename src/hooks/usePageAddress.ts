import { useEffect } from 'react';
import { pageAddress } from '../../shared/shopTagPath';

/**
 * Keeps the page's canonical link on the page being read. A phone's own Share
 * sends that link, not the address bar, and the site's first page used to keep
 * it for the whole visit: a shelf of Liu Bao was shared as the whole shop, and a
 * page opened from Home as Home (Adrian, 2027-01-02).
 */
export function usePageAddress({ pathname, search }: { pathname: string; search: string }, store: string | null): void {
  const address = pageAddress(pathname, search, store);
  useEffect(() => {
    // teajia.com and www are one site, and links carry www.
    const origin = window.location.hostname === 'teajia.com' ? 'https://www.teajia.com' : window.location.origin;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${origin}${address === '/' ? '' : address}`);
  }, [address]);
}

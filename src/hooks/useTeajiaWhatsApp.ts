import { useQuery } from '@tanstack/react-query';
import { DEFAULT_STORE_SLUG } from '../lib/publicCartDomain';
import { fetchStore } from '../lib/storefrontApi';

/**
 * Teajia's own WhatsApp number, from the house shop's settings, so it changes
 * in one place. Empty until it is read, or when the shop has none: say another
 * way to write then (`resolveContactChannels`, `contactPath`), because a
 * WhatsApp link with no number opens a message addressed to nobody.
 */
export function useTeajiaWhatsApp(): string {
  const store = useQuery({
    queryKey: ['storefront', 'store', DEFAULT_STORE_SLUG],
    queryFn: () => fetchStore(DEFAULT_STORE_SLUG),
    retry: false,
  });
  return store.data?.whatsapp_number ?? '';
}

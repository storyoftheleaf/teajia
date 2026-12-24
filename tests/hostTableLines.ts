import type { Page } from '@playwright/test';

/** Opens one of the lines under the card on a host's table (src/components/host/tableMoments.tsx), if it is not open. */
export async function openLine(page: Page, key: 'asked' | 'coming' | 'teas' | 'way' | 'pour' | 'came' | 'words' | 'photos' | 'thanks') {
  const line = page.locator(`[data-host-moment="${key}"]`);
  if (await line.getAttribute('aria-expanded') !== 'true') await line.click();
}

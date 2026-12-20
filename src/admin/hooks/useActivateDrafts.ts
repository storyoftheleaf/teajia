import { useState } from 'react';
import { api } from '../../lib/api';
import type { Product } from '../types';

/** Makes the ready drafts Active, one request each, and reloads the list after.
 *  Drafts page and Stock's Drafts view both use it. */
export function useActivateDrafts(ready: readonly Product[], onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const activate = async () => {
    if (busy || ready.length === 0) return;
    setBusy(true);
    setProblem(null);
    // allSettled, not all: one failed request must not hide the ones that went through.
    const results = await Promise.allSettled(ready.map(product => api.products.updateByDomain(product.id, { status: 'Active' })));
    const failed = results.filter(result => result.status === 'rejected').length;
    if (failed > 0) setProblem(`${failed} of ${results.length} didn't go through, check your connection and activate again.`);
    // Always reload: partial successes must show as Active at once.
    onDone();
    setBusy(false);
  };
  return { busy, problem, activate };
}

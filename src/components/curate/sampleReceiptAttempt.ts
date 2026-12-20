import type { CurateReceiptProposal } from '../../types';

type SampleReceiptInput = {
  quantity: number;
  unit: 'g' | 'unit';
  product_name: string;
  product_type?: string;
};

interface SampleReceiptAttempt {
  key: string;
  input: SampleReceiptInput;
  proposal?: CurateReceiptProposal;
}

export type SampleReceiptScope = { accountId: string; userId: string; entryId: string };

const inMemory = new Map<string, SampleReceiptAttempt>();

function storageKey({ accountId, userId, entryId }: SampleReceiptScope) {
  return 'teajia-sample-receipt:' + JSON.stringify([accountId, userId, entryId]);
}

export function readSampleReceiptAttempt(scope: SampleReceiptScope) {
  const key = storageKey(scope);
  if (inMemory.has(key)) return inMemory.get(key);
  try {
    const attempt: SampleReceiptAttempt = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (attempt && typeof attempt.key === 'string' && Number.isFinite(attempt.input?.quantity) && attempt.input.quantity > 0) {
      return attempt;
    }
  } catch { /* a receipt is still retryable in this page */ }
  return undefined;
}

export function keepSampleReceiptAttempt(scope: SampleReceiptScope, attempt: SampleReceiptAttempt) {
  const key = storageKey(scope);
  inMemory.set(key, attempt);
  try { sessionStorage.setItem(key, JSON.stringify(attempt)); } catch { /* use this page's copy */ }
}

export function clearSampleReceiptAttempt(scope: SampleReceiptScope) {
  const key = storageKey(scope);
  inMemory.delete(key);
  try { sessionStorage.removeItem(key); } catch { /* storage may be unavailable */ }
}

export function sampleScopeForEntry(accountId: string | null, userId: string | null, entryId: string): SampleReceiptScope | null {
  return accountId && userId ? { accountId, userId, entryId } : null;
}

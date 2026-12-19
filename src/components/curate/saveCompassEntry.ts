import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { syncCompassEntries } from '../../lib/teaCompassSync';
import type { TeaCompassEntry } from '../TeaCompass/types';

/** Saves a change to one Library tea and waits for the shop to have it.
 *  Throws when the change is only on this device, or the shop changed while
 *  it was saving, so the caller can say so and offer to try again. */
export async function saveCompassEntry(entryId: string, patch: Partial<TeaCompassEntry>): Promise<void> {
  const before = useTeaCompassStore.getState();
  const account = before.accountScopeId;
  const revision = before.accountScopeRevision;
  if (!account) throw new Error('Sign in to save changes.');
  before.updateEntry(entryId, patch);
  await syncCompassEntries(account);
  const current = useTeaCompassStore.getState();
  if (current.accountScopeId !== account || current.accountScopeRevision !== revision || !current.getEntry(entryId)?.synced) {
    throw new Error('Change kept on this device; not yet synced. Retry.');
  }
}

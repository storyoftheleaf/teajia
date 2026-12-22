import { useCallback } from 'react';
import { useToast } from '../../admin/components/Toast';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { labelScanPatch, type ExtractedTeaData } from '../../lib/labelScanFill';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { saveCompassEntry } from './saveCompassEntry';

/** A package photo fills a tea's empty fields, says what it read, and can be taken back. */
export function useFillFromLabel(entryId: string): (data: ExtractedTeaData) => void {
  const { showToast } = useToast();
  return useCallback((data) => { void fill(entryId, data, showToast); }, [entryId, showToast]);
}

async function fill(entryId: string, data: ExtractedTeaData, showToast: ReturnType<typeof useToast>['showToast']): Promise<void> {
  const before = useTeaCompassStore.getState().getEntry(entryId);
  if (!before) return;
  const { patch, read } = labelScanPatch(before, data);
  const keys = Object.keys(patch) as (keyof TeaCompassEntry)[];
  if (!keys.length) return;
  const save = (values: Partial<TeaCompassEntry>, onFail?: () => Parameters<typeof showToast>[2]) => saveCompassEntry(entryId, values).then(() => true)
    .catch((error: unknown) => { showToast(error instanceof Error ? error.message : 'Could not save.', 'error', onFail?.()); return false; });
  const undo = () => {
    const now = useTeaCompassStore.getState().getEntry(entryId);
    if (!now) return;
    // Anything he has corrected since stays as he wrote it.
    const same = (key: keyof TeaCompassEntry) => now[key] === patch[key];
    // An amount and its currency go back together or not at all.
    const moneyCorrected = 'priceAmount' in patch && !same('priceAmount');
    const back = keys.filter(key => same(key) && !(key === 'priceCurrency' && moneyCorrected)).map(key => [key, before[key] ?? null]);
    void save(Object.fromEntries(back) as Partial<TeaCompassEntry>);
  };
  const takeBack = { duration: 9000, action: { label: 'Undo', onClick: undo } };
  // Not yet synced still means filled on this device, so it can still be taken back.
  const kept = () => keys.some(key => useTeaCompassStore.getState().getEntry(entryId)?.[key] === patch[key]) ? takeBack : undefined;
  if (!await save(patch, kept)) return;
  showToast(read.length ? `Read from the package: ${read.join(' · ')}` : 'Package words added to the notes', 'success', takeBack);
}

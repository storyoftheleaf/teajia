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
  const save = (values: Partial<TeaCompassEntry>) => saveCompassEntry(entryId, values).then(() => true)
    .catch((error: unknown) => { showToast(error instanceof Error ? error.message : 'Could not save.', 'error'); return false; });
  const undo = () => {
    const now = useTeaCompassStore.getState().getEntry(entryId);
    if (!now) return;
    // Anything he has corrected since stays as he wrote it.
    const back = keys.filter(key => now[key] === patch[key]).map(key => [key, before[key] ?? null]);
    void save(Object.fromEntries(back) as Partial<TeaCompassEntry>);
  };
  if (!await save(patch)) return;
  showToast(read.length ? `Read from the package: ${read.join(' · ')}` : 'Package words added to the notes', 'success',
    { duration: 9000, action: { label: 'Undo', onClick: undo } });
}

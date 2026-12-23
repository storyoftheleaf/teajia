import { useId, useLayoutEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Check } from 'lucide-react';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { LoadFailed } from '../../components/shared/LoadFailed';

export interface IntakeBatch {
  id: string;
  label: string;
  intake_date: string | null;
  vendor: string | null;
  note: string | null;
  item_count?: number;
}

/**
 * Picks (or creates) the intake batch that a stock arrival belongs to.
 * A batch is "a session of putting stock in": a shipment, an import, or a
 * round of logging old holdings. Stock added without a batch falls into the
 * account's "Unsorted" batch, so a tea is never batch-less.
 *
 * value === null is treated as "Unsorted" by the API (it resolves the default).
 */
export function BatchPicker({
  value,
  onChange,
  onEditingChange,
  label = 'Intake batch',
}: {
  value: string | null;
  onChange: (batchId: string | null) => void;
  onEditingChange?: (editing: boolean) => void;
  label?: string;
}) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const batchKey = ['batches', accountId, userId];
  const [creating, setCreating] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newDate, setNewDate] = useState('');

  const { data, isError, refetch } = useQuery<{ batches: IntakeBatch[] }>({
    queryKey: batchKey,
    queryFn: () => api.batches.list(),
  });
  const batches = data?.batches ?? [];

  const createMutation = useMutation({
    mutationFn: () =>
      api.batches.create({ label: newLabel.trim(), intake_date: newDate || null }),
    // A lost response can mean the batch already exists. Refresh the list
    // before the operator decides whether to try again.
    onSettled: () => queryClient.invalidateQueries({ queryKey: batchKey }),
  });

  useLayoutEffect(() => {
    if (!creating) return;
    onEditingChange?.(true);
    return () => onEditingChange?.(false);
  }, [creating, onEditingChange]);

  const closeEditor = () => {
    setCreating(false);
    setNewLabel('');
    setNewDate('');
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-ui-11 font-medium text-tea-text-sec uppercase tracking-wide">
        {creating ? 'New batch name' : label}
      </label>

      {!creating ? (
        <div className="flex items-center gap-2">
          <select
            id={fieldId}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value || null)}
            className="flex-1 min-w-0 h-tap px-3 rounded-md bg-tea-surface text-tea-text text-ui-14 border border-tea-border focus:border-tea-gold outline-none"
          >
            <option value="">Unsorted</option>
            {batches
              .filter((b) => b.label !== 'Unsorted')
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                  {b.intake_date ? ` · ${b.intake_date}` : ''}
                </option>
              ))}
          </select>
          <button
            type="button"
            onClick={() => { createMutation.reset(); setCreating(true); }}
            className="btn-secondary tap-target"
          >
            <Plus size={13} /> New
          </button>
        </div>
      ) : (
        <div className="space-y-2 p-3 rounded-md bg-tea-elevated">
          <input
            id={fieldId}
            autoFocus
            value={newLabel}
            disabled={createMutation.isPending}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="e.g. June 2026 order"
            className="w-full px-3 py-2 rounded-md bg-tea-surface text-tea-text text-ui-14 border border-tea-border focus:border-tea-gold outline-none"
          />
          <div className="space-y-1">
            <label htmlFor={fieldId + '-date'} className="block text-ui-11 text-tea-text-sec">
              Acquisition date (optional)
            </label>
            <input
              id={fieldId + '-date'}
              type="date"
              value={newDate}
              disabled={createMutation.isPending}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-tea-surface text-tea-text text-ui-14 border border-tea-border focus:border-tea-gold outline-none"
            />
          </div>
          {createMutation.isError && <p role="alert" className="text-ui-13 text-tea-text-sec">Couldn’t confirm the new batch. Check the batch list before trying again.</p>}
          <div className="flex justify-between items-center pt-1">
            <button
              type="button"
              onClick={closeEditor}
              disabled={createMutation.isPending}
              className="tap-target text-ui-13 text-tea-text-sec hover:text-tea-text transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!newLabel.trim() || createMutation.isPending || createMutation.isError}
              onClick={() => createMutation.mutate(undefined, {
                // Only the still-mounted picker may change its selection.
                onSuccess: (created: IntakeBatch) => {
                  onChange(created.id);
                  closeEditor();
                },
              })}
              className="btn-primary btn-words tap-target"
            >
              <Check size={13} /> Create
            </button>
          </div>
        </div>
      )}
      {!creating && isError && <LoadFailed sentence="Couldn’t load batches." onRetry={() => void refetch()} />}
    </div>
  );
}

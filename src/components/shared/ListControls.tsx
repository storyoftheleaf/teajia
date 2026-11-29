import React, { useEffect, useRef, useState } from 'react';
import { Plus, Search, SlidersHorizontal, X } from 'lucide-react';

/**
 * One row of list controls for a phone list (Adrian, 2026-11-29: four rows
 * before the first tea was too many). The list's tabs or chips on the left;
 * on the right up to three icons: search, which opens the field in place of
 * the tabs; view, which opens the list's one view sheet and turns gold when
 * the view is not the default; and +, which adds. Used by the Curate Library
 * and Stock's phone list.
 * Without `onView` (a list with nothing in it yet) only the + shows.
 */
export const ListControls: React.FC<{
  /** Before everything, such as a small Back arrow. */
  leading?: React.ReactNode;
  /** The tabs or chips, shown when the search field is closed. */
  children: React.ReactNode;
  /** `extra` renders under the field while it is open (a suggestion list). */
  search?: { value: string; onChange: (value: string) => void; label: string; extra?: React.ReactNode };
  onView?: () => void;
  viewChanged?: boolean;
  /** The view button's name. */
  viewLabel?: string;
  onAdd?: (trigger: HTMLElement) => void;
  addLabel?: string;
  className?: string;
  testId?: string;
}> = ({ leading, children, search, onView, viewChanged = false, viewLabel = 'View and sort', onAdd, addLabel = 'Add', className = '', testId }) => {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = !!search && (open || !!search.value);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  return (
    <div data-testid={testId} className={`list-controls ${className}`}>
      {leading}
      {shown && search ? (
        <div className="list-controls-search">
          <Search size={15} className="list-controls-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            placeholder={search.label}
            aria-label={search.label}
            className="list-controls-search-input"
          />
          <button type="button" onClick={() => { search.onChange(''); setOpen(false); }} className="tap-target list-controls-icon" aria-label="Close search">
            <X size={17} aria-hidden="true" />
          </button>
          {search.extra}
        </div>
      ) : (
        <div className="list-controls-tabs">{children}</div>
      )}
      <div className="list-controls-icons">
        {search && !shown && (
          <button type="button" className="tap-target list-controls-icon" aria-label={search.label} onClick={() => setOpen(true)}>
            <Search size={18} aria-hidden="true" />
          </button>
        )}
        {onView && (
          <button type="button" onClick={onView} className={`tap-target list-controls-icon ${viewChanged ? 'text-tea-gold' : ''}`}
            aria-label={viewChanged ? `${viewLabel}, changed` : viewLabel} title={viewLabel}>
            <SlidersHorizontal size={18} aria-hidden="true" />
          </button>
        )}
        {onAdd && (
          <button type="button" className="tap-target list-controls-icon text-tea-gold" aria-label={addLabel} onClick={(event) => onAdd(event.currentTarget)}>
            <Plus size={20} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};

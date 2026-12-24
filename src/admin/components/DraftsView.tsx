import React, { useState, useMemo, useCallback } from 'react';
import { Loader2, ArrowRight, Compass, FileStack } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../components/shared/Button';
import { EmptyState } from '../../components/shared/EmptyState';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { PageOutline } from '../../components/shared/SectionSkeleton';
import { API_URL, authedFetch } from '../../lib/api';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import { useActivateDrafts } from '../hooks/useActivateDrafts';
import type { Product } from '../types';
import { InventoryView } from './InventoryView';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';

interface DraftsViewProps {
  products: Product[];
  isLoading: boolean;
  isError: boolean;
  onDraftCreated: () => void;
  onAddClick: () => void;
  showTeaReading?: boolean;
  rates?: any;
}

function TeaReadingLink() {
  const scope = usePrivateQueryScope();
  const [accountId, userId] = scope.key;
  const reading = useQuery({
    queryKey: ['catalog-tea-reading-available', ...scope.key],
    enabled: scope.ready,
    queryFn: async ({ signal }) => {
      const index = await authedFetch(API_URL + '/api/admin/catalog-review/teas', {
        signal, expectedAuth: { accountId, userId }, cache: 'no-store', reportIncident: false,
      });
      return Array.isArray(index) && index.length > 0;
    },
    retry: false,
  });
  return scope.ready && reading.data ? <div className="flex shrink-0 px-4 md:px-6">
    <Link to="/admin/catalog-review/teas" className="btn-quiet btn-sm">Tea decisions</Link>
  </div> : null;
}

type FilterMode = 'all' | 'review' | 'ready';

// "Ready to approve" gate, single source of truth for what's been triaged.
function isReadyToApprove(p: Product): boolean {
  const hasName = !!p.givenName && p.givenName !== 'Unnamed Tea' && p.givenName.trim().length > 0;
  const hasType = !!p.type && p.type !== 'Misc' && (p.type as string) !== 'MISSING_TYPE';
  const hasCost = (p.costAmount ?? 0) > 0;
  const hasStock = (p.stockGrams ?? 0) > 0 || ((p.quantityUnits ?? 0) > 0);
  return hasName && hasType && hasCost && hasStock;
}

export const DraftsView: React.FC<DraftsViewProps> = ({
  products, isLoading, isError, onDraftCreated, onAddClick, showTeaReading,
}) => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<FilterMode>('all');

  // A failed refresh can leave cached rows. Don't offer to activate stale drafts.
  const draftProducts = useMemo(() => isError ? [] : products.filter(p => p.status === 'Draft'), [isError, products]);
  const toReview = useMemo(() => draftProducts.filter(p => !isReadyToApprove(p)), [draftProducts]);
  const readyToApprove = useMemo(() => draftProducts.filter(p => isReadyToApprove(p)), [draftProducts]);

  const filteredDrafts = useMemo(() => {
    if (filter === 'review') return toReview;
    if (filter === 'ready') return readyToApprove;
    return draftProducts;
  }, [filter, toReview, readyToApprove, draftProducts]);

  const goToCompass = useCallback(() => navigate('/admin/compass'), [navigate]);

  const { busy: approving, problem: approveError, activate: bulkApprove } = useActivateDrafts(readyToApprove, onDraftCreated);

  return (
    <div className="h-full flex flex-col overflow-hidden relative">
      {/* ── Slim shelf: just the triage segments + Compass handoff ──────── */}
      <div className="flex items-center gap-3 px-4 md:px-6 h-9 bg-tea-bg flex-shrink-0 relative z-10">
        {draftProducts.length > 0 && (
          <div className="inline-flex items-center gap-3">
            <SegmentChip
              active={filter === 'all'}
              onClick={() => setFilter('all')}
              label="All"
              count={draftProducts.length}
              showZero
            />

            <SegmentChip
              active={filter === 'review'}
              onClick={() => setFilter('review')}
              label="Review"
              count={toReview.length}
            />

            <SegmentChip
              active={filter === 'ready'}
              onClick={() => setFilter('ready')}
              label="Ready"
              count={readyToApprove.length}
            />
          </div>
        )}

        {filter === 'ready' && readyToApprove.length > 0 && (
          <button
            type="button"
            onClick={bulkApprove}
            disabled={approving}
            className="pill-active text-ui-11 px-2.5 py-1 inline-flex items-center gap-1.5"
          >
            {approving ? (
              <><Loader2 size={11} className="animate-spin" /> Activating…</>
            ) : (
              <><ArrowRight size={11} /> Activate {readyToApprove.length}</>
            )}
          </button>
        )}
        {approveError && (
          <span className="text-ui-11 text-tea-error truncate">{approveError}</span>
        )}

        {/* Bulk intake handoff: load many files / photos at once */}
        <button
          type="button"
          onClick={() => navigate('/admin/intake')}
          className="ml-auto tap-target inline-flex items-center gap-1.5 text-ui-11 text-tea-text-sec hover:text-tea-gold transition-colors"
          title="Load spreadsheets, Excel, or item photos in bulk"
        >
          <FileStack size={12} />
          <span>Bulk intake</span>
        </button>

        {/* Compass handoff, quiet text link on the right */}
        <button
          type="button"
          onClick={goToCompass}
          className="tap-target inline-flex items-center gap-1.5 text-ui-11 text-tea-text-sec hover:text-tea-gold transition-colors"
          title="Capture new items in Curate"
        >
          <Compass size={12} />
          <span>Capture in Curate</span>
        </button>
      </div>

      {showTeaReading && <TeaReadingLink />}

      {/* Soft fade so scrolling rows dissolve into the shelf above */}
      <div
        aria-hidden="true"
        className="h-3 flex-shrink-0 relative z-10 pointer-events-none"
        style={{ background: 'linear-gradient(to bottom, var(--tea-bg), transparent)' }}
      />

      {/* ── Spreadsheet body (drafts only) ────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {isLoading ? (
          <PageOutline title="Drafts" />
        ) : isError || draftProducts.length === 0 ? (
          <QueueStatus onRetry={isError ? onDraftCreated : undefined} onCompass={goToCompass} />
        ) : (
          <InventoryView
            products={filteredDrafts}
            isLoading={isLoading}
            onAddClick={onAddClick}
            onRefresh={onDraftCreated}
          />
        )}
      </div>
    </div>
  );
};

// ─── Subcomponents ─────────────────────────────────────────────────────────

const SegmentChip: React.FC<{
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  showZero?: boolean;
}> = ({ active, onClick, label, count, showZero }) => (
  <button
    type="button"
    onClick={onClick}
    className={`btn-tab tap-target whitespace-nowrap${active ? ' is-active' : ''}`}
  >
    {label}
    {(count > 0 || showZero) && (
      <span className={`text-ui-10 font-medium ${active ? 'text-tea-gold' : 'text-tea-text-dim'}`}>
        {count}
      </span>
    )}
  </button>
);

const QueueStatus: React.FC<{ onRetry?: () => void; onCompass: () => void }> = ({ onRetry, onCompass }) => (
  <div className="h-full flex flex-col items-center justify-center gap-3 px-6 text-center">
    <h1 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text`}>Drafts</h1>
    {onRetry ? (
      <LoadFailed sentence="Could not load drafts." onRetry={onRetry} className="justify-center" />
    ) : (
      <EmptyState
        className="!py-0"
        title="No drafts in the queue"
        action={
          <Button type="button" variant="secondary" size="sm" className="tap-target" onClick={onCompass} icon={<Compass />}>
            Open Curate
          </Button>
        }
      />
    )}
  </div>
);

export default DraftsView;

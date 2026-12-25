import { PageTop } from '../../components/shared/PageTop';
import { CapsTabs } from '../../components/shared/CapsTabs';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus, Loader2, Package, Inbox, Building2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../components/Toast';
import { useIsWide } from '../components/IndexRow';
import { BoxAction } from '../components/Sheet';
import { collectionShow, type CollectionShow } from '../../lib/sentPaths';
import { STATUS_PILL_VARIANTS, STATUS_PILL_BASE, type StatusPillVariant } from '../constants';
import type { CollectionListRow, CollectionStatus, InboundCollectionRow } from '../../types';
import { useStepParam } from '../../hooks/useStepParam';
import { stampDay } from '../../lib/serverStamp';

const STATUS_LABEL: Record<CollectionStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  archived: 'Archived',
};

function statusVariant(s: CollectionStatus): StatusPillVariant {
  if (s === 'active') return 'active';
  if (s === 'archived') return 'archived';
  return 'draft';
}

interface CollectionsViewProps {
  /** Drawn as a tab of Sales, whose own title and tabs stand above it. */
  inSales?: boolean;
  /** The room beside the Sales title, where a phone puts the open tab's action. */
  headSlot?: HTMLElement | null;
}

export const CollectionsView: React.FC<CollectionsViewProps> = ({ inSales = false, headSlot }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isWide = useIsWide();
  const [searchParams] = useSearchParams();
  // A step in history, in the address (CLAUDE.md, "Back and forward").
  const show = collectionShow(searchParams);
  // The fallback is what shows now, so leaving an older `list`/`tab` link for All is a step too.
  const [, stepShow] = useStepParam('show', show);
  // Auto-open the create form when arriving via "Send a Collection" (?new=1),
  // so the profile-panel entry lands straight in the build flow, not the list.
  const [creating, setCreating] = useState(() => searchParams.get('new') === '1');
  const [newTitle, setNewTitle] = useState('');
  const [creatingSubmitting, setCreatingSubmitting] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-collections'],
    queryFn: () => api.collections.list(),
    select: (d) => d.collections,
  });

  const inboundQuery = useQuery({
    queryKey: ['admin-collections-inbound'],
    queryFn: () => api.collections.listInbound(),
  });

  const collections: CollectionListRow[] = data ?? [];
  const filtered = show === 'all' ? collections : collections.filter(c => c.status === show);
  const inbound: InboundCollectionRow[] = inboundQuery.data?.inbound ?? [];
  const unreadCount = inboundQuery.data?.unread_count ?? 0;

  const handleCreateDraft = async () => {
    if (!newTitle.trim() || creatingSubmitting) return;
    setCreatingSubmitting(true);
    try {
      const { id } = await api.collections.create({ title: newTitle.trim() });
      setCreating(false);
      setNewTitle('');
      queryClient.invalidateQueries({ queryKey: ['admin-collections'] });
      navigate(`/admin/collections/${id}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to create collection', 'error');
    } finally {
      setCreatingSubmitting(false);
    }
  };

  // One row of words: this shop's own by where they stand, then what other shops sent.
  const words = (
    <CapsTabs
      ariaLabel="Collections"
      tabs={[
        ...([['all', 'All'], ['draft', 'Drafts'], ['active', 'Active'], ['archived', 'Archived']] as const).map(([id, label]) => ({
          id: id as CollectionShow, label, count: (id === 'all' ? collections.length : collections.filter(c => c.status === id).length) || undefined,
        })),
        { id: 'inbound', label: 'Inbound', count: unreadCount > 0 ? <>{inbound.length} <span className="text-tea-gold">{unreadCount} new</span></> : inbound.length || undefined },
      ]}
      active={show}
      // An older link kept its choice under `list` or `tab`. In Sales, `tab` names this tab and stays.
      onChange={id => stepShow(id, { drop: inSales ? ['list', 'new'] : ['list', 'tab', 'new'] })}
    />
  );
  const add = (
    <BoxAction className="tap-target max-sm:!px-2" onClick={() => setCreating(true)}>
      <Plus size={11} className="hidden sm:block" /> Collection
    </BoxAction>
  );
  const width = inSales ? 'max-w-6xl' : 'max-w-3xl';

  return (
    <div className="fit-sheet h-full flex flex-col overflow-y-auto bg-tea-bg">
      <div className={`mx-auto w-full ${width} flex-shrink-0 px-4 md:px-6`}>
        {inSales ? (
          <>
            {!isWide && headSlot && createPortal(add, headSlot)}
            <div className="flex flex-wrap items-center gap-x-5 border-b border-tea-border">
              {words}
              {(isWide || !headSlot) && <span className="ml-auto">{add}</span>}
            </div>
          </>
        ) : (
          <PageTop room className="!mb-0" title="Collections" tabs={words}
            aside={<button type="button" onClick={() => setCreating(true)} className="btn-primary"><Plus size={13} /> New Collection</button>} />
        )}
      </div>

      <div className="fit-sheet-body flex-1 pb-8">
        <div className={`${width} mx-auto w-full px-4 md:px-6 py-6`}>
          {show === 'inbound' ? (
            inboundQuery.isLoading ? (
              <div className="flex items-center justify-center h-40 text-tea-text-dim text-ui-13 gap-2">
                <Loader2 size={16} className="animate-spin" /> Loading inbound…
              </div>
            ) : inboundQuery.isError ? (
              <div className="flex flex-col items-center justify-center h-40 gap-2 text-tea-text-dim">
                <p className="text-ui-13 text-tea-error">Failed to load inbound collections.</p>
                <button
                  onClick={() => inboundQuery.refetch()}
                  className="text-xs font-semibold text-tea-gold hover:underline"
                >
                  Retry
                </button>
              </div>
            ) : inbound.length === 0 ? (
              <div>
                <div className="flex flex-col items-center justify-center py-16 px-6 gap-4 text-center">
                  <Inbox size={32} strokeWidth={1.25} className="text-tea-text-dim" />
                  <div>
                    <p className="font-display text-ui-16 text-tea-text">No inbound collections</p>
                    <p className="text-ui-12 text-tea-text-dim mt-1">
                      When another store shares a collection with you, it appears here.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-tea-border room-list">
                {inbound.map(row => (
                  <li key={row.publication_id}>
                    <button
                      onClick={() => navigate(`/admin/collections/inbound/${row.publication_id}`)}
                      className="w-full text-left px-4 md:px-6 py-4 hover:bg-tea-accent-sub transition-colors flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4 min-w-0 flex-1">
                        <ThumbnailStrip urls={row.thumbnails} />
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-ui-15 text-tea-text truncate">
                            {row.title}
                          </div>
                          <div className="text-ui-12 text-tea-text-dim mt-1 truncate flex items-center gap-1">
                            <Building2 size={11} className="opacity-70 shrink-0" />
                            From {row.publisher_account_name}
                            {' · '}
                            {row.item_count} product{row.item_count !== 1 ? 's' : ''}
                            {row.imported_count > 0 && ` · ${row.imported_count} imported`}
                            {' · shared '}{stampDay(row.published_at) || '—'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!row.recipient_seen_at && (
                          <span className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS.active}`}>
                            New
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : isLoading ? (
            <div className="flex items-center justify-center h-40 text-tea-text-dim text-ui-13 gap-2">
              <Loader2 size={16} className="animate-spin" /> Loading collections…
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center h-40 gap-2 text-tea-text-dim">
              <p className="text-ui-13 text-tea-error">Failed to load collections.</p>
              <button
                onClick={() => refetch()}
                className="text-xs font-semibold text-tea-gold hover:underline"
              >
                Retry
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div>
              <div className="flex flex-col items-center justify-center py-16 px-6 gap-4 text-center">
                <BookOpen size={32} strokeWidth={1.25} className="text-tea-text-dim" />
                <div>
                  <p className="font-display text-ui-16 text-tea-text">
                    {show === 'all' ? 'No collections yet' : `No ${STATUS_LABEL[show].toLowerCase()} collections`}
                  </p>
                  <p className="text-ui-12 text-tea-text-dim mt-1">
                    {show === 'all'
                      ? 'A collection is a set of teas you put together for someone, sent as one link. Start here, or pick the teas in Stock first.'
                      : 'Switch to "All" to see your other collections.'}
                  </p>
                </div>
                {show === 'all' && (
                  <button
                    onClick={() => setCreating(true)}
                    className="btn-primary"
                  >
                    <Plus size={13} /> New Collection
                  </button>
                )}
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-tea-border room-list">
              {filtered.map(c => {
                const variant = statusVariant(c.status);
                const metaParts: string[] = [];
                metaParts.push(`${c.item_count} product${c.item_count !== 1 ? 's' : ''}`);
                metaParts.push(
                  c.active_publication_count > 0
                    ? `${c.active_publication_count} active link${c.active_publication_count !== 1 ? 's' : ''}`
                    : 'no active links'
                );
                if (c.last_published_at) metaParts.push(`last shared ${stampDay(c.last_published_at) || '—'}`);
                if ((c as any).curator_display_name) metaParts.push(`Curated by ${(c as any).curator_display_name}`);
                return (
                  <li key={c.id}>
                    <button
                      onClick={() => navigate(`/admin/collections/${c.id}`)}
                      className="w-full text-left px-4 md:px-6 py-4 hover:bg-tea-accent-sub transition-colors flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4 min-w-0 flex-1">
                        <ThumbnailStrip urls={c.thumbnails} />
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-ui-15 text-tea-text truncate">
                            {c.title}
                          </div>
                          <div className="text-ui-12 text-tea-text-dim mt-1 truncate">
                            {metaParts.join(' · ')}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS[variant]}`}>
                          {STATUS_LABEL[c.status]}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {creating && (
        <div className="fixed inset-0 z-modal flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-tea-bg/80 backdrop-blur-sm"
            onClick={() => !creatingSubmitting && setCreating(false)}
          />
          <div className="relative w-full max-w-sm bg-tea-surface border border-tea-border rounded-xl shadow-2xl p-5">
            <h2 className="h3 mb-3">New collection</h2>
            <label className="label-caps text-tea-text-sec mb-1.5 block">Title</label>
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreateDraft(); }}
              placeholder="Untitled collection"
              autoFocus
              className="w-full px-3 py-2 text-ui-14 bg-tea-bg border border-tea-border rounded-md outline-none text-tea-text placeholder:text-tea-text-dim focus:ring-1 focus:ring-tea-gold/40 mb-4"
            />
            <div className="flex justify-between items-center gap-3">
              <button
                type="button"
                onClick={() => setCreating(false)}
                disabled={creatingSubmitting}
                className="text-xs text-tea-text-sec hover:text-tea-text transition-colors disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateDraft}
                disabled={!newTitle.trim() || creatingSubmitting}
                className="btn-primary"
              >
                {creatingSubmitting ? <Loader2 size={12} className="animate-spin" /> : null}
                Create draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ThumbnailStrip: React.FC<{ urls: string[] }> = ({ urls }) => {
  if (!urls.length) {
    return (
      <div className="w-20 h-14 flex items-center justify-center rounded-md bg-tea-elevated text-tea-text-dim flex-shrink-0">
        <Package size={14} strokeWidth={1.25} />
      </div>
    );
  }
  return (
    <div className="w-20 h-14 flex-shrink-0 flex gap-0.5">
      {urls.slice(0, 3).map((u, i) => (
        <div
          key={i}
          className="flex-1 rounded-md bg-tea-elevated overflow-hidden"
        >
          <img src={u} alt="" className="w-full h-full object-cover" loading="lazy" />
        </div>
      ))}
    </div>
  );
};

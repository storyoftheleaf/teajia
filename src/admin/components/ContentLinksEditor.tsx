import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X, Plus, Trash2, Link2, Loader2, ChevronDown } from 'lucide-react';
import { api } from '../../lib/api';
import { LEARN_CURRICULUM } from '../../constants';
import { adviseProjects } from '../../data/adviseProjects';
import { Product } from '../types';
import { Button } from '../../components/shared/Button';
import { usePickStep } from '../../components/shared/TeaPickDialog';
import { StockPickDialog } from './StockPickDialog';
import { anyProduct } from './stockPickTeas';
import type { DbArticle } from '../../types';

/**
 * ContentLinksEditor, admin panel for curating article/module/project → product
 * xref rows. Pick an entity type, pick the entity from a dropdown, then add or
 * remove linked products. Uses the authenticated api.xref.* endpoints.
 */

type EntityType = 'article' | 'module' | 'project';

const ENTITY_LABELS: Record<EntityType, string> = {
  article: 'Magazine Article',
  module: 'Learn Module',
  project: 'Advise Project',
};

export const articleEntityOptions = (articles: DbArticle[]): Array<{ id: string; label: string }> =>
  articles
    .filter(article => article.status === 'published' || article.status === 'draft')
    .map(article => ({ id: article.id, label: article.title }));

function useEntityOptions(type: EntityType, articles: DbArticle[]): Array<{ id: string; label: string }> {
  return useMemo(() => {
    if (type === 'article') {
      return articleEntityOptions(articles);
    }
    if (type === 'module') {
      return LEARN_CURRICULUM.map(m => ({ id: m.id, label: `${m.subtitle}: ${m.title}` }));
    }
    // project
    return adviseProjects.map(p => ({ id: p.id, label: p.name }));
  }, [type, articles]);
}

async function fetchLinked(type: EntityType, entityId: string): Promise<Array<{ id: string }>> {
  if (type === 'article') return api.xref.articles.list(entityId);
  if (type === 'module') return api.xref.modules.list(entityId);
  return api.xref.projects.list(entityId);
}

async function linkProduct(type: EntityType, entityId: string, productId: string) {
  if (type === 'article') return api.xref.articles.link(entityId, productId);
  if (type === 'module') return api.xref.modules.link(entityId, productId);
  return api.xref.projects.link(entityId, productId);
}

async function unlinkProduct(type: EntityType, entityId: string, productId: string) {
  if (type === 'article') return api.xref.articles.unlink(entityId, productId);
  if (type === 'module') return api.xref.modules.unlink(entityId, productId);
  return api.xref.projects.unlink(entityId, productId);
}

interface ContentLinksEditorProps {
  products: Product[];
  onClose: () => void;
}

export const ContentLinksEditor: React.FC<ContentLinksEditorProps> = ({ products, onClose }) => {
  const [entityType, setEntityType] = useState<EntityType>('article');
  const [entityId, setEntityId] = useState('');
  const picking = usePickStep('linked_tea');
  const [busy, setBusy] = useState<string | null>(null); // productId being linked/unlinked
  const queryClient = useQueryClient();
  const articlesQuery = useQuery({
    queryKey: ['admin-articles', 'content-links'],
    queryFn: () => api.articles.list(),
    enabled: entityType === 'article',
  });

  const entityOptions = useEntityOptions(entityType, articlesQuery.data ?? []);

  const qKey = ['admin-xref', entityType, entityId];
  const { data: linkedRaw, isLoading } = useQuery<Array<{ id: string }>>({
    queryKey: qKey,
    queryFn: () => fetchLinked(entityType, entityId),
    enabled: !!entityId,
    staleTime: 0,
  });

  const linkedIds = useMemo(() => new Set((linkedRaw || []).map(r => r.id)), [linkedRaw]);

  const linkedProducts = useMemo(
    () => products.filter(p => linkedIds.has(p.id)),
    [products, linkedIds],
  );

  const handleEntityTypeChange = (t: EntityType) => {
    setEntityType(t);
    setEntityId('');
  };

  const handleLink = async (productId: string) => {
    if (!entityId || busy) return;
    setBusy(productId);
    try {
      await linkProduct(entityType, entityId, productId);
      await queryClient.invalidateQueries({ queryKey: qKey });
    } finally {
      setBusy(null);
    }
  };

  const handleUnlink = async (productId: string) => {
    if (!entityId || busy) return;
    setBusy(productId);
    try {
      await unlinkProduct(entityType, entityId, productId);
      await queryClient.invalidateQueries({ queryKey: qKey });
    } finally {
      setBusy(null);
    }
  };

  const selectedEntity = entityOptions.find(o => o.id === entityId);

  return (
    <div className="fixed inset-0 z-modal flex items-end md:items-center justify-center bg-tea-bg/80 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-tea-surface border border-tea-border rounded-t-xl md:rounded-xl shadow-2xl flex flex-col"
        style={{ maxHeight: '85dvh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-tea-border shrink-0">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-tea-gold" />
            <h2 className="font-serif text-base text-tea-text">Content links</h2>
          </div>
          <button onClick={onClose} className="text-tea-text-sec hover:text-tea-text transition-colors p-1" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Entity type tabs */}
        <div className="flex border-b border-tea-border shrink-0">
          {(Object.keys(ENTITY_LABELS) as EntityType[]).map(t => (
            <button
              key={t}
              onClick={() => handleEntityTypeChange(t)}
              className={`flex-1 py-2.5 text-xs font-medium tracking-wide transition-colors ${
                entityType === t
                  ? 'text-tea-gold border-b-2 border-tea-gold -mb-px'
                  : 'text-tea-text-dim hover:text-tea-text'
              }`}
            >
              {ENTITY_LABELS[t]}
            </button>
          ))}
        </div>

        {/* Entity picker */}
        <div className="px-5 pt-4 shrink-0">
          <label className="text-ui-10 uppercase tracking-[0.15em] text-tea-text-dim block mb-1.5">
            Select {ENTITY_LABELS[entityType]}
          </label>
          <div className="relative">
            <select
              value={entityId}
              onChange={e => { setEntityId(e.target.value); }}
              className="w-full appearance-none bg-tea-elevated border border-tea-border rounded px-3 py-2 text-sm text-tea-text pr-8 focus:outline-none focus:ring-1 focus:ring-tea-gold/40"
              disabled={entityType === 'article' && articlesQuery.isLoading}
            >
              <option value="">{entityType === 'article' && articlesQuery.isLoading ? 'Loading articles…' : 'Choose one'}</option>
              {entityOptions.map(o => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-tea-text-dim pointer-events-none" />
          </div>
        </div>

        {/* Linked products list */}
        <div className="flex-1 overflow-y-auto px-5 py-4 min-h-0">
          {!entityId ? (
            <p className="text-sm text-tea-text-dim text-center py-6">Select a {ENTITY_LABELS[entityType].toLowerCase()} above to manage its linked products.</p>
          ) : isLoading ? (
            <div className="flex items-center gap-2 text-tea-text-dim py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-sm">Loading…</span>
            </div>
          ) : (
            <>
              <p className="text-ui-10 uppercase tracking-[0.15em] text-tea-text-dim mb-3">
                {linkedProducts.length === 0 ? 'No products linked' : `${linkedProducts.length} linked product${linkedProducts.length === 1 ? '' : 's'}`}
              </p>

              {linkedProducts.length > 0 && (
                <ul className="space-y-2 mb-4">
                  {linkedProducts.map(p => (
                    <li key={p.id} className="flex items-center gap-3 py-2 px-3 bg-tea-elevated rounded border border-tea-border">
                      <div className="flex-1 min-w-0">
                        <span className="font-serif text-sm text-tea-text italic block truncate">{p.productName}</span>
                        <span className="text-ui-11 text-tea-text-sec">{p.type}</span>
                      </div>
                      <button
                        onClick={() => handleUnlink(p.id)}
                        disabled={!!busy}
                        className="shrink-0 text-tea-text-dim hover:text-tea-error transition-colors disabled:opacity-40 p-1"
                        title="Remove link"
                      >
                        {busy === p.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <Button type="button" variant="secondary" size="sm" icon={<Plus size={14} />} onClick={picking.show}>Add product</Button>
            </>
          )}
        </div>

        {/* Footer summary */}
        {selectedEntity && (
          <div className="px-5 py-3 border-t border-tea-border shrink-0">
            <p className="text-ui-11 text-tea-text-dim truncate">
              <span className="text-tea-text-sec">{selectedEntity.label}</span>
              {' '}· {linkedProducts.length} product{linkedProducts.length === 1 ? '' : 's'} linked
            </p>
          </div>
        )}
        {picking.open && entityId && (
          <StockPickDialog title="Products on this page" param="linked_tea" onClose={picking.hide} keep={anyProduct}
            toggle={{ on: id => linkedIds.has(id), toggle: tea => void (linkedIds.has(tea.id) ? handleUnlink(tea.id) : handleLink(tea.id)) }} />
        )}
      </div>
    </div>
  );
};

export default ContentLinksEditor;

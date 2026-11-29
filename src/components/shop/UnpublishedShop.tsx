import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Product } from '../../admin/types';
import { productToInventoryItem } from '../../admin/utils';
import { usePrivateQueryScope } from '../../admin/hooks/usePrivateQueryScope';
import { API_URL, authedFetch } from '../../lib/api';
import { TEAWARE_CLAY_CHOICES } from '../../wisdom/teawareClay';
import { Button } from '../shared/Button';
import { SectionSkeleton } from '../shared/SectionSkeleton';
import { ProductDetailContent } from './AlcoveCard';
import { ProductDetailPageContext } from './ProductDetailLayout';
import { useStockGalleryPhotos } from './useStockGalleryPreviews';

interface Props {
  products?: Product[];
  pending: boolean;
  failed: boolean;
  onRetry: () => void;
  draftId: string | null;
  openDraft: (id: string | null) => void;
  onEdit?: (product: Product) => void;
}

const tentativeClays = TEAWARE_CLAY_CHOICES.map(clay => 'Possibly ' + clay);
const knownClays = new Set([...TEAWARE_CLAY_CHOICES, ...tentativeClays]);

function ClayEditor({ id, recorded, onSave }: {
  id: string;
  recorded: string;
  onSave: (value: string | null) => void;
}) {
  const [selection, setSelection] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const scope = usePrivateQueryScope();
  const choice = selection ?? recorded;

  async function save() {
    if (!scope.ready || saving || choice === recorded) return;
    const [accountId, userId] = scope.key;
    setSaving(true);
    setMessage('');
    setError(false);
    try {
      await authedFetch(API_URL + '/api/products/' + encodeURIComponent(id) + '/catalog', {
        method: 'PUT',
        body: JSON.stringify({ teaware_details: { clay_type: choice || null } }),
        expectedAuth: { accountId, userId },
      });
      onSave(choice || null);
      setSelection(null);
      setMessage(choice ? 'Clay saved.' : 'Clay cleared.');
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'Could not save the clay choice.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="flex min-w-0 max-w-full flex-wrap items-center gap-[var(--space-2)] max-sm:order-last max-sm:w-full" onSubmit={event => {
      event.preventDefault();
      void save();
    }}>
      <div className="flex min-w-0 max-w-full items-center gap-[var(--space-2)]">
        <label className="flex min-w-0 items-center gap-[var(--space-2)] text-ui-13">
          <span className="shrink-0">Clay type</span>
          <select className="btn-field min-w-0 flex-1" value={choice} disabled={saving || !scope.ready}
            onChange={event => {
              setSelection(event.currentTarget.value);
              setMessage('');
            }}>
            <option value="">Unconfirmed</option>
            {recorded && !knownClays.has(recorded) && <option value={recorded}>{recorded}</option>}
            <optgroup label="Tentative identification">
              {tentativeClays.map(clay => <option key={clay} value={clay}>{clay}</option>)}
            </optgroup>
            <optgroup label="Confirmed identification">
              {TEAWARE_CLAY_CHOICES.map(clay => <option key={clay} value={clay}>{clay}</option>)}
            </optgroup>
          </select>
        </label>
        <Button type="submit" variant="secondary" size="sm" className="shrink-0" disabled={!scope.ready || saving || choice === recorded}>
          {saving ? 'Saving…' : 'Save clay'}
        </Button>
      </div>
      {message && <span role={error ? 'alert' : 'status'} className="text-ui-13 text-tea-text-sec">{message}</span>}
    </form>
  );
}

function UnpublishedDetail({ product, onBack, onEdit }: { product: Product; onBack: () => void; onEdit?: (product: Product) => void }) {
  const recordedClay = typeof product.teawareDetails?.clay_type === 'string' ? product.teawareDetails.clay_type : '';
  const [saved, setSaved] = useState<{ baseline: string; value: string | null }>();
  const clay = saved?.baseline === recordedClay ? saved.value : recordedClay;
  const teawareDetails = product.type === 'Teaware'
    ? { ...product.teawareDetails, clay_type: clay || undefined }
    : undefined;
  const staged = useStockGalleryPhotos(product.id);
  const item = {
    ...productToInventoryItem(product),
    name: product.givenName || product.productName,
    cost_price: '',
    cost_currency: undefined,
    teawareDetails,
    ...(staged.length ? { image: staged[0], additionalImages: staged.slice(1) } : {}),
  };
  const countKnown = Boolean(product.stockKnownAt);
  const underNav = (
    <section aria-label="Draft listing controls"
      className="mx-auto flex w-full max-w-screen-xl flex-wrap items-center gap-x-[var(--space-3)] gap-y-[var(--space-2)] border-b border-tea-border px-[var(--space-3)] py-[var(--space-2)]">
      <span className="text-ui-13 text-tea-text-sec">Private preview</span>
      {!countKnown && <span className="text-ui-13 text-tea-text-sec">Needs count</span>}
      {product.type === 'Teaware' && <ClayEditor id={product.id} recorded={clay ?? ''}
        onSave={value => setSaved({ baseline: recordedClay, value })} />}
      {onEdit && <Button type="button" variant="quiet" size="sm" onClick={() => onEdit({ ...product, teawareDetails })}>
        Edit details
      </Button>}
      <Link className="btn-quiet btn-sm" to={'/admin/stock?panel=' + encodeURIComponent(product.id)}>Open in Stock</Link>
    </section>
  );

  return (
    <div className="paper-ground w-full">
      <ProductDetailPageContext.Provider value={{ shopHref: '/shop', selectedBy: [], cartItemCount: 0, onBack,
        backLabel: 'Back to unpublished', underNav }}>
        <ProductDetailContent item={item} privatePreview={{ countKnown }} />
      </ProductDetailPageContext.Provider>
    </div>
  );
}

export default function UnpublishedShop({ products, pending, failed, onRetry, draftId, openDraft, onEdit }: Props) {
  if (pending) return <SectionSkeleton variant="shop" />;
  if (failed) return <div role="alert" className="mx-4 my-6 text-tea-text">
    <p>We couldn’t load the unpublished item.</p>
    <Button type="button" variant="secondary" size="sm" onClick={onRetry}>Try again</Button>
  </div>;

  const product = (products ?? []).find(candidate => candidate.id === draftId && candidate.status !== 'Archived'
    && (candidate.status === 'Draft' || !candidate.isPublic || !candidate.shownInShop));
  if (product) return <UnpublishedDetail key={product.id} product={product} onBack={() => openDraft(null)} onEdit={onEdit} />;

  return <section className="mx-4 my-6 text-tea-text">
    <p role="status">This item is no longer available in the unpublished shop.</p>
    <Button type="button" variant="quiet" size="sm" onClick={() => openDraft(null)}>Back to unpublished</Button>
  </section>;
}

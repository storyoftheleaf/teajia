import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Product } from '../../admin/types';
import { productToInventoryItem } from '../../admin/utils';
import { CapturePhotoImage } from '../curate/CapturePhotoImage';
import { Button } from '../shared/Button';
import { SectionSkeleton } from '../shared/SectionSkeleton';
import { ProductDetailLayout } from './ProductDetailLayout';
import { productGallery, productIdentity, teaFacts, teaReading, teaRegionFields, teawareFacts, teawareReading } from './productDetailFields';

interface Props {
  products?: Product[];
  pending: boolean;
  failed: boolean;
  onRetry: () => void;
  draftId: string | null;
  openDraft: (id: string | null) => void;
}

const productName = (product: Product) => product.givenName || product.productName;

function UnpublishedDetail({ product, onBack }: { product: Product; onBack: () => void }) {
  const item = { ...productToInventoryItem(product), name: productName(product), stock_g: 0, cost_price: '' };
  const ware = item.category === 'ware';
  return (
    <ProductDetailLayout
      ownerPreviewNavigation={
        <nav aria-label="Unpublished product preview" className="flex flex-wrap items-center gap-2 px-4 py-2">
          <Button type="button" variant="quiet" size="sm" onClick={onBack}>Back to unpublished</Button>
          <span className="text-ui-12 text-tea-text-sec">Private preview</span>
          <Link className="btn-quiet btn-sm" to={'/admin/stock?panel=' + encodeURIComponent(product.id)}>Open in Stock</Link>
          {!product.stockKnownAt && <span className="text-ui-12 text-tea-text-sec">Needs count</span>}
        </nav>
      }
      identity={{ ...productIdentity(item), onNavigateSource: () => {} }}
      gallery={productGallery(item, 'page')}
      factsTitle={ware ? 'The Piece' : 'Provenance'}
      facts={ware ? teawareFacts(item) : teaFacts(item, null, teaRegionFields(item), null)}
      reading={ware ? teawareReading(item, null) : teaReading(item, 'page')}
    />
  );
}

export default function UnpublishedShop({ products, pending, failed, onRetry, draftId, openDraft }: Props) {
  const [search, setSearch] = useState('');
  if (pending) return <SectionSkeleton variant="shop" />;
  if (failed) return <div role="alert" className="mx-4 my-6 text-tea-text">
    <p>We couldn’t load the unpublished items.</p>
    <Button type="button" variant="secondary" size="sm" onClick={onRetry}>Try again</Button>
  </div>;

  const unpublished = (products ?? []).filter(product => product.status !== 'Archived'
    && (product.status === 'Draft' || !product.isPublic || !product.shownInShop));
  const selected = unpublished.find(product => product.id === draftId);
  if (selected) return <UnpublishedDetail key={selected.id} product={selected} onBack={() => openDraft(null)} />;

  const query = search.trim().toLowerCase();
  const rows = unpublished.filter(product => [product.givenName, product.productName, product.chineseName, product.type].some(value => value?.toLowerCase().includes(query)));
  return (
    <section aria-labelledby="unpublished-shop-title" className="mx-auto w-full max-w-5xl px-4 pb-nav pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="unpublished-shop-title" className="font-display text-ui-20 text-tea-text">Unpublished items</h2>
        <input aria-label="Search unpublished items" className="btn-field w-full sm:w-auto" type="search"
          placeholder="Search unpublished items" value={search} onChange={event => setSearch(event.currentTarget.value)} />
      </div>
      {draftId && <p role="status" className="mb-3 text-ui-13 text-tea-text-sec">This item is no longer available in the unpublished shop.</p>}
      {rows.length === 0 ? (
        <p role="status" className="text-ui-13 text-tea-text-sec">{query ? 'No unpublished items match this search.' : 'No unpublished items in this shop.'}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {rows.map(product => (
            <li key={product.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-tea-border px-3 py-2">
              {product.imageUrl && <CapturePhotoImage src={product.imageUrl} stockPreview alt="" loading="lazy"
                className="aspect-square w-12 shrink-0 rounded-md object-cover" />}
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-ui-14 text-tea-text">{productName(product)}</h3>
                <p className="text-ui-12 text-tea-text-sec">{product.type} · {product.status === 'Draft' ? 'Draft' : 'Hidden'}{!product.stockKnownAt && ' · Needs count'}</p>
              </div>
              <Button variant="secondary" size="sm" type="button" aria-label={'Preview ' + productName(product)}
                onClick={() => openDraft(product.id)}>Preview</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

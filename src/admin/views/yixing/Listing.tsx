import { Link } from 'react-router-dom';
import type { InventoryItem } from '../../../types';
import { ProductDetailLayout } from '../../../components/shop/ProductDetailLayout';
import { productGallery, productIdentity, teawareFacts, teawareReading } from '../../../components/shop/productDetailFields';
import type { Fact } from '../../../components/wisdom/FactGrid';
import { BASE, EMPTY, guidePath, KINDS, potPath, shapeEvidenceName, type Auth, type Board, type Pot } from './data';
import { useReviewPhotos } from './Photos';
import { shapeEvidencePath } from './shapeData';
import { ownerClayReading } from './clayReading';

// Recorded from the photographed face and the owner-confirmed 長樂 comparison.
const inscriptions: Partial<Record<string, string>> = {
  'pots-04': '長樂 (Chánglè), “lasting joy”',
};

export function Listing({ board, pot, auth }: { board: Board; pot: Pot; auth: Auth }) {
  const { urls, failed } = useReviewPhotos(pot.photos.map(photo => photo.sha256), auth);
  const inscription = inscriptions[pot.id];
  const item: InventoryItem = {
    id: pot.id, name: pot.listing.name, variant: pot.listing.name, type: 'Teaware', category: 'ware',
    year: '', origin: '', form: pot.listing.form, description: pot.listing.description ?? '', stock_g: 0, cost_price: '',
    image: urls[0] ?? '', additionalImages: urls.slice(1), tags: [],
    teawareDetails: {
      mark: inscription ? undefined : pot.listing.mark,
      age_estimate: pot.listing.age_estimate,
      dating_basis: pot.listing.dating_basis,
    },
  };
  const decision = board.decisions[pot.id] ?? EMPTY;
  const matches = KINDS.filter(kind => kind !== 'shape' || !decision.confirmedShape)
    .flatMap(kind => board.reference.entries.filter(e => e.kind === kind && e.id === decision[kind]));
  const labels = { clay: 'Clay type', color: 'Fired color', shape: 'Form' };
  const linkedFacts: Fact[] = matches.map(e => ({ label: labels[e.kind], value: e.name, to: guidePath(pot, e.id, true) }));
  const confirmed = decision.confirmedShape;
  if (confirmed) linkedFacts.push({
    label: labels.shape, value: shapeEvidenceName(confirmed), to: shapeEvidencePath(pot.id, confirmed, true),
  });
  if (inscription) linkedFacts.push({ label: 'Inscription', value: inscription });
  const facts = [...linkedFacts, ...teawareFacts(item).filter(f => !linkedFacts.some(link => link.label === f.label))];
  const reading = teawareReading({ ...item, description: '' }, null);
  const [opening, ...more] = item.description.trim().split(/\n\s*\n/);
  if (opening) reading.introduction = opening;
  if (more.length) reading.sections.unshift({ label: 'About this piece', paragraphs: more });
  reading.clay = ownerClayReading(pot, decision, board.reference.entries);
  const otherReferences = matches.filter(entry => entry.kind !== 'clay' && entry.summary);
  if (otherReferences.length) reading.sections.push({ label: 'From Tea Wisdom', paragraphs: otherReferences.map(e => e.summary) });
  reading.sections.push({
    label: 'Previous use & care',
    paragraphs: ['Most of our teapots have been used. We mark new pieces explicitly. We clean and rinse each pot as thoroughly as we can before it goes out. A used pot may still show traces of its previous life. We identify each piece as carefully as the available evidence allows and label estimates where we give them.'],
  });
  return <ProductDetailLayout
    ownerPreviewNavigation={<nav aria-label="Private listing preview" className="mx-auto flex flex-wrap items-center gap-3 px-4 py-2">
      <Link className="btn-quiet btn-sm" to={potPath(pot.id)}>← Back to review</Link>
      <Link className="btn-quiet btn-sm" to={BASE}>All pots</Link>
      <span className="text-tea-text-dim">Private listing preview</span>
      {failed && <span role="status">Photo unavailable</span>}
    </nav>}
    identity={{ ...productIdentity(item), onNavigateSource: () => {} }} gallery={productGallery(item, 'page')}
    actions={{ productId: pot.id, label: 'Teaware actions' }} factsTitle="The Piece" facts={facts} reading={reading}
  />;
}

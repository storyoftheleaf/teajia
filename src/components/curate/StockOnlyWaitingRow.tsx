import { Link } from 'react-router-dom';
import type { Product } from '../../admin/types';
import { sharedStockRecordHref } from '../../lib/sharedTeaRecord';
import { TeaCard, TeaCardMeta, TeaCardTitle } from '../tea/TeaCard';

/** A Stock tea with no Library card, in a Waiting group. It has no card to
 *  open here, so its one action opens it in Stock. */
export function StockOnlyWaitingRow({ product }: { product: Product }) {
  const name = product.givenName?.trim() || product.productName?.trim() || 'Unnamed tea';
  return (
    <TeaCard teaType={product.type} testId="library-waiting-stock-only"
      title={<TeaCardTitle>{name}</TeaCardTitle>}
      meta={<TeaCardMeta primary={product.vendor ? `${product.vendor} · in Stock, no Library card` : 'In Stock, no Library card'} type={product.type} />}
      actions={<Link to={sharedStockRecordHref(product.id)} className="tap-target min-h-tap inline-flex items-center text-ui-12 text-tea-text">Open in Stock</Link>} />
  );
}

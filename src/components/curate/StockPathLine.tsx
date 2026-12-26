import type { Product } from '../../admin/types';
import { sharedStockRecordHref, sharedTeaRecordHref } from '../../lib/sharedTeaRecord';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { TeaPathLine, type TeaPathActions } from './TeaPathLine';
import { useTeaPath } from './useTeaPath';

/** The tea's path line in the Stock panel, for a Stock tea with a Library
 *  card: the same line, from the same rule, as the tea's Library page and its
 *  Waiting row, so the two places can never disagree (the Curate and Waiting
 *  plan, slice 12). `entryId` is the Library card the panel already found. */
export function StockPathLine({ product, entryId }: { product: Product; entryId: string }) {
  const entry = useTeaCompassStore(state => state.entries.find(item => item.id === entryId));
  const result = useTeaPath(entry, product);
  if (!entry || !result || result.purchases.isLoading) return null;
  const { path } = result;
  const record = { label: 'Open its record', to: sharedTeaRecordHref(entry.id) };
  const here = { label: '', hint: 'Fill it in here' };
  const actions: TeaPathActions = {
    arrival: record, taste: record, decide: record, stock: record,
    amount: here, cost: here, writeup: { label: 'Write it up', to: sharedStockRecordHref(product.id, 'story') },
    priced: here, photo: here, public: here, entry: record,
  };
  return <div data-testid="stock-path-line" className="px-4">
    <TeaPathLine path={path} actions={actions} />
  </div>;
}

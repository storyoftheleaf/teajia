// Choosing teas from this shop's Stock, for a menu, a collection or a person:
// the shared list (TeaPickDialog) fed with the shop's own teas.
import React from 'react';
import { TeaPickDialog } from '../../components/shared/TeaPickDialog';
import type { PickTea } from '../../components/shared/teaPick';
import type { TeaPickListProps } from '../../components/shared/TeaPickList';
import { useProducts } from '../hooks/useAdminData';
import type { Product } from '../types';
import { useStockPickTeas } from './stockPickTeas';

interface Props extends Pick<TeaPickListProps, 'param' | 'amounts' | 'toggle' | 'typed'>, Pick<React.ComponentProps<typeof TeaPickDialog>, 'title' | 'onClose' | 'confirm'> {
  /** Which teas to offer; what is on sale when not said. Keep it outside the component or in useCallback. */
  keep?: (product: Product) => boolean;
  /** A few words on a tea's line, such as that this person has had it. */
  note?: (tea: PickTea) => string | null;
  /** One tea answers it: a tap chooses it and closes the list. */
  choose?: (tea: PickTea) => void;
}

export const StockPickDialog: React.FC<Props> = ({ keep, note, choose, toggle, onClose, ...rest }) => {
  const { data: products = [], isLoading, isError, refetch } = useProducts();
  const stock = useStockPickTeas(products, keep);
  const teas = note ? stock.map(tea => ({ ...tea, note: note(tea) })) : stock;
  return (
    <TeaPickDialog {...rest} teas={teas} onClose={onClose}
      status={!products.length && isLoading ? 'Loading teas' : null}
      failure={isError && !products.length ? { sentence: 'Couldn’t load Stock.', onRetry: () => void refetch() } : undefined}
      toggle={choose ? { on: () => false, toggle: tea => { onClose(); choose(tea); } } : toggle} />
  );
};

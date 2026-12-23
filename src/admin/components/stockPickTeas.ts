import { useMemo } from 'react';
import { shopLeafPhoto } from '../../lib/photoPlaces';
import type { PickTea } from '../../components/shared/teaPick';
import type { Product } from '../types';
import { formatCurrency } from '../utils';
import { useSupplierCards } from './inventory/useSupplierCards';

type SupplierCard = ReturnType<typeof useSupplierCards>;

/**
 * A Stock tea as the shared picker reads it. Who it came from is there only
 * when the shop's answer carried it: the worker leaves it and the code out for
 * anyone but the curator (worker/src/sourceLock.ts).
 */
export function stockPickTea(product: Product, supplierCard: SupplierCard, vendor = product.vendor): PickTea {
  const known = vendor && !/^no seller$/i.test(vendor) ? vendor : undefined;
  const card = known ? supplierCard(known, product.vendorId) : null;
  const ware = product.type === 'Teaware';
  const price = product.fixedRetailPriceUSD ?? product.pricePerGramUSD;
  return {
    id: product.id,
    name: product.givenName || product.productName,
    aka: product.productName,
    type: product.type,
    unit: ware ? 'pcs' : 'g',
    left: ware ? product.quantityUnits ?? product.stockGrams : product.stockGrams,
    year: product.year ? String(product.year) : null,
    chineseName: product.chineseName,
    origin: [product.originRegion, product.originCountry].filter(Boolean).join(', '),
    about: product.terroir || product.processingNotes || null,
    photo: product.imageUrl || null,
    leaf: shopLeafPhoto(product.imageUrl, product.additionalImages),
    source: known ? { key: card?.code ?? `n:${known}`, title: known, code: card?.code, photo: card?.photo } : undefined,
    rate: price == null ? null : `${formatCurrency(price, 'USD', [], { rate: true })}${ware ? '' : '/g'}`,
  };
}

/** `keep` for a page that may link any Stock record, on sale or not. */
export const anyProduct = () => true;
const onSale = (product: Product) => product.status === 'Active';
/** The teas on sale (or those `keep` lets through) for the shared picker. */
export function useStockPickTeas(products: Product[], keep = onSale): PickTea[] {
  const supplierCard = useSupplierCards();
  return useMemo(() => products.filter(keep).map(product => stockPickTea(product, supplierCard)), [products, keep, supplierCard]);
}

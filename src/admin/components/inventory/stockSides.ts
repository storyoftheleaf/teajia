import { teawareGroupLabel } from '../../../lib/teawareKinds';
import { inventoryTeaType } from '../../../wisdom/vocabulary';
import type { Product } from '../../types';
import { DEFAULT_TEAWARE_VIEWS, DEFAULT_TEA_VIEWS } from './config';
import type { InventoryCategory } from './types';

// Tea and Wares are one table with two sides (Adrian, 2026-12-25: teaware
// "should be matching almost perfectly" the tea section). Each tea column has
// a teaware twin that stands in its place, so the columns, order and view he
// chose on one side hold when he turns to the other.

const WARE_TWIN: Record<string, string> = {
  type: 'teawareCategory', originRegion: 'material', stockGrams: 'quantityUnits', form: 'capacityMl',
};
const TEA_TWIN = Object.fromEntries(Object.entries(WARE_TWIN).map(([tea, ware]) => [ware, tea]));

/** A column key as this side writes it. */
export function columnOnSide(key: string, side: InventoryCategory): string {
  return (side === 'teaware' ? WARE_TWIN : TEA_TWIN)[key] ?? key;
}

/** The same built-in view on the other side; its All when that side has none. A saved view belongs to the side it was saved on. */
export function viewOnSide(filterType: string, side: InventoryCategory) {
  const views = side === 'teaware' ? DEFAULT_TEAWARE_VIEWS : DEFAULT_TEA_VIEWS;
  return views.find(view => view.filterType === filterType) ?? views[0];
}

export function onSide(product: Pick<Product, 'type'>, side: InventoryCategory): boolean {
  return (product.type === 'Teaware') === (side === 'teaware');
}

/** What "by type" groups under: a tea's type, or what kind of piece it is. '' when unwritten. */
export function kindGroup(product: Pick<Product, 'type' | 'teawareCategory'>): string {
  return product.type === 'Teaware' ? teawareGroupLabel(product.teawareCategory) : inventoryTeaType(product.type) || '';
}

import type { CellarItem } from '../../lib/teaChestTypes';
import { shopLeafPhoto } from '../../lib/photoPlaces';
import type { InventoryItem } from '../../types';
import type { PickTea } from './teaPick';

/** A tea of the public shop as the shared picker reads it: no price, stock or source, since it is only being chosen. */
export const shopPickTea = (item: InventoryItem, note?: string | null): PickTea => ({
  id: item.id, name: item.name, aka: item.variant, type: item.type || 'Tea', unit: item.category === 'ware' ? 'pcs' : 'g', left: null,
  year: item.year || null, chineseName: item.chineseName, origin: item.origin || null, about: item.terroir || null,
  photo: item.image || null, leaf: shopLeafPhoto(item.image, item.additionalImages), note,
});

/** A tea of someone's own Tea Chest, for them alone. */
export const chestPickTea = (item: CellarItem): PickTea => ({
  id: item.id, name: item.name, type: item.type || 'Tea', unit: 'g', left: null,
  year: item.year ? String(item.year) : null, origin: item.origin, photo: item.imageUrl, leaf: shopLeafPhoto(item.imageUrl), note: 'Your Tea Chest',
});

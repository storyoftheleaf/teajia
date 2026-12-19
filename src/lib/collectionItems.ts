import { api } from './api';

/** Take one tea out of a collection by the tea's own id (finds its line in the collection first). */
export async function removeProductFromCollection(collectionId: string, productId: string): Promise<void> {
  const detail = await api.collections.get(collectionId);
  const item = detail.items.find(i => i.product_id === productId);
  if (item) await api.collections.removeItem(collectionId, item.id);
}

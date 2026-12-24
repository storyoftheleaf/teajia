import type { Product } from '../../../types';
import { api } from '../../../../lib/api';
export type PhotoSlot = 'main' | '1' | '2';
type PhotoProduct = Pick<Product, 'imageUrl' | 'additionalImages'>;
export function firstPhotoSlot(product: PhotoProduct): PhotoSlot | null {
  if (!product.imageUrl?.trim()) return 'main';
  if (!product.additionalImages?.[0]?.trim()) return '1';
  if (!product.additionalImages?.[1]?.trim()) return '2';
  return null;
}
export function photoFieldUpdate(product: PhotoProduct, slot: PhotoSlot, url: string): { field: 'imageUrl' | 'additionalImages'; value: string | string[] } {
  if (slot === 'main') return { field: 'imageUrl', value: url };
  const images = [...(product.additionalImages || [])];
  images[Number(slot) - 1] = url;
  return { field: 'additionalImages', value: images };
}

/** The photos with one moved from `from` to `to`, the first being the main one. */
export function reorderPhotos(product: PhotoProduct, from: number, to: number): { imageUrl: string | null; additionalImages: string[] } {
  const photos = [product.imageUrl, ...(product.additionalImages || [])].filter((url): url is string => Boolean(url?.trim()));
  const [moved] = photos.splice(from, 1);
  if (moved !== undefined) photos.splice(to, 0, moved);
  return { imageUrl: photos[0] ?? null, additionalImages: photos.slice(1) };
}

/** Uploads a framed product photo under its own new name, so the old picture stays whole if saving the tea fails. */
export function uploadProductPhoto(file: File): Promise<string> {
  const extension = file.name.split('.').pop()?.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  return api.uploadImage(file, { filename: `product-photo-${crypto.randomUUID()}.${extension}` });
}

import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useCustomers } from '../../admin/hooks/useAdminData';
import { api, type ApiRequestInit } from '../../lib/api';
import { compressImage } from '../../lib/imageCompressor';
import { cropToSquareBlob } from '../../lib/cropImage';
import { faceFramePixels, findFace, loadFaceImage } from '../../lib/faceFrame';
import { prepareFacePhoto } from './facePhotoFile';
import { useSupplierKinds, type SupplierKindEntry, type SupplierList } from './supplierKinds';

/**
 * Vendor faces: one photo per vendor that Adrian can recognise them by.
 *
 * Adrian, 2026-11-23: "a lot of times maybe I don't know the vendor name or
 * the shop name, but I remember the face ... if I have to pick a vendor and
 * I'm not sure which one it is, I could select the vendors and it will show me
 * all their faces and I'll pick the one."
 *
 * The face lives on the vendor's customers row (`face_photo`, migration 0082)
 * beside the storefront and business-card photos. Where a vendor has no face
 * yet, the storefront stands in, then the business card, then the initials, so
 * every vendor still has something to look at.
 */

export interface VendorPhotoFields {
  face_photo?: string | null;
  face_photo_original?: string | null;
  storefront_photo?: string | null;
  business_card_photo?: string | null;
}

/** The picture to show for a vendor: their face, else the shop, else the card. */
export function vendorFacePhoto(vendor: VendorPhotoFields | null | undefined): string | undefined {
  if (!vendor) return undefined;
  return vendor.face_photo || vendor.storefront_photo || vendor.business_card_photo || undefined;
}

/** Two-letter initials for a vendor with no photo at all. */
export function vendorInitials(name: string | undefined): string {
  if (!name) return '·';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '·';
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  return (Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]).toUpperCase();
}

/** One vendor as the face views need it. */
export interface FaceVendor {
  id?: string;
  name: string;
  company?: string;
  chineseName?: string;
  country?: string;
  /** The vendor's code (V34, or one typed on the vendor page), said aloud in place of a name. */
  code?: string;
  /** What to show: face, storefront or business card. */
  photo?: string;
  /** True only when the photo is the vendor's own face. */
  hasFace: boolean;
  /** The whole photo the face was cut from, when it was kept. */
  original?: string;
}

export function toFaceVendor(row: VendorPhotoFields & {
  id?: string; name: string; company?: string | null; chinese_name?: string | null; country?: string | null;
  vendorCode?: string | null; vendor_code?: string | null; vendor_short_code?: string | null;
}): FaceVendor {
  return {
    id: row.id,
    name: row.name,
    company: row.company || undefined,
    chineseName: row.chinese_name || undefined,
    country: row.country || undefined,
    code: row.vendorCode || row.vendor_code || row.vendor_short_code || undefined,
    photo: vendorFacePhoto(row),
    hasFace: !!row.face_photo,
    original: row.face_photo ? row.face_photo_original || undefined : undefined,
  };
}

/** Narrow by anything Adrian might half-remember: name, shop, Chinese name, country, or the V code. */
export function filterFaceVendors(vendors: FaceVendor[], query: string): FaceVendor[] {
  const q = query.trim().toLowerCase();
  if (!q) return vendors;
  return vendors.filter(v => (v.code && v.code.toLowerCase() === q)
    || [v.name, v.company, v.chineseName, v.country].some(text => text?.toLowerCase().includes(q)));
}

/**
 * The second line under a face: the vendor's Chinese name first, since that
 * is what is on their card and shop sign (Adrian, 2026-12-15: "I don't know
 * the vendor's name by heart, but there are pictures of him or the Chinese
 * name"), then the shop when it is not just the name again, then the country.
 */
export function faceVendorLine(v: FaceVendor): string {
  const shop = v.company && v.company !== v.name ? v.company : undefined;
  return [v.chineseName, shop, v.country].filter(Boolean).join(' · ');
}

/**
 * Faces first, so the ones that can be picked by sight are together at the top;
 * then the rest. Alphabetical inside each group, so a vendor is always in the
 * same place.
 */
export function orderFaceVendors(vendors: FaceVendor[]): { withPhoto: FaceVendor[]; withoutPhoto: FaceVendor[] } {
  const byName = (a: FaceVendor, b: FaceVendor) => a.name.localeCompare(b.name);
  return {
    withPhoto: vendors.filter(v => v.photo).sort(byName),
    withoutPhoto: vendors.filter(v => !v.photo).sort(byName),
  };
}

const isVendorRow = (tags: unknown) => {
  const list = Array.isArray(tags) ? tags : typeof tags === 'string' ? tags.split(/[,[\]"]+/) : [];
  return list.some(tag => String(tag).trim().toLowerCase() === 'vendor');
};

/**
 * The shop's vendors, ready for a face grid. Shares the customers query.
 * `list` keeps only tea sellers or only teaware sellers (`supplierKinds.ts`);
 * `keep` holds the one already chosen in view whatever its list.
 */
export function useFaceVendors(options?: { enabled?: boolean; list?: SupplierList; keep?: string | null; entries?: readonly SupplierKindEntry[] }) {
  const customers = useCustomers(options);
  const kinds = useSupplierKinds({ enabled: (options?.enabled ?? true) && !!options?.list, entries: options?.entries });
  const list = options?.list;
  const keep = options?.keep;
  const vendors = useMemo(() => {
    const all = (customers.data ?? [])
      .filter(c => isVendorRow(c.tags))
      .map(c => toFaceVendor(c as unknown as Parameters<typeof toFaceVendor>[0]));
    return list ? kinds.filter(all, list, { keep }) : all;
  }, [customers.data, kinds, list, keep]);
  return { vendors, isLoading: customers.isLoading, isError: customers.isError, refetch: customers.refetch };
}

/**
 * A photo squared on its face: the biggest square the photo holds, slid so
 * the face is as central as it can be (a square photo stays whole). Used where a face is saved without the editor opening (placing a
 * batch from the tray). A photo with no face found is squared from the middle.
 */
export async function squareOnFace(file: File, size = 800): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadFaceImage(url);
    const face = await findFace(image);
    if (!face) return await compressImage(file, size, 0.75, { square: true });
    const frame = faceFramePixels(face, { width: image.naturalWidth, height: image.naturalHeight }, 1);
    return await cropToSquareBlob(url, frame, { size, quality: 0.8 });
  } catch {
    return compressImage(file, size, 0.75, { square: true });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The two photos a vendor's face is: the framed square, and the whole photo it came from. */
export interface SavedFace { face: string; original: string | null }

async function uploadJpeg(blob: Blob, filename: string, expectedAuth?: ApiRequestInit['expectedAuth']): Promise<string> {
  const url = await api.uploadImage(new File([blob], filename, { type: 'image/jpeg' }), { filename, expectedAuth });
  if (!url) throw new Error('The photo upload returned no address.');
  return url;
}

/**
 * Upload a face and save it on the vendor. The framed square is what every
 * list shows (kept small: vendor photos are often taken on a slow
 * connection); the whole photo is kept beside it, so the face can always be
 * reframed in and out again (Adrian, 2026-11-27).
 *
 * `framed` means the photo editor already framed `file`. `original` is the
 * whole photo it came from: a File to upload, a stored URL to keep, or
 * omitted when `file` itself is the whole photo.
 */
export async function saveVendorFace(
  vendorId: string, file: File | Blob, expectedAuth?: ApiRequestInit['expectedAuth'],
  options?: { framed?: boolean; original?: File | Blob | string | null },
): Promise<SavedFace> {
  const readable = options?.framed ? file : await prepareFacePhoto(file as File);
  const whole = options?.original === undefined ? (options?.framed ? null : readable) : options.original;
  const squared = options?.framed ? file : await squareOnFace(readable as File);
  const face = await uploadJpeg(squared, 'vendor-face.jpg', expectedAuth);
  let original: string | null = null;
  if (typeof whole === 'string') original = whole;
  else if (whole) {
    const photo = whole instanceof File ? await prepareFacePhoto(whole) : new File([whole], 'original.jpg', { type: whole.type || 'image/jpeg' });
    original = await uploadJpeg(await compressImage(photo, 2400, 0.85), 'vendor-face-original.jpg', expectedAuth);
  }
  await api.customers.update(vendorId, { face_photo: face, face_photo_original: original }, expectedAuth);
  return { face, original };
}

/** After a face is saved: every list and profile that shows the vendor refreshes. */
export function useRefreshVendorFaces() {
  const queryClient = useQueryClient();
  return (vendorId?: string) => {
    void queryClient.invalidateQueries({ queryKey: ['customers'] });
    if (vendorId) void queryClient.invalidateQueries({ queryKey: ['vendor', vendorId] });
  };
}

/**
 * Placing faces (Adrian, 2026-11-25): "I'm going to upload a bunch of pictures
 * ... let's play a drag and drop game where I see them all on one page and I
 * drag one into another." The photos arrive already squared with the face in
 * the middle; Adrian drops the whole batch onto the Faces view, then drags (or
 * taps) each one onto its vendor.
 */
export interface LooseFace {
  key: string;
  file: File;
  /** Object URL for the preview; revoked when the face is placed or removed. */
  preview: string;
}

/** The words in a photo's file name, so "hazel-wen-weeee36.jpg" reads "hazel wen weeee36". */
export function fileNameWords(fileName: string): string[] {
  return fileName
    .replace(/\.[a-z0-9]+$/i, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * The vendor a photo's file name points to, when it names exactly one: every
 * word of the vendor's name (or their Chinese name) appears in the file name.
 * Only a hint, shown as a ring on that vendor; Adrian still makes the match.
 */
export function suggestVendorForFile(fileName: string, vendors: FaceVendor[]): FaceVendor | undefined {
  const words = fileNameWords(fileName);
  if (words.length === 0) return undefined;
  const joined = words.join(' ');
  const named = vendors.filter(v => {
    if (v.chineseName && joined.includes(v.chineseName.toLowerCase())) return true;
    const nameWords = fileNameWords(v.name);
    return nameWords.length > 0 && nameWords.every(w => words.includes(w));
  });
  return named.length === 1 ? named[0] : undefined;
}

/** Put a face back the way it was (an undo), or clear it when there was none. */
export async function restoreVendorFace(
  vendorId: string, previous: string | null, expectedAuth?: ApiRequestInit['expectedAuth'], previousOriginal: string | null = null,
): Promise<void> {
  await api.customers.update(vendorId, { face_photo: previous, face_photo_original: previous ? previousOriginal : null }, expectedAuth);
}

/** Take a vendor's face off (both photos); the shop photo or initials show again. */
export async function removeVendorFace(vendorId: string, expectedAuth?: ApiRequestInit['expectedAuth']): Promise<void> {
  await api.customers.update(vendorId, { face_photo: null, face_photo_original: null }, expectedAuth);
}

/**
 * A tea's link-preview card: the picture a chat app shows under a pasted
 * teajia.com/shop/product/... link. It is the card Adrian picked for Share
 * (the leaf photo with the page's framed name, 2026-12-20), drawn wide.
 *
 * Read by the edge function (to name the card in og:image) and by the script
 * that draws the cards (scripts/tea-share-cards.mjs), so both agree on one
 * answer. The card's file name carries a fingerprint of what is drawn on it,
 * so a tea whose name, year or photo changes simply has no card under its new
 * name until the next drawing, and keeps its photo meanwhile.
 *
 * Adrian, 2026-12-23: "The most important thing is that they click on it and
 * it takes them there"; Share sends the link alone and the card rides on it.
 */
import { hasOwnGivenName } from '../shared/catalog/teaIdentity';

/** Bump to redraw every card (a change to the drawing itself). */
export const TEA_CARD_VERSION = 1;

/** The public product fields a card is drawn from. */
export interface TeaCardSource {
  id?: string;
  type?: string | null;
  given_name?: string | null;
  product_name?: string | null;
  chinese_name?: string | null;
  year?: string | number | null;
  image_url?: string | null;
  additional_images?: readonly string[] | null;
}

export interface TeaCardInputs {
  title: string;
  image: string;
  plate: { kind?: string; pinyin?: string; chinese?: string; year?: string };
}

/** The leaf photo when the tea has one (a file named …leaf…), else its first photo. Same rule as shopLeafPhoto. */
function leafPhoto(image?: string | null, more?: readonly string[] | null): string | undefined {
  const photos = [image, ...(more ?? [])].filter((url): url is string => Boolean(url));
  return photos.find(url => /(^|[-_/.])leaf([-_.]|$)/i.test(url.split('?')[0].split('/').pop() ?? '')) ?? photos[0];
}

export function teaCardInputs(p: TeaCardSource): TeaCardInputs | null {
  const given = (p.given_name ?? '').trim();
  const product = (p.product_name ?? '').trim();
  const title = hasOwnGivenName(given, product) ? given : product;
  const image = leafPhoto(p.image_url, p.additional_images);
  // The card is there to show the tea; a tea with no photo keeps the site's picture.
  if (!title || !image) return null;
  const year = p.year == null || p.year === '' ? undefined : String(p.year);
  return {
    title,
    image,
    plate: {
      kind: p.type?.trim() || undefined,
      pinyin: product && product !== title ? product : undefined,
      chinese: p.chinese_name?.trim() || undefined,
      year,
    },
  };
}

/** FNV-1a, 32 bits: the same answer in Node, the browser and the edge. */
function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Where the card is kept in the media bucket, served at /api/media/<key>. */
export function teaCardKey(id: string, inputs: TeaCardInputs): string {
  return `share-cards/tea/${id}-${fingerprint(JSON.stringify([TEA_CARD_VERSION, inputs]))}.jpg`;
}

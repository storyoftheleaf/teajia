/**
 * The small copy of a shop photo, for a shop row, a square or the little
 * photos on a tea's page: 640 px, so it stays sharp on a 2x screen at up to
 * 320 CSS px. The copies are made by scripts/shop-photo-small.py; a photo
 * kept anywhere else is returned as it is.
 */
export function smallShopPhoto(url: string): string {
  return url.replace(/^\/photos\/shop-teas\/([^/?]+\.webp)(?=$|\?)/, '/photos/shop-teas/640/$1');
}

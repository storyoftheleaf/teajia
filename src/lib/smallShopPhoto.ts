/**
 * The small copy of a shop photo, for a place that shows it at up to about 240 px
 * (a shop row, a square, the little photos on a tea's page). The copies are made
 * by scripts/shop-photo-small.py; a photo kept anywhere else is returned as it is.
 */
export function smallShopPhoto(url: string): string {
  return url.replace(/^\/photos\/shop-teas\/([^/?]+\.webp)(?=$|\?)/, '/photos/shop-teas/480/$1');
}

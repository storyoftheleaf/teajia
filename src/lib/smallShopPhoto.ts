/**
 * The small copies of the site's own photos, made by scripts/shop-photo-small.py
 * in a folder named for their longest side (a tea space's for their width, as
 * its `srcSet` names them). A photo kept anywhere else is returned as it is.
 *
 * 640 px is for a shop row, a square or the little photos on a tea's page, so
 * it stays sharp on a 2x screen at up to 320 CSS px.
 */
export function smallShopPhoto(url: string): string {
  return url.replace(/^\/photos\/shop-teas\/([^/?]+\.webp)(?=$|\?)/, '/photos/shop-teas/640/$1');
}

/** 240 px, for a thumbnail or a disc on the Wisdom map: a tea's photo or a type's dry leaf. */
export function tinyPhoto(url: string): string {
  return url
    .replace(/^\/photos\/shop-teas\/(?:640\/)?([^/?]+\.webp)(?=$|\?)/, '/photos/shop-teas/240/$1')
    .replace(/^\/photos\/pour-leaves\/([^/?]+\.jpg)(?=$|\?)/, '/photos/pour-leaves/240/$1');
}

/** A tea space photo's `srcSet`, for a plate or a square that shows it whole; undefined where no copies are kept. */
export function spacePhotoSet(url: string): string | undefined {
  const name = /^\/photos\/tea-spaces\/([^/?]+(?<!-sm)\.webp)$/.exec(url)?.[1];
  return name && `/photos/tea-spaces/640/${name} 640w, /photos/tea-spaces/1000/${name} 1000w, ${url} 1600w`;
}

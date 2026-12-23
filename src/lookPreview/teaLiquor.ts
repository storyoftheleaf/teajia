/** The teas whose cup has been photographed, and the dark shade of that brew their name plaque takes (looks.css). */
const BREWS: Record<string, string> = {
  'jilong-kan-dancong': 'amber',
  'da-ye-qing-loose-1970s': 'russet',
  'gong-ting-puer-1970s': 'umber',
};
export function teaLiquor(images: string[]): string | undefined {
  const cup = images.map(url => url.match(/\/shop-teas\/(.+)-cup\.webp/)?.[1]).find(key => key && BREWS[key]);
  return cup && BREWS[cup];
}

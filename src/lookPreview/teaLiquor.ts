/** The teas whose cup has been photographed: the cup cut out along its rim, and the colour its page takes (looks.css). */
const CUPS: Record<string, string> = {
  'jilong-kan-dancong': 'amber',
  'da-ye-qing-loose-1970s': 'russet',
  'gong-ting-puer-1970s': 'umber',
};
export function teaLiquor(images: string[]): { photo: string; cutout: string; colour: string } | null {
  for (const photo of images) {
    const key = photo.match(/\/shop-teas\/(.+)-cup\.webp/)?.[1];
    if (key && CUPS[key]) return { photo, cutout: `/photos/shop-teas/cups/${key}.webp`, colour: CUPS[key] };
  }
  return null;
}

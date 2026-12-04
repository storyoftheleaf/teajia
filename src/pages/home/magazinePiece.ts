/**
 * The site's featured article: Porcelain and Tea, the one finished piece
 * (Adrian, 2026-12-04: "it's the only article that's done. Please put it
 * everywhere."). The home page's "From the magazine" plate shows it, and the
 * site search finds it. It replaces the 2026-12-02 rule that the plate follows
 * the newest story published from Manage, which put an old sample story on the
 * home page in its place.
 */
export interface MagazinePiece {
  /** The story-content slug whose published portrait may replace the photograph. */
  slug: string;
  to: string;
  title: string;
  dek: string;
}

export const PORCELAIN_PIECE: MagazinePiece = {
  slug: 'porcelain-and-tea',
  to: '/read/porcelain-and-tea',
  title: 'Porcelain and Tea',
  dek: 'When we repair objects, we are also repairing ourselves.',
};

/** A tile in a basket, chosen or not: the calm gold laid over the tile, no gold line under it (Adrian, 2026-12-23). */
export const tileFill = (on: boolean) => (on
  ? 'bg-tea-surface bg-[linear-gradient(var(--tea-gold-calm),var(--tea-gold-calm))] text-tea-text'
  : 'bg-tea-surface text-tea-text-sec hover:text-tea-text');

import type { Currency } from '../../admin/types';

// Yuan is written ¥, as everywhere else in Curate; Yen is the one that keeps
// its JP prefix so the two stay apart.
export const CURRENCY_LABELS: Record<Currency, string> = {
  NT: 'NT$',
  USD: '$',
  Yuan: '¥',
  MYR: 'RM',
  IDR: 'Rp',
  JPY: 'JP¥',
  HKD: 'HK$',
  AUD: 'A$',
  UNK: '?',
};

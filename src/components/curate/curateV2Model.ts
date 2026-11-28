/**
 * Curate's tea logic, kept out of the components so it can be asked directly:
 * how a price reads the way the vendor quoted it, and the fast tasting.
 *
 * The fast tasting writes ONLY into the full tasting's own fields and ids
 * (src/data/teajia-tasting-taxonomy.json, and TastingData's `cleanliness` and
 * `quality`), so a fast tasting is the first layer of a full one and the two can
 * never disagree. Nothing here invents a term.
 */
import type { TastingData } from '../../types';
import { currencyInText } from '../../lib/currency';
import type { Currency } from '../../admin/types';
import type { TeaCompassEntry } from './types';

// ── Tasting ──────────────────────────────────────────────────────────────

export function hasTasting(t: TastingData | undefined): boolean {
  if (!t) return false;
  return t.quality != null
    || !!t.cleanliness
    || (t.flavor?.length ?? 0) > 0
    || (t.body?.length ?? 0) > 0
    || (t.finish?.length ?? 0) > 0
    || (t.feeling?.length ?? 0) > 0;
}

/**
 * A vendor's stock code at the front of a tea's name ("LKY-PE8 Top Aged
 * Yunnan Pu Erh", "XWT-LB1 Organic Liu Bao") is bookkeeping, not the tea's
 * name. Lists show the name alone; the code lives inside, on the tea's own
 * screen. The stored name is never changed, so search still finds "PE8".
 * A code is letters, a hyphen, then letters and at least one digit, so a
 * name that merely starts with a hyphenated word is left whole.
 */
const STOCK_CODE = /^([A-Z]{2,6}-[A-Z]*\d[A-Z0-9]*)\s+(\S.*)$/;
export function splitStockCode(name: string | null | undefined): { code: string | null; name: string } {
  const raw = (name ?? '').trim();
  const m = raw.match(STOCK_CODE);
  return m ? { code: m[1], name: m[2] } : { code: null, name: raw };
}
/** The name as a list shows it: without a leading stock code. */
export function listName(name: string | null | undefined): string {
  return splitStockCode(name).name;
}

// ── Price, the way the vendor said it ────────────────────────────────────

const PIECE_FORMS = ['Cake', 'Brick', 'Tuo'];

/**
 * What one piece weighs, only when someone recorded its weight. A form's usual
 * weight is not purchase evidence and must not become stock on arrival.
 */
export function pieceWeightGrams(entry: Pick<TeaCompassEntry, 'form' | 'pricePerUnitGrams' | 'packSizeGrams'>): number | null {
  if (!entry.form || !PIECE_FORMS.includes(entry.form)) return null;
  if (entry.packSizeGrams && entry.packSizeGrams > 0) return entry.packSizeGrams;
  if (entry.pricePerUnitGrams && entry.pricePerUnitGrams > 0) return entry.pricePerUnitGrams;
  return null;
}

/**
 * The money to show beside a tea's price, which for a tea with no price yet and
 * no currency ever picked is not the stored one.
 *
 * Every entry carries a `priceCurrency`, but for one that came back from the
 * shop with no price the stored value is a stamp, not an answer: the sync stamps
 * 'NT' on a missing currency, and `touchedFields` (how this store tells a choice
 * from an inherited default) does not travel. Showing that 'NT' meant a yuan
 * price typed without noticing was stored as Taiwan dollars. So until a price
 * exists or the currency has been picked, the money shown is the open table's,
 * else Yuan (Adrian's rule, 2026-09-07: unstated currency means yuan). Once a
 * price is on the tea, or the currency was picked, the stored value is the
 * answer. `currencyForNewPrice` is the half that stores it, and only when a
 * price is typed.
 */
export function shownCurrency(
  entry: Pick<TeaCompassEntry, 'priceAmount' | 'priceCurrency' | 'touchedFields'>,
  tableCurrency?: Currency | null,
): Currency {
  if (entry.touchedFields?.includes('priceCurrency')) return entry.priceCurrency;
  if (entry.priceAmount != null) return entry.priceCurrency;
  return tableCurrency || 'Yuan';
}

/** The currency to write together with a price typed onto a tea that has none: the one shown beside it. */
export function currencyForNewPrice(
  entry: Pick<TeaCompassEntry, 'priceAmount' | 'priceCurrency' | 'touchedFields'>,
  tableCurrency?: Currency | null,
): Currency | undefined {
  if (entry.priceAmount != null || entry.touchedFields?.includes('priceCurrency')) return undefined;
  return shownCurrency(entry, tableCurrency);
}

// ── Fast tasting ─────────────────────────────────────────────────────────

export type FastQuestion = 'score' | 'clean' | 'drying' | 'weight' | 'flavour' | 'stays';

export interface FastOption { id: string; label: string }

/** Each question's answers, in the full tasting's own ids. */
export const FAST_TASTING: ReadonlyArray<{ q: FastQuestion; label: string; from: string; multi?: boolean; options: FastOption[] }> = [
  { q: 'score', label: 'How good', from: 'score', options: Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1), label: String(i + 1) })) },
  { q: 'clean', label: 'How clean', from: 'movement', options: [
    { id: 'clean', label: 'Clean' }, { id: 'some-edge', label: 'Slight edge' }, { id: 'rough', label: 'Rough' },
  ] },
  { q: 'drying', label: 'How drying', from: 'sensation', options: [
    { id: 'none', label: 'None' }, { id: 'finish-dry', label: 'A little' }, { id: 'dry', label: 'Astringent' },
  ] },
  { q: 'weight', label: 'How full', from: 'sensation', options: [
    { id: 'light', label: 'Light' }, { id: 'medium', label: 'Medium' }, { id: 'full', label: 'Full' },
  ] },
  { q: 'flavour', label: 'Tastes of', from: 'flavour', multi: true, options: [
    { id: 'sweet', label: 'Sweet' }, { id: 'floral', label: 'Floral' }, { id: 'fruity', label: 'Fruity' }, { id: 'woody', label: 'Woody' },
    { id: 'earthy', label: 'Earthy' }, { id: 'roasted', label: 'Roasted' }, { id: 'mineral', label: 'Mineral' },
  ] },
  { q: 'stays', label: 'Stays', from: 'movement', options: [
    { id: 'finish-short', label: 'Short' }, { id: 'finish-medium', label: 'Medium' }, { id: 'finish-long', label: 'Long' }, { id: 'lingering', label: 'Lingers' },
  ] },
];

const WEIGHT_IDS = ['light', 'medium', 'full'];
const STAY_IDS = ['finish-short', 'finish-medium', 'finish-long', 'lingering'];

/** The fast tasting's current answers, read from a full tasting. */
export function readFast(t: TastingData | undefined): Record<FastQuestion, string[]> {
  const body = t?.body ?? [];
  const finish = t?.finish ?? [];
  const drying = body.includes('dry') ? ['dry'] : finish.includes('finish-dry') ? ['finish-dry'] : [];
  return {
    score: t?.quality != null ? [String(t.quality)] : [],
    clean: t?.cleanliness ? [t.cleanliness] : [],
    drying,
    weight: body.filter((id) => WEIGHT_IDS.includes(id)).slice(0, 1),
    flavour: (t?.flavor ?? []).filter((id) => FAST_TASTING[4].options.some((o) => o.id === id)),
    stays: finish.filter((id) => STAY_IDS.includes(id)).slice(0, 1),
  };
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
const without = (list: string[] | undefined, ids: string[]) => (list ?? []).filter((x) => !ids.includes(x));

/**
 * One tap on one answer. Single-answer questions switch to the tapped answer,
 * or clear it when it is tapped again. Everything else in the tasting (notes,
 * the deeper terms from a full tasting) is left exactly as it was.
 */
export function applyFast(t: TastingData | undefined, q: FastQuestion, id: string): TastingData {
  const next: TastingData = { ...(t ?? {}) };
  const current = readFast(t)[q];
  const clearing = current.includes(id);
  switch (q) {
    case 'score':
      if (clearing) delete next.quality; else next.quality = Number(id);
      break;
    case 'clean':
      if (clearing) delete next.cleanliness; else next.cleanliness = id;
      break;
    case 'drying': {
      const body = without(next.body, ['dry']);
      const finish = without(next.finish, ['finish-dry']);
      if (!clearing && id === 'dry') body.push('dry');
      if (!clearing && id === 'finish-dry') finish.push('finish-dry');
      next.body = body;
      next.finish = finish;
      break;
    }
    case 'weight': {
      const body = without(next.body, WEIGHT_IDS);
      if (!clearing) body.push(id);
      next.body = body;
      break;
    }
    case 'flavour':
      next.flavor = toggle(next.flavor ?? [], id);
      break;
    case 'stays': {
      const finish = without(next.finish, STAY_IDS);
      if (!clearing) finish.push(id);
      next.finish = finish;
      break;
    }
  }
  return next;
}

/** One line for a row: "8 · Clean · Full · Sweet · Long". */
export function tastingLine(t: TastingData | undefined): string {
  if (!t) return '';
  const a = readFast(t);
  const label = (q: FastQuestion, id: string) => FAST_TASTING.find((x) => x.q === q)?.options.find((o) => o.id === id)?.label ?? '';
  const parts: string[] = [];
  if (a.score[0]) parts.push(a.score[0]);
  if (a.clean[0]) parts.push(label('clean', a.clean[0]));
  if (a.weight[0]) parts.push(label('weight', a.weight[0]));
  for (const f of a.flavour.slice(0, 2)) parts.push(label('flavour', f));
  if (a.stays[0]) parts.push(label('stays', a.stays[0]));
  return parts.join(' · ');
}

// ── A price inside the name line ─────────────────────────────────────────

export interface LinePrice {
  amount: number;
  /** The shop's currency key, when the line said which money. Read by the
   *  shop's one currency reader (src/lib/currency.ts); a bare $ says nothing. */
  currency?: string;
  /** What the price is for, the way the vendor said it. */
  unit?: 'jin' | 'liang' | 'g' | '100g' | 'cake' | 'brick' | 'tuo';
  /** "per 150g": the grams the price is for, when the line said a number. */
  grams?: number;
  /** The line with the price taken out. */
  rest: string;
}

const UNIT_WORDS: Array<[RegExp, LinePrice['unit']]> = [
  [/^(?:jin|斤)$/i, 'jin'],
  [/^(?:liang|两)$/i, 'liang'],
  [/^(?:100\s?g|100\s?grams?)$/i, '100g'],
  [/^(?:g|gram|grams|克)$/i, 'g'],
  [/^(?:cake|cakes|bing|饼)$/i, 'cake'],
  [/^(?:brick|bricks|砖)$/i, 'brick'],
  [/^(?:tuo|沱)$/i, 'tuo'],
];

/**
 * Reads "¥450/cake", "380 a jin", "NT$1800 per 150g" out of a typed or spoken
 * line. A number counts as a price only when it carries a currency mark or a
 * unit, so a year ("2018") or a count in a name is never read as one.
 */
export function readLinePrice(line: string): LinePrice | null {
  const re = /(nt\$|hk\$|cn¥|¥|￥|\$|rmb|cny|usd|ntd|nt|hkd)?\s?(\d[\d,]*(?:\.\d+)?)\s?(元|块|yuan|rmb)?\s*(?:\/|per|a|each|for|一)?\s*(\d+\s?g(?:rams?)?|jin|斤|liang|两|grams?|g|克|cakes?|bing|饼|bricks?|砖|tuo|沱)?(?![\w])/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const [whole, pre, num, post, unitWord] = m;
    if (!pre && !post && !unitWord) continue;
    const amount = Number(num.replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const mark = (pre || post || '').trim();
    const currency = mark ? currencyInText(mark) ?? undefined : undefined;
    const gramsMatch = unitWord ? /^(\d+)\s?g/i.exec(unitWord.trim()) : null;
    const grams = gramsMatch ? Number(gramsMatch[1]) : undefined;
    const unit = gramsMatch ? undefined : unitWord ? UNIT_WORDS.find(([r]) => r.test(unitWord.trim()))?.[1] : undefined;
    if (!currency && !unit && !grams) continue;
    const rest = (line.slice(0, m.index) + ' ' + line.slice(m.index + whole.length)).replace(/\s{2,}/g, ' ').trim();
    return { amount, currency, unit, grams, rest };
  }
  return null;
}

/** The entry fields a line price writes, in the shapes Curate already uses. */
export function linePriceFields(p: LinePrice): { priceAmount: number; priceCurrency?: Currency; pricePerUnitGrams?: number; form?: 'Cake' | 'Brick' | 'Tuo' } {
  const out: ReturnType<typeof linePriceFields> = { priceAmount: p.amount };
  if (p.currency) out.priceCurrency = p.currency as Currency;
  if (p.grams) out.pricePerUnitGrams = p.grams;
  switch (p.unit) {
    case 'jin': out.pricePerUnitGrams = 500; break;
    case 'liang': out.pricePerUnitGrams = 50; break;
    case '100g': out.pricePerUnitGrams = 100; break;
    case 'g': out.pricePerUnitGrams = 1; break;
    case 'cake': out.form = 'Cake'; break;
    case 'brick': out.form = 'Brick'; break;
    case 'tuo': out.form = 'Tuo'; break;
  }
  return out;
}

// ── An order line's price ────────────────────────────────────────────────

/**
 * The price an order line multiplies by its amount. A loose tea's price is
 * quoted for `pricePerUnitGrams` grams (¥120 for 100 g), so the line needs the
 * price of ONE gram; the line used to take the whole quote and multiply it by
 * grams, so 250 g at ¥120 per 100 g came out at ¥30,000 instead of ¥300.
 * A cake, a brick, a tuo or a piece of teaware is priced per piece as quoted.
 */
export function orderLinePrice(entry: Pick<TeaCompassEntry, 'priceAmount' | 'pricePerUnitGrams' | 'form' | 'category'>): { pricePerUnit: number; priceIsPerGram: boolean } {
  const amount = entry.priceAmount ?? 0;
  const pieces = entry.category === 'teaware' || (!!entry.form && PIECE_FORMS.includes(entry.form));
  if (pieces || !entry.pricePerUnitGrams || entry.pricePerUnitGrams <= 0) {
    return { pricePerUnit: amount, priceIsPerGram: false };
  }
  return { pricePerUnit: amount / entry.pricePerUnitGrams, priceIsPerGram: true };
}

/**
 * What a package photo tells the shop, and how it goes onto a tea.
 *
 * Every place that reads a label (the capture forms, a tea's details, the
 * Library card and Stock's sample cards) reads the answer with
 * `parseExtractResult` and writes it with `labelScanPatch`, so a word read in
 * one place is never dropped in another.
 */
import type { TeaCompassEntry } from '../components/TeaCompass/types';
import { canonicalCurrency, currencyInText, moneyMark } from './currency';
import { countryForRegion } from '../wisdom/regions';
import { labelScanNotes } from './labelScanNotes';
import { enteredCostCell } from '../admin/productUpdatePayload';

export interface ExtractedTeaData {
  name?: string;
  chineseName?: string;
  type?: string;
  form?: string;
  year?: number;
  season?: string;
  region?: string;
  price?: number;
  /** The money the label's price is in, as the shop's key (Yuan, NT, HKD…). */
  currency?: string;
  grams?: number;
  extraNotes?: string;
}

export function parseExtractResult(r: Record<string, any>): ExtractedTeaData {
  const data: ExtractedTeaData = {};
  if (r.name || r.givenName || r.given_name) data.name = r.name || r.givenName || r.given_name;
  if (r.chineseName || r.chinese_name) data.chineseName = r.chineseName || r.chinese_name;
  if (r.type || r.productType || r.product_type) data.type = r.type || r.productType || r.product_type;
  if (r.form) data.form = r.form;
  if (r.year) data.year = typeof r.year === 'number' ? r.year : parseInt(r.year, 10) || undefined;
  if (r.season) data.season = r.season;
  // Region first, falling back to country when no specific region is on the label.
  if (r.region || r.originRegion || r.origin_region || r.originCountry || r.origin_country)
    data.region = r.region || r.originRegion || r.origin_region || r.originCountry || r.origin_country;
  // Price: the worker/Gemini contract returns `costAmount`; earlier keys kept for compat.
  // Guard against 0: the model emits 0 when no price is visible, which must not auto-fill.
  const priceRaw = r.price ?? r.priceAmount ?? r.price_amount ?? r.costAmount ?? r.cost_amount;
  // "1,200" is twelve hundred: read through the shop's one cost-cell reader.
  const price = enteredCostCell(priceRaw);
  if (price) data.price = price;
  // The reader returns the currency it saw; it used to be thrown away, so a
  // Taiwan tag's NT$ price was stored under the default yuan, about 4.5 times
  // too high once the shop converted it. Read through the shop's one map.
  const currencyRaw = r.costCurrency ?? r.cost_currency ?? r.currency ?? r.priceCurrency;
  if (data.price != null && currencyRaw) {
    const key = canonicalCurrency(String(currencyRaw)) ?? currencyInText(String(currencyRaw));
    if (key && key !== 'UNK') data.currency = key;
  }
  // Grams: the worker/Gemini contract returns `quantityPurchased` (always grams).
  const gramsRaw = r.grams ?? r.weight ?? r.quantityPurchased ?? r.quantity_purchased;
  if (gramsRaw !== undefined && gramsRaw !== null && gramsRaw !== '' && gramsRaw !== 0) {
    data.grams = typeof gramsRaw === 'number' ? gramsRaw : parseFloat(gramsRaw) || undefined;
  }
  const notes = labelScanNotes(r);
  if (notes) data.extraNotes = notes;
  return data;
}

/** Adds the country a region sits in, only when the tea has none yet. */
export function fillOriginCountry(region: string | undefined, currentCountry: string | undefined, updates: Record<string, unknown>): void {
  if (!region || currentCountry) return;
  const country = countryForRegion(region);
  if (country) updates.originCountry = country;
}

/** Fields a person has already chosen by hand on the form, even if to leave them empty. */
type ChosenField = 'type' | 'form' | 'year' | 'season' | 'region';

/**
 * The label's words for a tea's EMPTY fields only: what a person wrote is never
 * replaced. `read` is what was filled, in words, for the line that says so.
 * A price is filled only with the money it is in; one without goes to the notes.
 */
export function labelScanPatch(
  entry: TeaCompassEntry, data: ExtractedTeaData, chosen: { has: (field: ChosenField) => boolean } = new Set<ChosenField>(),
): { patch: Partial<TeaCompassEntry>; read: string[] } {
  const patch: Partial<TeaCompassEntry> = {};
  const read: string[] = [];
  const notes = [entry.notes?.trim()];
  const fill = <K extends keyof TeaCompassEntry>(key: K, value: unknown, field?: ChosenField) => {
    if (value == null || value === '' || entry[key] || (field && chosen.has(field))) return;
    patch[key] = value as TeaCompassEntry[K];
    read.push(String(value));
  };
  fill('chineseName', data.chineseName);
  fill('name', data.name);
  fill('type', data.type, 'type');
  fill('form', data.form, 'form');
  fill('year', data.year, 'year');
  fill('season', data.season, 'season');
  fill('originRegion', data.region, 'region');
  fillOriginCountry(patch.originRegion, entry.originCountry, patch as Record<string, unknown>);
  // A typed 0 is a free tea, not an empty field.
  if (data.price != null && entry.priceAmount == null) {
    // The label said which money; it beats a currency nobody chose.
    const currencyChosen = (entry.touchedFields ?? []).includes('priceCurrency');
    if (data.currency && (!currencyChosen || entry.priceCurrency === data.currency)) {
      patch.priceAmount = data.price;
      patch.priceCurrency = data.currency as TeaCompassEntry['priceCurrency'];
      read.push(`${moneyMark(data.currency)}${data.price}`);
    } else {
      const line = `Price on the package: ${data.price}${data.currency ? ` ${data.currency}` : ''}`;
      if (!entry.notes?.includes(line)) notes.push(line);
    }
  }
  if (data.grams != null && !entry.pricePerUnitGrams) {
    patch.pricePerUnitGrams = data.grams;
    read.push(`${data.grams} g`);
  }
  if (data.extraNotes && !entry.notes?.includes(data.extraNotes)) notes.push(data.extraNotes);
  const written = notes.filter(Boolean).join('\n');
  if (written !== (entry.notes?.trim() ?? '')) patch.notes = written;
  return { patch, read };
}

import { teawareKindId } from '../lib/teawareKinds';
import type { InventoryItem } from '../types';
import { matchKey } from './matchKey';
import { YIXING_CLAYS, yixingClayNamed, type YixingClay } from './yixingClays';

interface ClayReference {
  labels: string[];
  text: string;
  source: { name: string; href: string };
}

const regionalReferences: ClayReference[] = [
  { labels: ['Jianshui purple clay', 'Jianshui purple pottery', '建水紫陶'],
    text: 'In Wanyao village in Yunnan, the purple color of the local clay gave Jianshui pottery its name, zitao. Potters carve the damp body, fill the cuts with clay, and polish the fired surface without a glaze.',
    source: { name: 'Jianshui pottery in the national heritage register', href: 'https://www.ihchina.cn/project_details/14458/' } },
  { labels: ['Chaozhou clay'],
    text: 'In Fengxi, a pottery district of Chaozhou in Guangdong, potters prepare a local iron-rich red clay and pull it into shape on a turning wheel. Their small gongfu teapots are one expression of the region’s clay craft.',
    source: { name: 'Fengxi pottery in the national heritage register', href: 'https://www.ihchina.cn/art/detail/id/14467.html' } },
];

/** What Stock offers as a clay: the Yixing clays it names, Yixing itself, then the other regions. */
export const TEAWARE_CLAY_CHOICES = [
  ...YIXING_CLAYS.flatMap(clay => clay.stockName ?? []), 'Yixing clay', ...regionalReferences.map(reference => reference.labels[0]),
];

const regional = (label: string) => regionalReferences.find(ref => ref.labels.some(alias => matchKey(alias) === matchKey(label)));

/** A record's written words, or '' where it only says they are not known. */
export const known = (value: string | null | undefined) => {
  const text = typeof value === 'string' ? value.trim() : '';
  return /^(?:unknown|n\/a|not recorded)$/i.test(text) ? '' : text;
};
const POSSIBLY = /^possibly\s+/i;
const YIXING_ITSELF = /^(?:yixing(?: clay| zisha)?|宜[兴興]紫砂)$/i;
const isYixingName = (label: string) => /^yixing\b/i.test(label) || YIXING_ITSELF.test(label);

export function canonicalYixingClay(value: string): string | undefined {
  return yixingClayNamed(value.trim().replace(POSSIBLY, ''))?.stockName;
}

/** What a teapot's own record says of its Yixing clay, for the wheel on its page. */
export interface YixingTeapotClay {
  /** The clay its record names. Only this lights the wheel. */
  clay?: YixingClay;
  /** "Possibly Zhuni" in its record: said in words, never lit. */
  possibly?: YixingClay;
  /** A clay its record names that is not among the known ones. */
  otherName?: string;
  history?: string;
}

export function yixingTeapotClay(item: Pick<InventoryItem, 'material' | 'teawareDetails' | 'subcategory'>): YixingTeapotClay | undefined {
  const details = item.teawareDetails;
  const material = known(item.material);
  const recorded = known(details?.clay_type);
  const label = recorded || material;
  // The wheel is a teapot's: a Yixing cup or caddy keeps the plain clay words. No kind written counts as a teapot.
  const kind = teawareKindId(item.subcategory);
  if (kind && !/pot$/i.test(kind)) return undefined;
  if (details?.is_yixing === false || regional(label)) return undefined;
  if (details?.is_yixing !== true && !isYixingName(material) && !isYixingName(recorded)) return undefined;
  const history = known(details?.clay_history) || undefined;
  const clay = yixingClayNamed(label.replace(POSSIBLY, ''));
  if (clay) return POSSIBLY.test(label) ? { possibly: clay, history } : { clay, history };
  return { otherName: recorded && !YIXING_ITSELF.test(recorded) ? recorded : undefined, history };
}

/** The clay of a piece from another clay region. Yixing teapots have the wheel instead. */
export function stockClayReading(item: Pick<InventoryItem, 'material' | 'teawareDetails' | 'subcategory'>) {
  if (yixingTeapotClay(item)) return undefined;
  const recorded = known(item.teawareDetails?.clay_type);
  const label = recorded || item.material?.trim() || '';
  const reference = regional(label);
  const history = known(item.teawareDetails?.clay_history);
  const identification = 'Teajia lists the clay as ' + label + '.';
  if (history && (recorded || reference)) return { label: 'Clay', paragraphs: [identification, history] };
  if (reference) return { label: 'Clay', paragraphs: [identification + ' ' + reference.text], links: [reference.source] };
  return undefined;
}

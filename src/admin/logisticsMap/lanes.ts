// The lane notes in data/logistics/lanes/*.md, one file per lane (goods leaving
// one country for another), read by the logistics map. The block between the
// two --- lines holds one key per line; the rest is the note, shown as
// markdown when the lane is opened. How to write one: data/logistics/README.md.

export type LaneStatus = 'running' | 'possible' | 'unknown';
export type GoodsAnswer = 'yes' | 'maybe' | 'hard' | 'unknown';
export type WayKind = 'post' | 'courier' | 'forwarder' | 'warehouse' | 'carry' | 'hand';

/** One way to send along a lane: the official post, a courier, a forwarder, a fulfilment warehouse. */
export interface LaneWay {
  kind: WayKind; name: string; cost: string | null; days: string | null; min: string | null; challenge: string | null;
  /** How to reach them: a web address, email or phone. */
  contact: string | null;
  /** When the cost and contact were last checked, and by what (a quote, a listing). */
  checked: string | null;
}

/** The key part a way is known by in the shop's fills (`way:<lane>:<slug>:story`). */
export function waySlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'way';
}

export interface Lane {
  id: string; from: string; to: string;
  /** Map places the lane is drawn between. */
  a: string | null; b: string;
  /** Shop routes from places in this country to b belong to this lane. */
  fromCountry: string | null;
  covers: string[];
  status: LaneStatus;
  tea: GoodsAnswer; teaware: GoodsAnswer;
  carrier: string | null; allIn: string | null; days: string | null; cost: string | null;
  duty: string | null; paperwork: string | null; next: string | null;
  /** Smallest order worth sending along this lane, in plain words (e.g. A$150 an order). */
  minOrder: string | null;
  ways: LaneWay[];
  note: string;
}

const STATUSES: LaneStatus[] = ['running', 'possible', 'unknown'];
const ANSWERS: GoodsAnswer[] = ['yes', 'maybe', 'hard', 'unknown'];
const KINDS: WayKind[] = ['post', 'courier', 'forwarder', 'warehouse', 'carry', 'hand'];

/** `way: kind | name | cost | days | minimum | challenge | contact | checked`, empty parts left out. */
function parseWay(line: string): LaneWay | null {
  const [kind, name, cost, days, min, challenge, contact, checked] = line.split('|').map(p => p.trim() || null);
  if (!name || !KINDS.includes(kind as WayKind)) return null;
  return { kind: kind as WayKind, name, cost: cost ?? null, days: days ?? null, min: min ?? null, challenge: challenge ?? null, contact: contact ?? null, checked: checked ?? null };
}
const pick = <T extends string>(v: string | undefined, of: readonly T[], or: T): T => (of as readonly string[]).includes(v ?? '') ? v as T : or;

/** One lane file, or null when it has no head block or no id and destination. */
export function parseLane(raw: string): Lane | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) return null;
  const head: Record<string, string> = {};
  const ways: LaneWay[] = [];
  for (const line of m[1].split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at <= 0) continue;
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    if (key === 'way') { const way = parseWay(value); if (way) ways.push(way); } else head[key] = value;
  }
  const text = (k: string) => head[k] || null;
  if (!head.id || !head.b) return null;
  return {
    id: head.id, from: head.from ?? '', to: head.to ?? '', a: text('a'), b: head.b,
    fromCountry: text('from_country'),
    covers: (head.covers ?? '').split(',').map(s => s.trim()).filter(Boolean),
    status: pick(head.status, STATUSES, 'unknown'),
    tea: pick(head.tea, ANSWERS, 'unknown'), teaware: pick(head.teaware, ANSWERS, 'unknown'),
    carrier: text('carrier'), allIn: text('all_in'), days: text('days'), cost: text('cost'),
    duty: text('duty'), paperwork: text('paperwork'), next: text('next'),
    minOrder: text('min_order'),
    ways,
    note: m[2].trim(),
  };
}

const files = import.meta.glob<string>('../../../data/logistics/lanes/*.md', { query: '?raw', import: 'default', eager: true });
const ORDER: Record<LaneStatus, number> = { running: 0, possible: 1, unknown: 2 };

/** Every lane note, running lanes first. */
export const LANES: Lane[] = Object.values(files)
  .map(parseLane)
  .filter((l): l is Lane => l !== null)
  .sort((x, y) => ORDER[x.status] - ORDER[y.status] || x.id.localeCompare(y.id));

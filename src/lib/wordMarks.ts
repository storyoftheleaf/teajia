/** The parts of a piece of writing someone highlighted. Each keeps where it
 *  starts and its exact words, so a highlight finds its place again when the
 *  text around it moves, and disappears only when its words are gone. */
export interface WordMark { start: number; quote: string }

export function parseMarks(raw: unknown): WordMark[] {
  let list = raw;
  if (typeof raw === 'string') { try { list = JSON.parse(raw); } catch { return []; } }
  if (!Array.isArray(list)) return [];
  return list.filter((mark): mark is WordMark => !!mark && typeof mark === 'object' && Number.isInteger(mark.start) && mark.start >= 0 && typeof mark.quote === 'string' && !!mark.quote.trim())
    .map(({ start, quote }) => ({ start, quote }));
}

/** The marks as they sit on this text now: in order, joined where they touch. */
export function marksOn(text: string, marks: readonly WordMark[]): WordMark[] {
  const spans = marks.flatMap(({ start, quote }) => {
    if (text.startsWith(quote, start)) return [[start, start + quote.length]];
    // The nearest place its words stand now.
    let best = -1;
    for (let at = text.indexOf(quote); at >= 0; at = text.indexOf(quote, at + 1)) if (best < 0 || Math.abs(at - start) < Math.abs(best - start)) best = at;
    return best < 0 ? [] : [[best, best + quote.length]];
  }).sort((a, b) => a[0] - b[0]);
  const joined: number[][] = [];
  for (const [from, to] of spans) {
    const last = joined.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else joined.push([from, to]);
  }
  return joined.map(([from, to]) => ({ start: from, quote: text.slice(from, to) }));
}

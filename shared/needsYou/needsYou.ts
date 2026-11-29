import { GROUP_ORDER, GROUP_TITLES, type WaitingGroupId } from './kinds';
import { entryHasBeenTasted, entryIsSample } from './teaFacts';
import { isOnSite, teaPath, type StockFacts, type TeaPathInput, type TeaPathStepId } from './teaPath';

/** One tea, with what is already known about it, and whatever the caller
 *  wants back in the group (a Library card, a row id). */
export interface NeedsYouTea<T> extends TeaPathInput {
  item: T;
}

export interface NeedsYouGroup<T> {
  id: WaitingGroupId;
  title: string;
  items: T[];
}

/** A Stock tea that has no Library card (bulk intake and `create_tea` make
 *  them). It is already bought and in hand, so only its Stock gaps can wait
 *  on Adrian: how much, what it cost, the write-up, the Tea Wisdom entry. */
export function stockOnlyTea<T>(item: T, stock: StockFacts, wisdomEntry?: boolean): NeedsYouTea<T> {
  return {
    item,
    entry: { category: stock.type === 'Teaware' ? 'teaware' : 'tea', status: 'in_stock' },
    stock,
    purchaseStatus: 'received',
    wisdomEntry,
  };
}

/** What is waiting on Adrian, each tea once, under its next step.
 *  A tea that is still waiting on its supplier (ordered, on the way) waits on
 *  nobody here, and neither does a tea nobody has decided to taste or buy.
 *  The caller leaves out rejected teas. */
export function needsYou<T>(teas: Iterable<NeedsYouTea<T>>): NeedsYouGroup<T>[] {
  const groups = new Map<WaitingGroupId, T[]>();
  for (const input of teas) {
    const { entry, stock } = input;
    const purchaseStatus = input.purchaseStatus ?? 'none';
    const path = teaPath(input);
    const { next } = path;
    if (!next) continue;
    let group: TeaPathStepId | null = next.id;
    // Untasted teas only wait on Adrian when they are samples in hand.
    if (group === 'taste' && !(entryIsSample(entry) && entry.sampleState !== 'requested')) group = null;
    // A tea no one has tasted or chosen is just in the Library, not waiting.
    if (group === 'decide' && !entryHasBeenTasted(entry)) group = null;
    // Ordered or on the way: the supplier owes the next move, not Adrian.
    if (group === 'stock' && ['ordered', 'partially_received'].includes(purchaseStatus)) group = null;
    // Price, photo and going public are Adrian's choice for each tea, not
    // something waiting on him; only a tea already public asks for its entry.
    if (group === 'priced' || group === 'photo' || group === 'public') group = null;
    if (group === 'entry' && !(stock && isOnSite(stock))) group = null;
    if (!group) {
      // Bought teas still show their Stock gaps even before they are tasted.
      const later = path.steps.find(step => !step.done && ['amount', 'cost', 'writeup'].includes(step.id) && !!stock)
        ?? path.steps.find(step => step.id === 'entry' && !step.done && !!stock && isOnSite(stock));
      if (!later) continue;
      group = later.id;
    }
    const list = groups.get(group as WaitingGroupId) ?? [];
    list.push(input.item);
    groups.set(group as WaitingGroupId, list);
  }
  return GROUP_ORDER.filter(id => groups.has(id)).map(id => ({ id, title: GROUP_TITLES[id], items: groups.get(id)! }));
}

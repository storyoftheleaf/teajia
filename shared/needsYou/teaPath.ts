import { effectivePurpose, type InventoryPurpose } from '../inventoryPurpose';
import { entryHasBeenTasted, type SampleFacts, type TastingFacts } from './teaFacts';

// One tea's path from the Library to a written-up, costed tea in Stock
// (Adrian, 2026-11-27: "a lot of parts but they're not fluidly all
// connected"). It only reads what is already stored: the tea, its arrivals and
// its Stock record. Nothing here writes, and a sample is never asked to be
// weighed (Adrian, 2026-11-27: "the sample doesn't need to be weighed").
// Plain rules with their own input shapes, read by the site and the worker.

export type TeaPathStepId = 'arrival' | 'taste' | 'decide' | 'stock' | 'amount' | 'cost' | 'writeup'
  | 'priced' | 'photo' | 'public' | 'entry';

export interface TeaPathStep {
  id: TeaPathStepId;
  /** What the step is called once it is done. */
  doneLabel: string;
  /** What the step asks for while it is still to do. */
  todoLabel: string;
  done: boolean;
}

export interface TeaPath {
  steps: TeaPathStep[];
  /** The first step still to do, or null when the tea is all the way through. */
  next: TeaPathStep | null;
  /** Rejected: the path stops at the decision. */
  passed: boolean;
  /** A private tea: its path ends at its cost. */
  private: boolean;
}

/** What a purchase of the tea has reached. */
export type TeaPurchaseStatus = 'none' | 'chosen' | 'draft' | 'ordered' | 'partially_received' | 'received';

/** The tea as the Library holds it. */
export interface TeaFacts extends SampleFacts, TastingFacts {
  category?: string | null;
  decision?: string | null;
  status?: string | null;
}

/** The tea's own Stock record. A cost of 0 is a cost; only null is unknown. */
export interface StockFacts {
  costAmount?: number | null;
  stockGrams: number;
  stockVerifiedAt?: string | null;
  quantityUnits?: number | null;
  description?: string | null;
  status?: string | null;
  pricePerGramUSD?: number | null;
  imageUrl?: string | null;
  isPublic?: boolean | null;
  shownInShop?: boolean | null;
  /** The amount the cost paid for (the bag weight). Without it a cost
   *  gives no price. Teaware is never asked it. */
  quantityPurchased?: number | null;
  type?: string | null;
  /** Where the tea belongs. The older flags speak only without it. */
  inventoryPurpose?: InventoryPurpose | null;
  isSample?: boolean | null;
  isPersonal?: boolean | null;
}

export interface TeaPathInput {
  entry: TeaFacts;
  purchaseStatus?: TeaPurchaseStatus;
  /** An arrival is waiting for Adrian's yes. */
  arrivalWaiting?: boolean;
  /** The tea's own Stock record, when it has one. */
  stock?: StockFacts | null;
  /** The tea has an approved Tea Wisdom entry. Left out while that is not
   *  known yet (the entries load late), and for teaware, which has none. */
  wisdomEntry?: boolean;
}

const BOUGHT: ReadonlyArray<TeaPurchaseStatus> = ['draft', 'ordered', 'partially_received', 'received'];

export function teaPath({ entry, purchaseStatus, arrivalWaiting = false, stock, wisdomEntry }: TeaPathInput): TeaPath {
  const steps: TeaPathStep[] = [];
  const bought = BOUGHT.includes(purchaseStatus ?? 'none') || entry.status === 'incoming' || entry.status === 'in_stock';
  const inStock = !!stock && stock.status !== 'Archived';
  if (arrivalWaiting) steps.push({ id: 'arrival', doneLabel: 'Arrived', todoLabel: 'Arrival to approve', done: false });
  if (entry.category !== 'teaware') {
    steps.push({ id: 'taste', doneLabel: 'Tasted', todoLabel: 'Taste it', done: entryHasBeenTasted(entry) });
  }
  const passed = entry.decision === 'passed_on' && !bought && !inStock;
  steps.push({ id: 'decide', doneLabel: passed ? 'Rejected' : 'Chosen', todoLabel: 'Want it?', done: passed || entry.decision === 'selected' || bought || inStock });
  const isPrivate = !!stock && effectivePurpose(stock) === 'personal';
  if (!passed) {
    steps.push({ id: 'stock', doneLabel: 'In Stock', todoLabel: 'Add to Stock', done: inStock });
    // A new Stock record starts at a zero nobody counted, so zero only counts
    // once someone has checked the shelf, or the tea has sold out.
    const amountKnown = inStock && (stock!.stockGrams > 0 || (stock!.quantityUnits ?? 0) > 0
      || stock!.stockVerifiedAt != null || stock!.status === 'Sold Out');
    steps.push({ id: 'amount', doneLabel: 'Amount known', todoLabel: 'How much is there', done: amountKnown });
    // A cost only gives a price once it says how much it bought. A typed 0
    // is a cost; teaware is never asked a weight.
    const teaware = entry.category === 'teaware' || stock?.type === 'Teaware';
    const costKnown = inStock && stock!.costAmount != null;
    const weightKnown = teaware || (inStock && Number(stock!.quantityPurchased) > 0);
    steps.push({ id: 'cost', doneLabel: 'Cost recorded', todoLabel: costKnown ? 'How much that cost bought' : 'What it cost', done: costKnown && weightKnown });
    // A private tea is his own cabinet, never sold (Adrian, 2026-12-16), so it is
    // never asked for writing, a price, a photo or a place on the site.
    if (!isPrivate) {
      // The tea is told through the schema before it is priced, photographed or
      // shown (Adrian, 2026-12-16: "You need to be using the structure"): its
      // composed Tea Wisdom entry comes straight after the write-up, not after the shop.
      // The page shows a composed entry in place of the description, which is then
      // cleared, so either one is the write-up.
      steps.push({ id: 'writeup', doneLabel: 'Written up', todoLabel: 'Write it up', done: inStock && (wisdomEntry === true || !!stock!.description?.trim()) });
      if (wisdomEntry !== undefined && entry.category !== 'teaware') {
        steps.push({ id: 'entry', doneLabel: 'Tea Wisdom entry', todoLabel: 'Tea Wisdom entry', done: wisdomEntry });
      }
      // Past the write-up, the tea on the site (Adrian, 2026-11-27, the tea
      // system map's gap 1). A price of zero is a price.
      steps.push({ id: 'priced', doneLabel: 'Priced', todoLabel: 'Give it a price', done: inStock && stock!.pricePerGramUSD != null });
      steps.push({ id: 'photo', doneLabel: 'Main photo', todoLabel: 'Add a main photo', done: inStock && !!stock!.imageUrl?.trim() });
      steps.push({ id: 'public', doneLabel: 'On the site', todoLabel: 'Put it on the site', done: inStock && isOnSite(stock!) });
    }
  }
  return { steps, next: passed ? null : steps.find(step => !step.done) ?? null, passed, private: isPrivate };
}

export function isOnSite(stock: StockFacts): boolean {
  return stock.isPublic === true && stock.shownInShop === true && stock.status === 'Active';
}

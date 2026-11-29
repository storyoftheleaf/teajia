// Every group of "needs you" once: its title and its place in the list.

export type WaitingGroupId = 'arrival' | 'taste' | 'decide' | 'stock' | 'amount' | 'cost' | 'writeup' | 'entry';

export const GROUP_TITLES: Record<WaitingGroupId, string> = {
  arrival: 'Arrivals to approve',
  taste: 'Samples to taste',
  decide: 'Tasted, want it?',
  stock: 'Chosen, not in Stock yet',
  amount: 'In Stock, how much is there?',
  cost: 'In Stock, what did it cost?',
  writeup: 'To write up',
  entry: 'Public, no Tea Wisdom entry yet',
};

/** One or two words for each group, for Waiting's jump row. */
export const GROUP_SHORT: Record<WaitingGroupId | OtherGroupId, string> = {
  arrival: 'Arrivals', taste: 'Taste', decide: 'Decide', stock: 'To Stock', amount: 'Count', cost: 'Cost', writeup: 'Write up', entry: 'Wisdom',
  found: 'Found', shared: 'Shared', imports: 'Imports', todo: 'To do', reach: 'Suppliers', drive: 'Drive',
};

export const GROUP_ORDER: readonly WaitingGroupId[] = ['arrival', 'taste', 'decide', 'stock', 'amount', 'cost', 'writeup', 'entry'];

/** The groups that are not one tea's next step: what someone left, and
 *  housekeeping. Arrivals stay first; these sit around the tea groups. */
export type OtherGroupId = 'found' | 'shared' | 'imports' | 'todo' | 'reach' | 'drive';

export const OTHER_GROUP_TITLES: Record<OtherGroupId, string> = {
  found: 'Found for you',
  shared: 'Shared with you',
  imports: 'Imports to finish',
  todo: 'To do',
  reach: 'Suppliers to reach',
  drive: 'Google Drive needs connecting again',
};

/** One Waiting group as Today shows it: its title, the first few names, and
 *  whether there are more. Never a count (nothing is counted at you). */
export interface WaitingSummaryRow {
  id: WaitingGroupId | OtherGroupId;
  title: string;
  names: string[];
  more: boolean;
}

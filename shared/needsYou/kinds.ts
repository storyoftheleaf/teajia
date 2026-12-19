// Every group of "needs you" once: its title and its place in the list.

export type WaitingGroupId = 'arrival' | 'taste' | 'decide' | 'stock' | 'amount' | 'cost' | 'writeup' | 'entry'
  | 'priced' | 'photo' | 'public';

export const GROUP_TITLES: Record<WaitingGroupId, string> = {
  arrival: 'Arrivals to approve',
  taste: 'Samples to taste',
  decide: 'Tasted, want it?',
  stock: 'Chosen, not in Stock yet',
  amount: 'In Stock, how much is there?',
  cost: 'In Stock, what did it cost?',
  writeup: 'To write up',
  entry: 'About this tea to write',
  priced: 'To price',
  photo: 'Needs photos',
  public: 'Ready to publish',
};

export const GROUP_ORDER: readonly WaitingGroupId[] = ['arrival', 'taste', 'decide', 'stock', 'amount', 'cost', 'writeup', 'entry', 'priced', 'photo', 'public'];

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

/** One Waiting group as Today shows it: its title, the first few names,
 *  whether there are more, and how many (Today's Curate line says "14 to
 *  taste", Adrian, 2026-12-03). */
export interface WaitingSummaryRow {
  id: WaitingGroupId | OtherGroupId;
  title: string;
  names: string[];
  more: boolean;
  count?: number;
}

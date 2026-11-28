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

export const GROUP_ORDER: readonly WaitingGroupId[] = ['arrival', 'taste', 'decide', 'stock', 'amount', 'cost', 'writeup', 'entry'];

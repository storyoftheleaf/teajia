/** A tea whose name does not say its style, placed in one by Adrian's own word. */
const STYLE_OF_LOT: Record<string, string> = {
  // Bamboo Leaf Old Tea: "This tea is a Liu Bao" (Adrian, 2026-11-30; src/wisdom/reference/lotNames.ts).
  '7400ece7-a8ed-4328-b462-ac18178b9dfa': 'liu-bao',
};
export const styleOfLot = (productId: string | null | undefined): string | null => (productId && STYLE_OF_LOT[productId]) || null;

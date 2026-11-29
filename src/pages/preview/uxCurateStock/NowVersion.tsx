// Today's phone Stock list: search reads names and suppliers, a tap on a tea
// opens its sheet, and the number there is a separate field.
import { StockScreen } from './StockScreen';
import type { PreviewTea } from './fixtures';

const todaysSearch = (tea: PreviewTea, query: string) => {
  const q = query.trim().toLowerCase();
  return !q || tea.product.productName.toLowerCase().includes(q) || (tea.product.vendor ?? '').toLowerCase().includes(q);
};

export function NowVersion() {
  return <StockScreen matches={todaysSearch} />;
}

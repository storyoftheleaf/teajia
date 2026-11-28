import type { ProductReading } from '../../../components/shop/productDetailFields';
import { guidePath, potPath, type Pot, type Decision, type Entry } from './data';

// Yixing Zisha Ware, China National Intellectual Property Administration.
const yixing = 'Yixing, in Jiangsu, is known for zisha teapots. The local clays are prized for how well they take fine shaping and for the soft sheen their unglazed surfaces can develop with regular use.';

export function ownerClayReading(pot: Pot, decision: Decision, entries: Entry[]): ProductReading['clay'] {
  const clayEntries = entries.filter(entry => entry.kind === 'clay');
  const confirmed = clayEntries.find(entry => entry.id === decision.clay);
  const review = { name: 'Review clay', href: potPath(pot.id) + '#clay-review' };
  if (confirmed) {
    const name = [confirmed.name, confirmed.chinese].filter(Boolean).join(' · ');
    return {
      label: 'Clay',
      paragraphs: [yixing, 'You identified this pot’s clay as ' + name + '.', confirmed.summary].filter(Boolean),
      links: [{ name, href: guidePath(pot, confirmed.id, true), appearance: 'button' }, review],
    };
  }
  const lead = pot.clayLead;
  if (!lead) return;
  // The board also carries comparisons for pots whose family is explicitly unclear.
  // Only the recorded named hypothesis can appear beside the photographs.
  const label = lead.label.toLowerCase().trim();
  const candidates = clayEntries.filter(entry => {
    const family = entry.name.split(' · ')[0].toLowerCase();
    const name = 'possible ' + family;
    const isNamed = label === name || label.startsWith(name + ' ')
      || lead.note.toLowerCase().includes(family + ' is one lead to check');
    return isNamed && pot.comparisonIds.includes(entry.id)
      && !decision.rejectedClays?.includes(entry.id);
  });
  if (candidates.length) return {
    label: 'Possible clay',
    paragraphs: [yixing, 'The clay of this pot is unconfirmed.', ...candidates.map(candidate => candidate.summary)].filter(Boolean),
    links: [
      ...candidates.map(candidate => ({
        name: [candidate.name, candidate.chinese].filter(Boolean).join(' · '),
        href: guidePath(pot, candidate.id, true), appearance: 'button' as const,
      })),
      review,
    ],
  };
  return {
    label: 'Clay identification',
    paragraphs: [yixing, 'The clay family is still open. A maker’s material record or a supplier label for this pot would help identify it.'],
    links: [review],
  };
}

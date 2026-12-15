import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Fact } from '../wisdom/FactGrid';

/**
 * The facts at the top of a product page (Adrian, 2026-12-15, look 1).
 *
 * One box under the photos. The region sits large in the centre with the
 * places above it small underneath, then the Chinese name. Two figures follow
 * between hairlines: the year, and what sets this tea apart (wild trees, a
 * mother tree and its age), or the form when the record names no plant. Then
 * one plain line, then the ledger: one fact per line, labels in a fixed
 * column, groups split by a hairline rather than a heading. The tasting place
 * closes the box (`cup`, see TeaCup).
 *
 * Location and Form are left out when the summary line already says them, so
 * the same thing is not printed twice.
 */
const GROUPS: string[][] = [
  ['Tea family', 'Type', 'Grade', 'Leaf cultivar', 'Named tea'],
  ['Location', 'Elevation'],
];

export interface TeaFactsHead {
  /** The places above the region, nearest first: "Menghai · Yunnan". */
  area?: string;
  /** The tea's name in characters, moved here from the plate. */
  chinese?: string;
  /** What sets the tea apart, beside the year: { value: 'Wild', label: 'trees' }. */
  plant?: { value: string; label: string };
}

function FactValue({ fact }: { fact: Fact }) {
  if (fact.to) return <Link to={fact.to} state={fact.state} className="tea-facts__link">{fact.value}</Link>;
  return <>{fact.content ?? fact.value}</>;
}

export function TeaFactsBox({ facts, summary, title, head = {}, cup }: {
  facts: Fact[]; summary?: string; title: string; head?: TeaFactsHead;
  /** The tasting place under the facts: what is in the cup, and Add your tasting. */
  cup?: ReactNode;
}) {
  const sayOnce = (fact: Fact) => !((fact.label === 'Location' || fact.label === 'Form') && summary && fact.value
    && summary.toLowerCase().includes(fact.value.toLowerCase()));
  const find = (label: string) => facts.find(fact => fact.label === label);
  const vintage = find('Vintage');
  const region = find('Region');
  const form = find('Form');
  // The form stands beside the year only when the record names no plant; otherwise it joins the ledger.
  interface Figure { key: string; value: ReactNode; label: string }
  const figures: Figure[] = [];
  if (vintage) figures.push({ key: 'vintage', value: <FactValue fact={vintage} />, label: 'made' });
  if (head.plant) figures.push({ key: 'plant', value: head.plant.value, label: head.plant.label });
  else if (form) figures.push({ key: 'form', value: <FactValue fact={form} />, label: '' });
  const inHead = new Set(['Vintage', 'Region', ...(head.plant ? [] : ['Form'])]);
  const rest = facts.filter(fact => !inHead.has(fact.label) && sayOnce(fact));
  const grouped = GROUPS.map(labels => rest.filter(fact => labels.includes(fact.label)));
  const others = rest.filter(fact => !GROUPS.flat().includes(fact.label));
  const groups = [...grouped, others].filter(group => group.length > 0);
  const hasHead = Boolean(region || head.area || head.chinese);
  if (!hasHead && !figures.length && !groups.length && !summary && !cup) return null;

  return (
    <section className="tea-facts" aria-label={title} data-testid="tea-facts">
      {hasHead && (
        <div className="tea-facts__head">
          {region && <p className="tea-facts__place" data-fact="region"><FactValue fact={region} /></p>}
          {head.area && <p className="tea-facts__area tea-facts__label">{head.area}</p>}
          {head.chinese && <p className="tea-facts__han font-calligraphy" lang="zh">{head.chinese}</p>}
        </div>
      )}
      {figures.length > 0 && (
        <dl className="tea-facts__figures">
          {figures.map(figure => (
            <div key={figure.key} data-fact={figure.key}>
              <dt className="sr-only">{figure.key === 'vintage' ? 'Vintage' : figure.key === 'plant' ? 'The plant' : 'Form'}</dt>
              <dd className="tea-facts__figure">{figure.value}</dd>
              {figure.label && <dd className="tea-facts__label">{figure.label}</dd>}
            </div>
          ))}
        </dl>
      )}
      {summary && <p className="tea-facts__summary">{summary}</p>}
      {groups.length > 0 && (
        <div className="tea-facts__ledger">
          {groups.map(group => (
            <dl key={group[0].label} className="tea-facts__group">
              {group.map(fact => (
                <div key={fact.label} className="tea-facts__row">
                  <dt className="tea-facts__label">{fact.label}</dt>
                  <dd className="tea-facts__value"><FactValue fact={fact} /></dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
      )}
      {cup}
    </section>
  );
}

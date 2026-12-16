import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Fact } from '../wisdom/FactGrid';

/**
 * The facts at the top of a product page (Adrian, 2026-12-15, look 1).
 *
 * One box under the photos. The region sits large in the centre with the
 * places above it small underneath, then the Chinese name. Two figures follow
 * between hairlines: the year, and what sets this tea apart. Then
 * one plain line. The second figure is the highest rung the record holds on
 * the ladder in definingFigure (one plant, old trees, aroma, strain, grade,
 * pressed piece); loose leaf is never a figure. For a tea the line carries the facts itself (Adrian,
 * 2026-12-15): it is built from the records (teaIntroduction) and a fact it
 * names becomes a link in it; nothing is tacked on as a list. Other pieces keep the ledger: one fact per line, labels
 * in a fixed column, groups split by a hairline. The tasting place closes the
 * box (`cup`, see TeaCup).
 *
 * Location and Form are left out when the summary line already says them, so
 * the same thing is not printed twice.
 */
const GROUPS: string[][] = [
  ['Tea family', 'Kind', 'Type', 'Grade', 'Leaf cultivar', 'Aroma type', 'Named tea'],
  ['Location', 'Elevation'],
];

export interface TeaFactsHead {
  /** The places above the region, nearest first: "Menghai · Yunnan". */
  area?: string;
  /** The tea's name in characters, moved here from the plate. */
  chinese?: string;
  /** The name read aloud, shown above the characters when no region heads the box. */
  name?: string;
  /** What sets the tea apart, beside the year (definingFigure's ladder): { value: 'Wild', label: 'trees' }.
   *  `to` is its Wisdom page; `words` are how the line says the plant, linked there too. */
  plant?: { value: string; label: string; to?: string; words?: string };
}

/** The line with every fact it names turned into that fact's link, first mention only. */
function linkedLine(text: string, facts: Fact[]): { nodes: ReactNode[]; named: Set<Fact> } {
  const named = new Set<Fact>();
  const spans: { start: number; end: number; fact: Fact }[] = [];
  const lower = text.toLowerCase();
  for (const fact of facts) {
    const value = fact.value.trim().toLowerCase();
    if (!value) continue;
    let start = lower.indexOf(value);
    while (start >= 0 && /\w/.test(lower[start - 1] ?? '')) start = lower.indexOf(value, start + 1);
    if (start < 0) continue;
    const end = start + value.length;
    named.add(fact);
    if (fact.to && !spans.some(span => start < span.end && span.start < end)) spans.push({ start, end, fact });
  }
  spans.sort((a, b) => a.start - b.start);
  const nodes: ReactNode[] = [];
  let at = 0;
  for (const { start, end, fact } of spans) {
    if (start > at) nodes.push(text.slice(at, start));
    nodes.push(<Link key={`${fact.label}:${fact.value}`} to={fact.to!} state={fact.state} className="tea-facts__link">{text.slice(start, end)}</Link>);
    at = end;
  }
  if (at < text.length) nodes.push(text.slice(at));
  return { nodes, named };
}

function FactValue({ fact }: { fact: Fact }) {
  if (fact.to) return <Link to={fact.to} state={fact.state} className="tea-facts__link">{fact.value}</Link>;
  return <>{fact.content ?? fact.value}</>;
}

export function TeaFactsBox({ facts, summary, title, head: headGiven, cup }: {
  facts: Fact[]; summary?: string; title: string; head?: TeaFactsHead;
  /** The tasting place under the facts: what is in the cup, and Add your tasting. */
  cup?: ReactNode;
}) {
  const head = headGiven ?? {};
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
  // The plant figure opens the plant's own Wisdom page (mother tree, gushu, wild), else the word in the name's page.
  const plantPage = head.plant && (head.plant.to ? { label: 'Plant', value: head.plant.value, to: head.plant.to }
    : facts.find(fact => fact.to && fact.value.toLowerCase() === head.plant!.value.toLowerCase()));
  if (head.plant) figures.push({ key: 'plant', label: head.plant.label,
    value: plantPage ? <FactValue fact={{ ...plantPage, value: head.plant.value }} /> : head.plant.value });
  else if (form && !headGiven) figures.push({ key: 'form', value: <FactValue fact={form} />, label: '' });
  const inHead = new Set(['Vintage', 'Region', ...(head.plant ? [] : ['Form'])]);
  const rest = facts.filter(fact => !inHead.has(fact.label) && sayOnce(fact));
  const grouped = GROUPS.map(labels => rest.filter(fact => labels.includes(fact.label)));
  const others = rest.filter(fact => !GROUPS.flat().includes(fact.label));
  const groups = [...grouped, others].filter(group => group.length > 0);
  const hasHead = Boolean(region || head.area || head.chinese);
  // A tea: the line holds the facts, with no ledger under it.
  const isTea = Boolean(headGiven);
  // The line's words for the plant open its page too, after any fact the name already links.
  const plantWords: Fact[] = head.plant?.to && head.plant.words ? [{ label: 'Plant', value: head.plant.words, to: head.plant.to }] : [];
  const pool = [...facts.filter(fact => !inHead.has(fact.label)), ...plantWords];
  const named = isTea && summary ? linkedLine(summary, pool) : undefined;
  // A tea never falls back to the old rows (Tea family, Type): the line says the kind (Adrian, 2026-12-16).
  const ledger = isTea ? [] : groups;
  if (!hasHead && !figures.length && !ledger.length && !summary && !cup) return null;

  return (
    <section className="tea-facts" aria-label={title} data-testid="tea-facts">
      {hasHead && (
        <div className="tea-facts__head">
          {region && <p className="tea-facts__place" data-fact="region"><FactValue fact={region} /></p>}
          {head.area && <p className="tea-facts__area tea-facts__label">{head.area}</p>}
          {!region && head.chinese && head.name && <p className="tea-facts__area tea-facts__label" data-fact="name">{head.name}</p>}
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
      {summary && <p className="tea-facts__summary">
        {named ? named.nodes : summary}
      </p>}
      {ledger.length > 0 && (
        <div className="tea-facts__ledger">
          {ledger.map(group => (
            <dl key={group[0].label} className="tea-facts__group">
              {group.map(fact => (
                <div key={`${fact.label}:${fact.value}`} className="tea-facts__row">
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

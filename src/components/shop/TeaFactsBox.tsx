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
 * one plain line. For a tea the line carries the facts itself (Adrian,
 * 2026-12-15): a fact the line already names becomes a link in it, Tea family
 * goes when the type is named, and anything left joins the line as a few
 * words, never a row. Other pieces keep the ledger: one fact per line, labels
 * in a fixed column, groups split by a hairline. The tasting place closes the
 * box (`cup`, see TeaCup).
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

/** Words a leftover fact adds to a tea's line: "Gushu grade", "Shui Xian cultivar". */
const LINE_WORDS: Record<string, (value: string) => string> = {
  Grade: value => `${value} grade`,
  'Leaf cultivar': value => /cultivar/i.test(value) ? value : `${value} cultivar`,
  Elevation: value => `grown at ${value}`,
};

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
    nodes.push(<Link key={fact.label} to={fact.to!} state={fact.state} className="tea-facts__link">{text.slice(start, end)}</Link>);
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
  // The plant figure opens the same page as the word in the name (Wild, Gushu), when there is one.
  const plantPage = head.plant && facts.find(fact => fact.to && fact.value.toLowerCase() === head.plant!.value.toLowerCase());
  if (head.plant) figures.push({ key: 'plant', label: head.plant.label,
    value: plantPage ? <FactValue fact={{ ...plantPage, value: head.plant.value }} /> : head.plant.value });
  else if (form) figures.push({ key: 'form', value: <FactValue fact={form} />, label: '' });
  const inHead = new Set(['Vintage', 'Region', ...(head.plant ? [] : ['Form'])]);
  const rest = facts.filter(fact => !inHead.has(fact.label) && sayOnce(fact));
  const grouped = GROUPS.map(labels => rest.filter(fact => labels.includes(fact.label)));
  const others = rest.filter(fact => !GROUPS.flat().includes(fact.label));
  const groups = [...grouped, others].filter(group => group.length > 0);
  const hasHead = Boolean(region || head.area || head.chinese);
  // A tea: the line holds the facts, with no ledger under it.
  const isTea = Boolean(headGiven);
  const pool = facts.filter(fact => !inHead.has(fact.label));
  const named = isTea && summary ? linkedLine(summary, pool) : undefined;
  const typed = pool.some(fact => fact.label === 'Type' || fact.label === 'Kind');
  // Already said: the place (in the head and the line), the form (the line names it,
  // or it is a figure), the family once a type is named.
  const placeSaid = (value: string) => [region?.value, summary].some(text => text && value.split(',')[0].trim()
    && text.toLowerCase().includes(value.split(',')[0].trim().toLowerCase()));
  const leftover = isTea ? pool.filter(fact => !named?.named.has(fact)
    && !['Piece', 'Form'].includes(fact.label)
    && !(fact.label === 'Location' && placeSaid(fact.value))
    && !(typed && fact.label === 'Tea family')) : [];
  const extra = leftover.map(fact => {
    // Parentheses hold a second name the plate and Wisdom already give: "Oolong (wulong)" reads "Oolong".
    const plain = fact.value.replace(/\s*[(（][^)）]*[)）]/g, '').trim();
    const words = LINE_WORDS[fact.label]?.(plain) ?? plain;
    return fact.to ? <Link key={fact.label} to={fact.to} state={fact.state} className="tea-facts__link">{words}</Link> : <span key={fact.label}>{words}</span>;
  });
  const ledger = isTea && summary ? [] : groups;
  if (!hasHead && !figures.length && !ledger.length && !summary && !cup) return null;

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
      {summary && <p className="tea-facts__summary">
        {named ? named.nodes : summary}
        {extra.length > 0 && <> {extra.map((words, index) => <span key={index}>{index > 0 && ', '}{words}</span>)}.</>}
      </p>}
      {ledger.length > 0 && (
        <div className="tea-facts__ledger">
          {ledger.map(group => (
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

import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Fact } from '../wisdom/FactGrid';

/**
 * The facts under a product's plate and photos.
 *
 * A tea (Folio, Adrian 2026-12-16): one ruled row, no box. The region large
 * with the places above it small under it, then two figures between
 * hairlines: the year, and what sets this tea apart, the highest rung the
 * record holds on the ladder in definingFigure (one plant, old trees, aroma,
 * strain, grade, pressed piece); loose leaf is never a figure. The tasting
 * place closes the row (`cup`, see TeaCup). The tea's names and its one line
 * (TeaLine) sit on the plate.
 *
 * Other pieces keep their line and the ledger: one fact per line, labels in
 * a fixed column, groups split by a hairline. Location and Form are left out
 * when the line already says them, so the same thing is not printed twice.
 */
const GROUPS: string[][] = [
  ['Tea family', 'Kind', 'Type', 'Grade', 'Leaf cultivar', 'Aroma type', 'Named tea'],
  ['Location', 'Elevation'],
];

export interface TeaFactsHead {
  /** The places above the region, nearest first: "Menghai · Yunnan". */
  area?: string;
  /** What sets the tea apart, beside the year (definingFigure's ladder): { value: 'Wild', label: 'trees' }.
   *  `to` is its Wisdom page; `words` are how the line says the plant, linked there too. */
  plant?: { value: string; label: string; to?: string; words?: string };
}

/** The line with every fact it names turned into that fact's link, first mention only. */
function linkedLine(text: string, facts: Fact[]): ReactNode[] {
  const spans: { start: number; end: number; fact: Fact }[] = [];
  const lower = text.toLowerCase();
  for (const fact of facts) {
    const value = fact.value.trim().toLowerCase();
    if (!value) continue;
    let start = lower.indexOf(value);
    while (start >= 0 && /\w/.test(lower[start - 1] ?? '')) start = lower.indexOf(value, start + 1);
    if (start < 0) continue;
    const end = start + value.length;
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
  return nodes;
}

function FactValue({ fact }: { fact: Fact }) {
  if (fact.to) return <Link to={fact.to} state={fact.state} className="tea-facts__link">{fact.value}</Link>;
  return <>{fact.content ?? fact.value}</>;
}

/** What the head of a tea's facts already shows, so the line does not link it again. */
const headLabels = (head: TeaFactsHead) => new Set(['Vintage', 'Region', ...(head.plant ? [] : ['Form'])]);

/**
 * A tea's one line, every fact it names a link to that fact's Wisdom page
 * (first mention only). It sits on the plate under the name (Folio, Adrian
 * 2026-12-16); the plant's own words in it open the plant's page too.
 */
export function TeaLine({ facts, summary, head = {}, className }: {
  facts: Fact[]; summary: string; head?: TeaFactsHead; className?: string;
}) {
  const inHead = headLabels(head);
  const plantWords: Fact[] = head.plant?.to && head.plant.words ? [{ label: 'Plant', value: head.plant.words, to: head.plant.to }] : [];
  const pool = [...facts.filter(fact => !inHead.has(fact.label)), ...plantWords];
  return <p className={className}>{linkedLine(summary, pool)}</p>;
}

/**
 * The facts under a product's plate and photos. A tea (with `head`) is one
 * ruled row: the place, then the figures between hairlines, then the cup.
 * Its line and names sit on the plate, not here (Folio, 2026-12-16). Other
 * pieces keep their line and ledger.
 */
export function TeaFactsBox({ facts, summary, title, head: headGiven, cup, alongside, descriptiveGrade }: {
  facts: Fact[]; summary?: string; title: string; head?: TeaFactsHead;
  /** The tasting place under the facts: what is in the cup, and Add your tasting. */
  cup?: ReactNode;
  /** An existing group of actions that shares the defining figure’s row. */
  alongside?: ReactNode;
  /** A leaf description for this lot, not a claim of a factory grade. */
  descriptiveGrade?: string;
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
  if (descriptiveGrade) figures.push({ key: 'descriptive-grade', value: descriptiveGrade, label: 'grade' });
  const inHead = headLabels(head);
  const rest = facts.filter(fact => !inHead.has(fact.label) && sayOnce(fact));
  const grouped = GROUPS.map(labels => rest.filter(fact => labels.includes(fact.label)));
  const others = rest.filter(fact => !GROUPS.flat().includes(fact.label));
  const groups = [...grouped, others].filter(group => group.length > 0);
  // A tea: the plate holds its names and line, and no ledger follows (Adrian, 2026-12-16).
  const isTea = Boolean(headGiven);
  const hasHead = Boolean(region || head.area);
  const ledger = isTea ? [] : groups;
  const line = isTea ? undefined : summary;
  if (!hasHead && !figures.length && !ledger.length && !line && !cup && !alongside) return null;

  return (
    <section className={`tea-facts${isTea ? ' tea-facts--row' : ''}`} aria-label={title} data-testid="tea-facts" data-figure-actions={alongside ? '' : undefined}>
      {(hasHead || figures.length > 0 || alongside) && <div className="tea-facts__top">
        {hasHead && (
          <div className="tea-facts__head">
            {region && <p className="tea-facts__place" data-fact="region"><FactValue fact={region} /></p>}
            {head.area && <p className="tea-facts__area tea-facts__label">{head.area}</p>}
          </div>
        )}
        {figures.length > 0 && (
          <dl className="tea-facts__figures">
            {figures.map(figure => (
              <div key={figure.key} data-fact={figure.key}>
                <dt className="sr-only">{figure.key === 'vintage' ? 'Vintage' : figure.key === 'plant' ? 'What sets it apart' : figure.key === 'descriptive-grade' ? 'Descriptive grade' : 'Form'}</dt>
                <dd className="tea-facts__figure">{figure.value}</dd>
                {figure.label && <dd className="tea-facts__label">{figure.label}</dd>}
              </div>
            ))}
          </dl>
        )}
        {alongside}
      </div>}
      {line && <p className="tea-facts__summary">{line}</p>}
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

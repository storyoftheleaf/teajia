/**
 * One home of the family tree, opened: every name upright, a child set in under
 * its parent, and the tie is the line between them. The second parent of a
 * cross is a line down the right of the names. The rows are ordinary links in
 * reading order; the lines are drawn over them from where the rows landed.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { layoutHome, lineOf, tieKey, type HomeLayout, type Line, type PlantFamily, type PlantTie } from '../../wisdom/plantFamily';
import { PlantCard, PlantMark, TieLine, homeCalled, homeColor, type FamilyLinks } from './PlantFamilyParts';
import { LABEL } from './frame';

/** A plant's line. `beside` is the plant it stands next to, when it is only here as that one's other parent, or its child in another home. */
interface Row { id: string; depth: number; beside?: string }
type Block = { rows: Row[]; alone?: boolean };

/** Past this many lines a home takes two columns, where there is room. */
const LONG = 10;

function blocksOf(family: PlantFamily, home: string, layout: HomeLayout, split: boolean): Block[][] {
  const elsewhere = (id: string) => family.drawnIn(id) !== home;
  const rowsOf = (id: string, depth: number): Row[] => [
    ...family.parents(id).filter(tie => family.isBeside(tie.parent) || elsewhere(tie.parent)).map(tie => ({ id: tie.parent, depth, beside: id })),
    { id, depth },
    ...layout.under(id).flatMap(kid => rowsOf(kid, depth + 1)),
    ...family.children(id).filter(tie => elsewhere(tie.child)).map(tie => ({ id: tie.child, depth: depth + 1, beside: id })),
  ];
  const blocks: Block[] = layout.tops.map(top => ({ rows: rowsOf(top, 0) }));
  if (layout.alone.length) blocks.push({ rows: layout.alone.map(id => ({ id, depth: 0 })), alone: true });
  const total = blocks.reduce((sum, block) => sum + block.rows.length, 0);
  if (!split || total <= LONG) return [blocks];
  // One great parent with many children: they run on into the second column.
  if (blocks[0].rows.length > total * 0.7) {
    const half = Math.ceil(blocks[0].rows.length / 2);
    let cut = half;
    while (cut < blocks[0].rows.length && blocks[0].rows[cut].depth !== 1) cut += 1;
    return [[{ rows: blocks[0].rows.slice(0, cut) }], [{ rows: blocks[0].rows.slice(cut) }, ...blocks.slice(1)]];
  }
  let sum = 0;
  const cut = blocks.findIndex(block => { sum += block.rows.length; return sum >= total * 0.42; }) + 1;
  return [blocks.slice(0, cut), blocks.slice(cut)];
}

interface Spot { x: number; y: number; left: number; right: number; column: number }
const BEND = 5;

/** The lines, worked out from where each name landed. */
function drawLines(box: HTMLElement, family: PlantFamily, layout: HomeLayout): Array<{ tie: PlantTie; d: string }> {
  const frame = box.getBoundingClientRect();
  const spots = new Map<string, Spot>();
  box.querySelectorAll<HTMLElement>('[data-row]').forEach(row => {
    const mark = row.querySelector('svg')!.getBoundingClientRect();
    const words = row.querySelector('.words')!.getBoundingClientRect();
    spots.set(row.dataset.row!, {
      x: mark.left + mark.width / 2 - frame.left, y: mark.top + mark.height / 2 - frame.top,
      left: mark.left - frame.left, right: words.right - frame.left, column: Number(row.dataset.column),
    });
  });
  const columnLeft = (column: number) => Math.min(...[...spots.values()].filter(spot => spot.column === column).map(spot => spot.left));
  const taken: Array<{ x: number; top: number; bottom: number }> = [];
  /** The nearest free place for a line that runs down between two heights. */
  const lane = (start: number, step: number, top: number, bottom: number) => {
    let x = start;
    while (taken.some(each => each.top < bottom + 4 && each.bottom > top - 4 && Math.abs(each.x - x) < 6)) x += step;
    taken.push({ x, top, bottom });
    return Math.round(x * 10) / 10;
  };
  const r = (value: number) => Math.round(value * 10) / 10;
  return family.ties.flatMap(tie => {
    const beside = spots.get(`${tie.parent}@${tie.child}`);
    const childElsewhere = spots.get(`${tie.child}@${tie.parent}`);
    const parent = beside ?? spots.get(tie.parent);
    const child = childElsewhere ?? spots.get(tie.child);
    if (!parent || !child) return [];
    if (beside) return [{ tie, d: `M${r(parent.x)} ${r(parent.y + 4)}V${r(child.y - 5)}` }];
    const setIn = childElsewhere || layout.drawnUnder(tie.child) === tie.parent;
    if (setIn && child.column === parent.column) {
      return [{ tie, d: `M${r(parent.x)} ${r(parent.y + 7)}V${r(child.y - BEND)}q0 ${BEND} ${BEND} ${BEND}H${r(child.x - 6)}` }];
    }
    if (setIn) { // The children that ran on into the second column hang from a line across its top.
      const spine = child.x - 18;
      const across = parent.y + 17;
      return [{ tie, d: `M${r(parent.x)} ${r(parent.y + 7)}V${r(across - BEND)}q0 ${BEND} ${BEND} ${BEND}H${r(spine - BEND)}q${BEND} 0 ${BEND} ${child.y - across > 0 ? BEND : -BEND}V${r(child.y - BEND)}q0 ${BEND} ${BEND} ${BEND}H${r(child.x - 6)}` }];
    }
    const down = child.y > parent.y ? 1 : -1;
    const [top, bottom] = down > 0 ? [parent.y, child.y] : [child.y, parent.y];
    const q = Math.min(BEND, (bottom - top) / 2);
    if (child.column === parent.column) {
      const between = [...spots.values()].filter(spot => spot.column === child.column && spot.y >= top - 1 && spot.y <= bottom + 1);
      const x = lane(Math.max(...between.map(spot => spot.right)) + 12, 7, top, bottom);
      return [{ tie, d: `M${r(parent.right + 6)} ${r(parent.y)}H${x - q}q${q} 0 ${q} ${down * q}V${r(child.y - down * q)}q0 ${down * q} ${-q} ${down * q}H${r(child.right + 6)}` }];
    }
    const rightward = child.column > parent.column ? 1 : -1;
    const x = lane(columnLeft(1) - 9, -7, top, bottom);
    const from = rightward > 0 ? parent.right + 6 : parent.x - 8;
    const to = rightward > 0 ? child.x - 8 : child.right + 6;
    return [{ tie, d: `M${r(from)} ${r(parent.y)}H${r(x - rightward * q)}q${rightward * q} 0 ${rightward * q} ${down * q}V${r(child.y - down * q)}q0 ${down * q} ${rightward * q} ${down * q}H${r(to)}` }];
  });
}

export const PlantRegister: React.FC<{ family: PlantFamily; home: string; selected: string | null; width: number; small: boolean; links: FamilyLinks }> = ({ family, home, selected, width, small, links }) => {
  const box = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => layoutHome(family, home), [family, home]);
  const columns = useMemo(() => blocksOf(family, home, layout, !small), [family, home, layout, small]);
  const line: Line | null = useMemo(() => (selected ? lineOf(family, selected) : null), [family, selected]);
  const [lines, setLines] = useState<ReturnType<typeof drawLines>>([]);
  const [fonts, setFonts] = useState(false);

  useEffect(() => { let here = true; void document.fonts?.ready.then(() => { if (here) setFonts(true); }); return () => { here = false; }; }, []);
  useLayoutEffect(() => { if (box.current) setLines(drawLines(box.current, family, layout)); }, [family, layout, columns, selected, width, fonts]);

  // A plant reached from a link, or from another's card, is brought into sight; one already there does not move.
  useEffect(() => {
    if (selected) box.current?.querySelector(`[data-row="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const rowOf = ({ id, depth, beside }: Row, column: number) => {
    const plant = family.plants.get(id)!;
    const children = family.children(id).length;
    const great = children >= 3 && !beside;
    const crossed = beside && family.parents(beside).some(tie => tie.parent === id && tie.kind === 'cross');
    return (
      <li key={beside ? `${id}@${beside}` : id}>
        <Link
          to={links.toPlant(id)}
          aria-current={id === selected ? 'true' : undefined}
          data-row={beside ? `${id}@${beside}` : id}
          data-column={column}
          data-great={great || undefined}
          data-unheld={!plant.held || undefined}
          data-lit={line?.plants.has(id) || line?.besides.has(id) || undefined}
          style={{ '--depth': depth } as React.CSSProperties}
        >
          <svg width={14} height={14} viewBox="-7 -7 14 14" aria-hidden><PlantMark family={family} id={id} r={great ? 5 : beside ? 2.7 : 3.5} /></svg>
          <span className="words">
            {crossed && <i aria-hidden>×</i>}
            <b>{plant.name}</b>
            {great && <small>{children}<span className="sr-only"> children</span></small>}
            {beside && plant.home !== home && <small>{homeCalled(plant.home).short}</small>}
          </span>
        </Link>
        {small && id === selected && !beside && <div className="plant-card-in" style={{ '--depth': depth } as React.CSSProperties}><PlantCard family={family} id={id} links={links} /></div>}
      </li>
    );
  };

  return (
    <div ref={box} className="plant-register" data-columns={columns.length} data-dim={line ? '' : undefined}>
      {columns.map((blocks, column) => (
        <div key={column} data-runs-on={blocks[0].rows[0].depth > 0 || undefined}>
          {blocks.map((block, index) => (
            <React.Fragment key={block.rows[0].id}>
              {block.alone && (index > 0 || column > 0) && <h3 className={LABEL}>No known relative</h3>}
              <ul>{block.rows.map(row => rowOf(row, column))}</ul>
            </React.Fragment>
          ))}
        </div>
      ))}
      <svg className="lines" aria-hidden>
        {lines.map(({ tie, d }) => (
          <g key={tieKey(tie)} data-tie={tieKey(tie)} className="plant-tie" data-lit={line?.ties.has(tieKey(tie)) || line?.besideTies.has(tieKey(tie)) || undefined} style={{ color: homeColor(family.plants.get(tie.parent)!.home) }}>
            <TieLine kind={tie.kind} d={d} />
          </g>
        ))}
      </svg>
    </div>
  );
};

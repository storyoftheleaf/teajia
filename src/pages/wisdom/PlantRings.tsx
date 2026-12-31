/**
 * Every tea plant in one ring (Adrian picked the rings, 2026-12-31). Each home
 * is a slice of the circle and each ring out is one generation later. The ring
 * is worked out from the records each time, so nothing here is a fixed drawing.
 */
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HOMES, greatParents, layoutHome, lineOf, tieKey, type PlantFamily, type PlantTie } from '../../wisdom/plantFamily';
import { PlantMark, TieLine, homeColor, type FamilyLinks } from './PlantFamilyParts';
import { tw } from './webDraw';

const DISPLAY = "'Cormorant Garamond', Georgia, serif";
/** How far each generation's ring sits out, as a share of the whole. */
const RINGS = [0.56, 0.77, 0.9, 1];
const RINGS_SMALL = [0.59, 0.78, 0.905, 1];
/** Empty places between one home and the next. */
const GAP = 3;
/** Taiwan runs the other way round, so its one tie to the old gardens beside it stays short. */
const MIRRORED = 'taiwan';

const round = (value: number) => Math.round(value * 10) / 10;
const at = (cx: number, cy: number, r: number, angle: number): [number, number] => [round(cx + r * Math.cos(angle)), round(cy + r * Math.sin(angle))];

/** A home's name on one line, or two where one would run off the side. */
function nameLines(name: string): string[] {
  const words = name.split(' ');
  if (name.length < 17 || words.length < 3) return [name];
  let best = 1;
  for (let cut = 1; cut < words.length; cut += 1) {
    const longest = (where: number) => Math.max(words.slice(0, where).join(' ').length, words.slice(where).join(' ').length);
    if (longest(cut) < longest(best)) best = cut;
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

interface Place { r: number; angle: number; x: number; y: number }

function setOut(family: PlantFamily, width: number, small: boolean) {
  const R = small ? width / 2 - 40 : Math.min(300, width / 2 - 170);
  const height = small ? width + 6 : 2 * R + 150;
  const cx = width / 2;
  const cy = height / 2 + (small ? 0 : 4);
  const rings = (small ? RINGS_SMALL : RINGS).map(share => R * share);
  // A record deeper than four generations gets its own ring between the last and the edge.
  const ring = (generation: number) => rings[Math.min(generation, rings.length - 1)];
  const homes = HOMES.map(home => ({ home, layout: layoutHome(family, home.id) })).filter(each => each.layout.size > 0);
  const step = (2 * Math.PI) / homes.reduce((sum, each) => sum + each.layout.size + GAP, 0);
  const places = new Map<string, Place>();
  let turn = -Math.PI / 2 - (homes[0].layout.size / 2) * step;
  const slices = homes.map(({ home, layout }) => {
    const from = turn;
    for (const [id, own] of layout.slot) {
      const slot = home.id === MIRRORED ? layout.size - 1 - own : own;
      const angle = from + (slot + 0.5) * step;
      let r = ring(family.generation(id));
      if (family.isBeside(id)) {
        const child = family.generation(family.children(id)[0].child);
        r = ring(child) - (ring(child) - ring(child - 1)) * 0.42;
      }
      const [x, y] = at(cx, cy, r, angle);
      places.set(id, { r, angle, x, y });
    }
    turn += (layout.size + GAP) * step;
    return { home, layout, from: from - step, to: from + (layout.size + 1) * step, middle: from + (layout.size / 2) * step };
  });

  /** A tie that skips a ring runs along a free row, so it does not cut through other plants. */
  const pathOf = (tie: PlantTie): string => {
    const parent = places.get(tie.parent)!;
    const child = places.get(tie.child)!;
    const P = (r: number, angle: number) => at(cx, cy, r, angle).join(' ');
    const bend = (r1: number, a1: number, r2: number, a2: number) => `C${P((r1 + r2) / 2, a1)} ${P((r1 + r2) / 2, a2)} ${P(r2, a2)}`;
    const first = family.generation(tie.parent);
    const last = family.generation(tie.child);
    if (last - first > 1 && !family.isBeside(tie.parent) && family.drawnIn(tie.parent) === family.drawnIn(tie.child)) {
      const crowded = (angle: number, self: string) => [...places].some(([id, place]) => id !== self && !family.isBeside(id)
        && family.generation(id) > first && family.generation(id) < last && Math.abs(place.angle - angle) < 0.75 * step);
      if (!crowded(child.angle, tie.child)) return `M${P(parent.r, parent.angle)}${bend(parent.r, parent.angle, ring(first + 1), child.angle)}L${P(child.r, child.angle)}`;
      if (!crowded(parent.angle, tie.parent)) return `M${P(parent.r, parent.angle)}L${P(ring(last - 1), parent.angle)}${bend(ring(last - 1), parent.angle, child.r, child.angle)}`;
    }
    return `M${P(parent.r, parent.angle)}${bend(parent.r, parent.angle, child.r, child.angle)}`;
  };

  const scale = small ? 0.8 : 1;
  const size = (id: string) => (family.isBeside(id) ? 2.3 : 2.9 + Math.sqrt(family.children(id).length) * 1.25) * scale;

  /** The great parents are named inside the ring, pushed apart where two would touch. */
  const type = small ? 14 : 18;
  const names = greatParents(family, small ? 4 : 3).map(id => {
    const { angle, r } = places.get(id)!;
    const name = family.plants.get(id)!.name;
    const width_ = tw(name, type, DISPLAY);
    const side = Math.cos(angle);
    const above = Math.abs(side) < 0.3;
    const [x, y] = at(cx, cy, r - size(id) - (above ? type * 0.9 : 7), angle);
    const anchor = above ? 'middle' : side > 0 ? 'end' : 'start';
    return { id, name, x, y: y + type * 0.32, anchor: anchor as 'middle' | 'end' | 'start', from: anchor === 'middle' ? x - width_ / 2 : anchor === 'end' ? x - width_ : x, width: width_ };
  }).sort((a, b) => a.y - b.y);
  names.forEach((name, index) => names.slice(0, index).forEach(other => {
    if (other.from < name.from + name.width + 8 && name.from < other.from + other.width + 8 && name.y - other.y < type * 0.95) name.y = other.y + type * 0.95;
  }));
  return { width, height, cx, cy, R, rings, slices, places, pathOf, size, scale, names, type };
}

/** The slice of the circle a home fills, for a finger or a pointer to land on. */
function slicePath(cx: number, cy: number, inner: number, outer: number, from: number, to: number) {
  const long = to - from > Math.PI ? 1 : 0;
  const P = (r: number, angle: number) => at(cx, cy, r, angle).join(' ');
  return `M${P(inner, from)}L${P(outer, from)}A${outer} ${outer} 0 ${long} 1 ${P(outer, to)}L${P(inner, to)}A${inner} ${inner} 0 ${long} 0 ${P(inner, from)}Z`;
}

export const PlantRings: React.FC<{ family: PlantFamily; width: number; small: boolean; found: ReadonlySet<string> | null; links: FamilyLinks }> = ({ family, width, small, found, links }) => {
  const [touched, setTouched] = useState<string | null>(null);
  const ring = useMemo(() => setOut(family, width, small), [family, width, small]);
  const line = useMemo(() => (touched ? lineOf(family, touched) : null), [family, touched]);
  const { cx, cy, R, places, scale } = ring;
  const lit = (id: string) => (line ? line.plants.has(id) || line.besides.has(id) : found ? found.has(id) : undefined);
  const over = touched ? places.get(touched)! : null;
  return (
    <svg className="plant-rings" data-dim={line || found ? '' : undefined} width={ring.width} height={ring.height} viewBox={`0 0 ${ring.width} ${ring.height}`} role="group" aria-label="The family tree of the tea plants">
      {ring.rings.map(r => <circle key={r} className="ring" cx={cx} cy={cy} r={r} />)}
      {ring.slices.map(({ home, from, to }) => (
        <Link key={home.id} to={links.toHome(home.id)} tabIndex={-1} aria-hidden>
          <path className="slice" d={slicePath(cx, cy, ring.rings[0] - 14, R + 14, from, to)} />
        </Link>
      ))}
      <g className="plant-ties">
        {family.ties.map(tie => (
          <g key={tieKey(tie)} data-tie={tieKey(tie)} className="plant-tie" data-lit={line?.ties.has(tieKey(tie)) || line?.besideTies.has(tieKey(tie)) || undefined} style={{ color: homeColor(family.plants.get(tie.parent)!.home) }}>
            <TieLine kind={tie.kind} d={ring.pathOf(tie)} scale={scale} />
          </g>
        ))}
      </g>
      {/* On a phone the plants are too close to hit one: the slice opens their home, where each has its name. */}
      <g className={small ? 'pointer-events-none' : undefined}>
        {[...places].map(([id, { x, y }]) => (
          <Link key={id} to={links.toPlant(id)} tabIndex={-1} data-plant={id} data-lit={lit(id) || undefined} onPointerEnter={() => setTouched(id)} onPointerLeave={() => setTouched(null)}>
            <circle cx={x} cy={y} r={Math.max(ring.size(id) + 5, 8)} fill="transparent" />
            <PlantMark family={family} id={id} x={x} y={y} r={ring.size(id)} />
          </Link>
        ))}
      </g>
      {ring.names.map(({ id, name, x, y, anchor }) => (
        <Link key={id} to={links.toPlant(id)} data-lit={lit(id) || undefined} onPointerEnter={() => setTouched(id)} onPointerLeave={() => setTouched(null)}>
          <text className="great" x={x} y={round(y)} textAnchor={anchor} style={{ fontSize: ring.type }}>{name}</text>
        </Link>
      ))}
      {ring.slices.map(({ home, middle }) => {
        const side = Math.cos(middle);
        const rise = Math.sin(middle);
        const [x, y] = at(cx, cy, R + 20, middle);
        if (small) return <Link key={home.id} to={links.toHome(home.id)} aria-label={home.name}><text className="native brush" x={x} y={y + 6} textAnchor="middle" style={{ fill: homeColor(home.id) }}>{home.native}</text></Link>;
        const anchor = Math.abs(side) < 0.28 ? 'middle' : side > 0 ? 'start' : 'end';
        const lines = anchor === 'middle' ? [home.name] : nameLines(home.name);
        const top = rise < -0.5 ? y - 2 - lines.length * 15 : rise > 0.5 ? y + 20 : y + 1;
        return (
          <Link key={home.id} to={links.toHome(home.id)}>
            <text className="native brush" x={x} y={top} textAnchor={anchor} style={{ fill: homeColor(home.id) }}>{home.native}</text>
            <text className="home" x={x} y={top + 17} textAnchor={anchor}>{lines.map((words, index) => <tspan key={words} x={x} dy={index ? 15 : 0}>{words}</tspan>)}</text>
          </Link>
        );
      })}
      {over && touched && !ring.names.some(name => name.id === touched) && (
        <text className="touched" x={over.x} y={over.y - ring.size(touched) - 8} textAnchor="middle">{family.plants.get(touched)!.name}</text>
      )}
    </svg>
  );
};

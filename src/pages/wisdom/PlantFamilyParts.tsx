/** The marks, lines and card the two views of the plants' family tree share (PlantRings, PlantRegister). */
import React from 'react';
import { Link } from 'react-router-dom';
import { HOMES, type FamilyPlant, type PlantFamily, type PlantTie, type TieHow } from '../../wisdom/plantFamily';
import { LABEL } from './frame';

export const homeColor = (home: string) => `var(--plant-home-${home})`;
export const homeCalled = (id: string) => HOMES.find(home => home.id === id)!;

/** What a view needs to send a reader on: every step is an address. */
export interface FamilyLinks { toHome: (home: string) => string; toPlant: (id: string) => string; toWhole: string }

/** How sure a tie is shows in its line, never in its color alone. */
export const TieLine: React.FC<{ kind: TieHow; d: string; scale?: number }> = ({ kind, d, scale = 1 }) => {
  switch (kind) {
    case 'cutting': return <><path d={d} strokeWidth={3.6 * scale} /><path d={d} className="hollow" strokeWidth={1.6 * scale} /></>;
    case 'dna': return <path d={d} strokeWidth={1.9 * scale} strokeDasharray={`0.1 ${4.4 * scale}`} strokeLinecap="round" />;
    case 'said': return <path d={d} strokeWidth={1.2 * scale} strokeDasharray={`${6 * scale} ${4 * scale}`} />;
    case 'picked': return <path d={d} strokeWidth={0.8 * scale} />;
    default: return <path d={d} strokeWidth={1.5 * scale} />;
  }
};

/** A plant's mark: round, a diamond when it was bred by a recorded cross, hollow when it has no page. */
export const PlantMark: React.FC<{ family: PlantFamily; id: string; x?: number; y?: number; r: number }> = ({ family, id, x = 0, y = 0, r }) => {
  const plant = family.plants.get(id)!;
  const cross = family.parents(id).some(tie => tie.kind === 'cross');
  const look = { className: plant.held ? 'plant-mark' : 'plant-mark hollow', style: { color: homeColor(plant.home) } };
  return cross
    ? <rect x={x - r} y={y - r} width={2 * r} height={2 * r} transform={`rotate(45 ${x} ${y})`} {...look} />
    : <circle cx={x} cy={y} r={r} {...look} />;
};

const KEY: Array<[TieHow, string]> = [
  ['cross', 'A cross on record'], ['seedling', 'A seedling, one parent known'], ['picked', 'Picked out of an old population'],
  ['cutting', 'A copy grown from cuttings'], ['dna', 'Shown by DNA study'], ['said', 'Most accounts say so, unproven'],
];

export const HowWeKnow: React.FC = () => (
  <div className="plant-key">
    <h3 className={LABEL}>How we know</h3>
    <ul>
      {KEY.map(([kind, words]) => (
        <li key={kind}>
          <svg width={42} height={18} aria-hidden>
            <g className="plant-tie">
              {kind === 'cross'
                ? <><TieLine kind={kind} d="M2 3C14 3 16 9 30 9" /><TieLine kind={kind} d="M2 15C14 15 16 9 30 9" /></>
                : <TieLine kind={kind} d="M2 9H34" />}
            </g>
            {kind === 'cross' ? <rect className="plant-mark" x={30.5} y={5.5} width={7} height={7} transform="rotate(45 34 9)" /> : <circle className="plant-mark" cx={36} cy={9} r={3} />}
          </svg>
          {words}
        </li>
      ))}
      <li><svg width={42} height={18} aria-hidden><circle className="plant-mark hollow" cx={34} cy={9} r={3.4} /></svg>A parent on record, no page yet</li>
    </ul>
  </div>
);

const PARENT_WORD: Record<TieHow, string> = { cross: 'Parent', seedling: 'Parent', picked: 'Picked from', cutting: 'Cut from', dna: 'DNA points to', said: 'Said to be from' };
const parentWord = (tie: PlantTie) => (tie.role === 'mother' ? 'Mother' : tie.role === 'father' ? 'Father' : PARENT_WORD[tie.kind]);
const HOW: Record<TieHow, string> = {
  cross: 'A cross on record.', seedling: 'A seedling. One parent is known.', picked: 'Picked out of an old seed-grown population.',
  cutting: 'A copy grown from cuttings.', dna: 'Kin shown by DNA study, not by a record.', said: 'Most accounts say so. It is unproven.',
};
/** Past this many, the children are a number: they are the drawing beside the card. */
const NAMED_CHILDREN = 6;

export const PlantCard: React.FC<{ family: PlantFamily; id: string; links: FamilyLinks }> = ({ family, id, links }) => {
  const plant = family.plants.get(id)!;
  const parents = family.parents(id);
  const children = family.children(id);
  const name = (other: string) => {
    const { name: called, held } = family.plants.get(other)!;
    return <><Link to={links.toPlant(other)}>{called}</Link>{!held && <small>no page yet</small>}</>;
  };
  const how = parents.length ? HOW[parents[0].kind] : children.length ? 'No parent on record.' : 'No known relative.';
  return (
    <div className="plant-card">
      <p className={LABEL}>{[homeCalled(plant.home).name, plant.year].filter(Boolean).join(' · ')}</p>
      <h3>{plant.name}{plant.native && <NativeName plant={plant} />}</h3>
      {plant.meaning && <p className="meaning">{plant.meaning}</p>}
      <p>{how}</p>
      {(parents.length > 0 || children.length > 0) && (
        <dl>
          {parents.map(tie => <React.Fragment key={tie.parent}><dt className={LABEL}>{parentWord(tie)}</dt><dd>{name(tie.parent)}</dd></React.Fragment>)}
          {parents.filter(tie => family.parents(tie.parent).length > 0).map(tie => (
            <React.Fragment key={`before-${tie.parent}`}>
              <dt className={LABEL}>Grandparents</dt>
              <dd>
                {family.parents(tie.parent).map((older, index) => <React.Fragment key={older.parent}>{index > 0 && ' × '}{name(older.parent)}</React.Fragment>)}
                <small>through {family.plants.get(tie.parent)!.name}</small>
              </dd>
            </React.Fragment>
          ))}
          {children.length > 0 && <dt className={LABEL}>{children.length > 1 ? 'Children' : 'Child'}</dt>}
          {children.length > NAMED_CHILDREN && <dd>{children.length} plants</dd>}
          {children.length > 0 && children.length <= NAMED_CHILDREN && (
            <dd>
              {children.map(tie => {
                const other = family.parents(tie.child).find(each => each.parent !== id);
                return <span key={tie.child} className="block">{name(tie.child)}{other && <small>with {family.plants.get(other.parent)!.name}</small>}</span>;
              })}
            </dd>
          )}
        </dl>
      )}
      {plant.held && <Link to={`/wisdom/cultivar/${id}`} className="btn-secondary">Open its page</Link>}
    </div>
  );
};

/** The brush holds no kana, so a Japanese name is set in the reading face. */
export const NativeName: React.FC<{ plant: Pick<FamilyPlant, 'native'> }> = ({ plant }) => (
  <span lang={/[぀-ヿ]/.test(plant.native) ? 'ja' : 'zh'} className={/[぀-ヿ]/.test(plant.native) ? 'native' : 'native brush'}>{plant.native}</span>
);

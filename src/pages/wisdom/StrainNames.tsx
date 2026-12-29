/**
 * The plants a tea type is picked from, near the top of its page: the ones a person is likely to meet,
 * widest made first, each name opening its story in place; then the rarer ones and every name on
 * record, folded under them. Each opens with the leaf, shown whole, then what is known of its taste and its old tree, then the story; a much bigger story
 * opens on its beginning, with Read more for the rest. The lists live in data/tea-wisdom-source/
 * (*-stories.json, and dancong-names.json); a type without one shows nothing. A bush with its own
 * page links to it.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { CELL_CLASS, FACT, MEASURE, NAME_CLASS, QUIET_LINK, RULE_FULL, SPACE } from './frame';
import { Fact, SectionHead } from './wisdomShared';

interface StrainName { name: string; native?: string; meaning?: string; plant?: string }
interface StrainGroup { id: string; label: string; native: string; meaning?: string; names: StrainName[] }
/** `leaf` is what is unique about the plant itself; `facts` are [label, words] pairs, such as what people taste; `factsFrom` is where both come from. */
interface StrainStory extends StrainName { leaf?: string; facts?: string[][]; factsFrom?: string; story: string; source: string }
/** `word` is what the plants are called on the page: trees, bushes. `heading` replaces "The bushes you will meet". */
interface StrainLists { word: string; heading?: string; common: StrainStory[]; rarer?: StrainStory[]; groups?: StrainGroup[] }

const LISTS: Record<string, () => Promise<StrainLists>> = {
  dancong: async () => {
    const [stories, names] = await Promise.all([
      import('../../../data/tea-wisdom-source/dancong-stories.json'),
      import('../../../data/tea-wisdom-source/dancong-names.json'),
    ]);
    return { word: 'trees', ...stories.default, groups: names.default };
  },
  yancha: async () => ({ word: 'bushes', ...(await import('../../../data/tea-wisdom-source/yancha-stories.json')).default }),
  'fujian-white': async () => ({ word: 'bushes', common: (await import('../../../data/tea-wisdom-source/baicha-stories.json')).default.common }),
  'yunnan-white': async () => ({ word: 'trees', heading: 'The tree it comes from', common: (await import('../../../data/tea-wisdom-source/baicha-stories.json')).default.rarer }),
  tieguanyin: async () => ({ word: 'bushes', heading: 'Tie Guan Yin and its neighbours', ...(await import('../../../data/tea-wisdom-source/minnan-stories.json')).default }),
  'taiwan-oolong': async () => ({ word: 'bushes', ...(await import('../../../data/tea-wisdom-source/taiwan-stories.json')).default }),
};

const FOLD = 'min-h-tap py-2.5 flex items-baseline gap-3 cursor-pointer list-none group [&::-webkit-details-marker]:hidden';
const FOLD_NAME = `${NAME_CLASS} text-tea-text group-hover:text-tea-gold-lt transition-colors`;

const FoldMark: React.FC<{ className: string }> = ({ className }) => (
  <ChevronDown aria-hidden="true" size={16} className={`self-center shrink-0 text-tea-text-dim transition-transform motion-reduce:transition-none ${className}`} />
);

const BushName: React.FC<{ entry: StrainName }> = ({ entry }) => (
  <span className={`${NAME_CLASS} text-tea-text`}>
    {entry.plant
      ? <Link to={`/wisdom/cultivar/${entry.plant}`} className={`${QUIET_LINK} tap-target`}>{entry.name}</Link>
      : entry.name}
  </span>
);

/** Only a much bigger story opens on its beginning, with Read more for the rest (Adrian, 2026-12-29). */
const LONG_STORY_WORDS = 200;

const StoryText: React.FC<{ entry: StrainStory }> = ({ entry }) => {
  const [whole, setWhole] = useState(false);
  const paragraphs = entry.story.split('\n\n');
  const isLong = paragraphs.length > 1 && entry.story.split(/\s+/).length > LONG_STORY_WORDS;
  const shown = isLong && !whole ? paragraphs.slice(0, 1) : paragraphs;
  return (
    <div className={`${MEASURE} pb-5`}>
      {entry.leaf && <p className={`${FACT} m-0 mb-3`}>{entry.leaf}</p>}
      {entry.facts && (
        <dl className="m-0 mb-4">
          {entry.facts.map(([label, words]) => <Fact key={label} label={label}>{words}</Fact>)}
        </dl>
      )}
      {shown.map(paragraph => <p key={paragraph} className={`${FACT} m-0 [&+p]:mt-3`}>{paragraph}</p>)}
      {(!isLong || whole) && <span className={`${CELL_CLASS} text-tea-text-sec block mt-2`}>From {entry.source}{entry.factsFrom && `. The leaf and the tree: ${entry.factsFrom}`}</span>}
      <div className="flex flex-wrap items-center gap-x-6">
        {isLong && (
          <button type="button" aria-expanded={whole} aria-label={`${whole ? 'Read less' : 'Read more'} about ${entry.name}`}
            className={`${CELL_CLASS} ${QUIET_LINK} min-h-tap`} onClick={() => setWhole(value => !value)}>
            {whole ? 'Read less' : 'Read more'}
          </button>
        )}
        {entry.plant && (
          <Link to={`/wisdom/cultivar/${entry.plant}`} className={`${CELL_CLASS} ${QUIET_LINK} min-h-tap inline-flex items-center`}>
            {entry.name}, the plant
          </Link>
        )}
      </div>
    </div>
  );
};

/** Names to open in place. Two columns on a laptop, each its own list, so opening one moves only its column. */
const StoryFolds: React.FC<{ entries: StrainStory[] }> = ({ entries }) => {
  const half = Math.ceil(entries.length / 2);
  return (
    <div className="lg:grid lg:grid-cols-2 lg:gap-x-12 lg:items-start">
      {[entries.slice(0, half), entries.slice(half)].map((column, index) => (
        <ul key={index} className="list-none m-0 p-0 min-w-0">
          {column.map(entry => (
            <li key={entry.name} className={`${RULE_FULL} break-words`}>
              <details className="group/story">
                <summary className={FOLD}>
                  <span className="flex-1 min-w-0 flex flex-wrap items-baseline gap-x-3">
                    <span className={FOLD_NAME}>{entry.name}</span>
                    <span className={`${NAME_CLASS} text-tea-text-dim`}>{entry.native}</span>
                    <span className={`${CELL_CLASS} text-tea-text-sec ml-auto text-right`}>{entry.meaning}</span>
                  </span>
                  <FoldMark className="group-open/story:rotate-180" />
                </summary>
                <StoryText entry={entry} />
              </details>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
};

const StrainNames: React.FC<{ typeId: string }> = ({ typeId }) => {
  const [lists, setLists] = useState<StrainLists | null>(null);
  useEffect(() => {
    let live = true;
    setLists(null);
    LISTS[typeId]?.().then(found => { if (live) setLists(found); }).catch(() => {});
    return () => { live = false; };
  }, [typeId]);
  if (!lists) return null;
  const { word, heading, common, rarer = [], groups = [] } = lists;

  return (
    <section id="bushes" className={SPACE.section} aria-labelledby="bushes-heading">
      <SectionHead id="bushes-heading" label={heading ?? `The ${word} you will meet`} count={common.length} />
      <StoryFolds entries={common} />
      {rarer.length > 0 && (
        <details id="rarer-bushes" className={`${RULE_FULL} group/more mt-6`}>
          <summary className={FOLD}>
            <span className={FOLD_NAME}>Rarer {word}, if you find them</span>
            <span className={`${CELL_CLASS} text-tea-text-sec figures-tab ml-auto`}>{rarer.length}</span>
            <FoldMark className="group-open/more:rotate-180" />
          </summary>
          <div className="lg:pl-6 pb-4"><StoryFolds entries={rarer} /></div>
        </details>
      )}
      {groups.length > 0 && (
        <details id="names" className={`${RULE_FULL} group/more`}>
          <summary className={FOLD}>
            <span className={FOLD_NAME}>Every name, by scent</span>
            <span className={`${CELL_CLASS} text-tea-text-sec figures-tab ml-auto`}>{groups.reduce((sum, group) => sum + group.names.length, 0)}</span>
            <FoldMark className="group-open/more:rotate-180" />
          </summary>
          <div className="lg:pl-6">
            {groups.map(group => (
              <details key={group.id} className={RULE_FULL}>
                <summary className={`${FOLD} flex-wrap`}>
                  <span className={FOLD_NAME}>{group.label}</span>
                  <span className={`${NAME_CLASS} text-tea-text-dim`}>{group.native}</span>
                  {group.meaning && <span className={`${CELL_CLASS} text-tea-text-sec`}>{group.meaning}</span>}
                  <span className={`${CELL_CLASS} text-tea-text-sec figures-tab ml-auto`}>{group.names.length}</span>
                </summary>
                <ul className="list-none m-0 p-0 pb-5 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.names.map(entry => (
                    <li key={`${entry.name}-${entry.native ?? ''}`} className="min-w-0 break-words">
                      <BushName entry={entry} />
                      <span className={`${CELL_CLASS} text-tea-text-sec block`}>
                        {[entry.native, entry.meaning].filter(Boolean).join(' · ')}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </details>
      )}
    </section>
  );
};

export default StrainNames;

/**
 * Every name a tea type's bushes go by, under the scent each is filed with. Only Phoenix Dancong has
 * such a list (data/tea-wisdom-source/dancong-names.json); any other type shows nothing. A name whose
 * plant has its own page links to it.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AXIS_INDENT, CELL_CLASS, NAME_CLASS, QUIET_LINK, RULE_FULL, SPACE } from './frame';
import { SectionHead } from './wisdomShared';

interface StrainName { name: string; native?: string; meaning?: string; plant?: string }
interface StrainGroup { id: string; label: string; native: string; meaning?: string; names: StrainName[] }

const LISTS: Record<string, () => Promise<{ default: StrainGroup[] }>> = {
  dancong: () => import('../../../data/tea-wisdom-source/dancong-names.json'),
};

const StrainNames: React.FC<{ typeId: string }> = ({ typeId }) => {
  const [groups, setGroups] = useState<StrainGroup[]>([]);
  useEffect(() => {
    let live = true;
    setGroups([]);
    LISTS[typeId]?.().then(list => { if (live) setGroups(list.default); }).catch(() => {});
    return () => { live = false; };
  }, [typeId]);
  if (!groups.length) return null;

  return (
    <section id="names" className={SPACE.section} aria-labelledby="strain-names-heading">
      <SectionHead id="strain-names-heading" label="Every name, by scent" count={groups.reduce((sum, group) => sum + group.names.length, 0)} />
      <div className={AXIS_INDENT}>
        {groups.map(group => (
          <details key={group.id} className={RULE_FULL}>
            <summary className="min-h-tap py-2.5 flex items-baseline gap-3 flex-wrap cursor-pointer list-none group [&::-webkit-details-marker]:hidden">
              <span className={`${NAME_CLASS} text-tea-text group-hover:text-tea-gold-lt transition-colors`}>{group.label}</span>
              <span className={`${NAME_CLASS} text-tea-text-dim`}>{group.native}</span>
              {group.meaning && <span className={`${CELL_CLASS} text-tea-text-sec`}>{group.meaning}</span>}
              <span className={`${CELL_CLASS} text-tea-text-sec figures-tab ml-auto`}>{group.names.length}</span>
            </summary>
            <ul className="list-none m-0 p-0 pb-5 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.names.map(entry => (
                <li key={`${entry.name}-${entry.native ?? ''}`} className="min-w-0 break-words">
                  <span className={`${NAME_CLASS} text-tea-text`}>
                    {entry.plant
                      ? <Link to={`/wisdom/cultivar/${entry.plant}`} className={`${QUIET_LINK} tap-target`}>{entry.name}</Link>
                      : entry.name}
                  </span>
                  <span className={`${CELL_CLASS} text-tea-text-sec block`}>
                    {[entry.native, entry.meaning].filter(Boolean).join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
};

export default StrainNames;

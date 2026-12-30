/**
 * One growing place told on its own land, inside the map (RegionMap): what is known of it in brief, then
 * its stories one at a time, the one its page opens on first. Everything is the page's own words, read
 * where the page reads them. Its own file, because it brings the whole Wisdom data with it.
 */
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { findRegion, regionElevationPresentation, regionParent } from '../../wisdom';
import { mentions } from '../../wisdom/reference/mentions';
import { PAGE_LEADS, splitLead } from '../../wisdom/reference/pageLeads';
import { QUIET_LINK } from './frame';
import { NamedText, paragraphsOf } from './NamedText';
import { usePageStatements } from './pageStatements';
import { publicWisdomData } from './wisdomPilotData';
import { plantsGrownIn } from './wisdomShared';
// Fills the Wisdom data before this draws (wisdomData.ts).
import '../../wisdom/reference/wisdomDataEager';

interface Place { id: string; name: string; native: string; lat: number; lon: number }

/** Everything on one laptop window: the words step down a little rather than run out of sight. */
const FITS = [1, 0.94, 0.88, 0.82, 0.76, 0.7];
/** Under this a story reads better as one column than as two short ones. */
const ONE_COLUMN = 700;

const RegionStory: React.FC<{ place: Place; near: readonly Place[]; go: (id: string) => void }> = ({ place, near, go }) => {
  const words = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState(0);
  const data = publicWisdomData(), record = findRegion(place.id) ?? findRegion(place.name);
  const { statements } = usePageStatements(data.pages.find(page => page.id === place.id), data);
  const stories = useMemo(() => { const { lead, rest } = splitLead(place.id, statements); return lead ? [lead, ...rest] : rest; }, [place.id, statements]);
  const story = stories[chosen];

  const within: string[] = [];
  for (let up = record && regionParent(record); up && within.length < 4; up = regionParent(up)) within.push(up.name);
  const facts = [
    ['How high', record && regionElevationPresentation(record)?.value],
    ['Within', within.join(', ')],
    ['Plants from here', record && plantsGrownIn(record).map(plant => plant.name).join(', ')],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  const nearest = near.filter(one => one.id !== place.id)
    .map(one => ({ ...one, far: Math.hypot((one.lon - place.lon) * Math.cos(place.lat * Math.PI / 180), one.lat - place.lat) }))
    .sort((left, right) => left.far - right.far).slice(0, 4);

  useLayoutEffect(() => {
    const box = words.current;
    if (!box) return undefined;
    const fit = () => {
      box.style.removeProperty('--fit');
      if (getComputedStyle(box).getPropertyValue('--reads').trim() === 'scroll') return;
      for (const size of FITS) { box.style.setProperty('--fit', String(size)); if (box.scrollHeight <= box.clientHeight + 2) break; }
    };
    fit(); box.scrollTop = 0;
    let live = true;
    void document.fonts?.ready.then(() => { if (live) fit(); });
    window.addEventListener('resize', fit);
    return () => { live = false; window.removeEventListener('resize', fit); };
  }, [chosen, story]);

  return (
    <div ref={words} className="region-story" data-land-scrolls>
      <div className="region-story-words">
        <h2>{place.name}{place.native && <i lang="zh">{place.native}</i>}</h2>
        {PAGE_LEADS[place.id]?.line && <p className="said">{PAGE_LEADS[place.id].line}</p>}
        {facts.length > 0 && <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        {story && (
          <>
            <h3>{story.label}</h3>
            <div className="told" data-short={story.text.length < ONE_COLUMN || undefined}>
              {paragraphsOf(mentions().pieces.get(story.id) ?? [{ text: story.text }]).map((paragraph, index) => <p key={index}><NamedText pieces={paragraph} /></p>)}
            </div>
          </>
        )}
        {stories.length > 1 && (
          <div className="region-story-more">
            <h4>More about {place.name}</h4>
            {stories.map((one, index) => <button key={one.id} type="button" aria-pressed={index === chosen} onClick={() => setChosen(index)}>{one.label}</button>)}
          </div>
        )}
        {nearest.length > 0 && (
          <div className="region-story-more">
            <h4>Nearest from here</h4>
            {nearest.map(one => <button key={one.id} type="button" onClick={() => go(one.id)}>{one.name}</button>)}
          </div>
        )}
        <Link to={`/wisdom/region/${place.id}`} className={`region-story-page ${QUIET_LINK}`}>Open the page on {place.name}</Link>
      </div>
    </div>
  );
};

export default RegionStory;

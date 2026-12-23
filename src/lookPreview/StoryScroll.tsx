import React from 'react';
import { useScrollStage } from './useScrollStage';
import './looks.css';

const AT = '/read/porcelain-and-tea/';
type Panel = { photo: string; alt: string } | { words: React.ReactNode; wide?: boolean };
const PANELS: Panel[] = [
  { photo: 'portrait.jpg', alt: 'Yan Jinwen in his shop' },
  { words: <><h1 className="unroll-title">Porcelain<br />and Tea</h1><p className="unroll-say">“Nine out of ten old things are damaged. But I think these are all marks of history.”</p><p className="unroll-by">Yan Jinwen 严金文</p></>, wide: true },
  { photo: 'gold-mended-bowl.jpg', alt: 'A bowl mended with a gold seam' },
  { photo: 'setting-cups.jpg', alt: 'Setting out cups' },
  { words: <><span className="unroll-han" lang="zh">缘分</span><p className="unroll-say">“It’s probably a kind of fate.”</p></> },
  { photo: 'stapled-bowl-grasses.jpg', alt: 'A stapled bowl before dry grasses' },
  { photo: 'kettle-over-charcoal.jpg', alt: 'A kettle over charcoal' },
  { words: <p className="unroll-title">Tea is like an invisible language.</p>, wide: true },
  { photo: 'cup-on-wood.jpg', alt: 'A cup of tea on wood' },
  { photo: 'by-the-stream.jpg', alt: 'Tea by a stream' },
];

/** The story's opening unrolled sideways like a handscroll as the reader scrolls; the whole story reads down below it. */
export const StoryScroll: React.FC = () => {
  const section = useScrollStage<HTMLElement>((progress, root) => {
    const sheet = root.querySelector<HTMLElement>('.unroll-sheet');
    const stage = root.querySelector<HTMLElement>('.unroll-stage');
    if (!sheet || !stage) return;
    const run = Math.max(0, sheet.scrollWidth - stage.clientWidth);
    // One pixel down the page moves the scroll one pixel along.
    root.style.setProperty('--unroll-run', `${run}px`);
    sheet.style.transform = `translate3d(${-progress * run}px,0,0)`;
  });
  return (
    <section ref={section} className="unroll" aria-label="Porcelain and Tea">
      <div className="unroll-stage">
        <div className="unroll-sheet">
          {PANELS.map((panel, index) => 'photo' in panel
            ? <img key={panel.photo} className="unroll-photo" src={`${AT}${panel.photo}`} alt={panel.alt} fetchPriority={index < 3 ? 'high' : 'low'} />
            : <div key={index} className="unroll-words" data-wide={panel.wide ? '' : undefined}>{panel.words}</div>)}
        </div>
      </div>
    </section>
  );
};

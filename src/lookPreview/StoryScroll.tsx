import React from 'react';
import { LabelStockFilter } from '../components/shared/LabelStockFilter';
import { TEA_PLATE_CLASS, TEA_PLATE_TITLE_CLASS } from '../components/shared/teaPlate';
import { porcelainAndTea as story } from '../pages/read/conversation/pieces/porcelainAndTea';
import { ease } from './dayScenes';
import { useScrollStage } from './useScrollStage';
import './looks.css';

/**
 * A story's two opening cards, set like the tea card in the shop: what it is and
 * who it is with, then a picture with his words. One scroll turns them: the
 * picture goes sideways as the words go up. Then the story begins.
 */
export const StoryScroll: React.FC = () => {
  const section = useScrollStage<HTMLElement>((progress, root) => {
    root.style.setProperty('--turn', String(ease((progress - 0.1) / 0.8)));
    root.querySelectorAll<HTMLElement>('.opening-words > *').forEach((el, index) => { el.inert = (progress > 0.5) !== (index === 1); });
  });
  return (
    <section ref={section} className="opening" aria-label="Porcelain and Tea">
      <div className="opening-stage">
        <div className="opening-card">
          <div className="opening-photos">
            <img src={`${story.images}portrait.jpg`} alt="Yan Jinwen in his shop" fetchPriority="high" />
            <img src={`${story.images}gold-mended-bowl.jpg`} alt="A bowl mended with a gold seam" />
          </div>
          <div className="opening-words">
            <header className={`${TEA_PLATE_CLASS} label-plate--tea`} data-tea-class="" data-tea-vintage="">
              <LabelStockFilter />
              <span aria-hidden="true" className="label-plate__stock" /><span aria-hidden="true" className="label-plate__veil" />
              <h1 className={TEA_PLATE_TITLE_CLASS}>{story.title.join(' ')}</h1>
              <p className="tea-plate__pinyin plate-ink-sec">With {story.subject.name}</p>
              <p lang="zh" className="tea-plate__han plate-ink-han font-calligraphy" style={{ '--han-n': 3 } as React.CSSProperties}>{story.subject.nameCn}</p>
              <p className="opening-about plate-ink-body">{story.dek}</p>
              <p className="label-plate__edge label-plate__edge--class"><span>Story</span><span className="label-plate__rule" aria-hidden="true" /></p>
              <p className="label-plate__edge label-plate__edge--vintage"><span className="label-plate__rule" aria-hidden="true" /><span>By {story.author.name}</span></p>
            </header>
            <blockquote className="opening-quote">
              <p>“Nine out of ten old things are damaged. But I think these are all marks of history.”</p>
              <footer>{story.subject.name}</footer>
            </blockquote>
          </div>
        </div>
      </div>
    </section>
  );
};

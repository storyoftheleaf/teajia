/**
 * /wisdom/yixing-pots, and /wisdom/yixing-pots/:id for one story. Old Yixing
 * teapots: where they were found, how far they traveled, who copied them and
 * what they sell for. Each story opens with what to look for on a pot, and the
 * telling comes after. The words live in
 * data/tea-wisdom-source/yixing-pot-stories.json.
 */
import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useParams } from 'react-router-dom';
import file from '../../../data/tea-wisdom-source/yixing-pot-stories.json';
import { yixingClayHref } from '../../wisdom/yixingClays';
import { NamedParagraphs } from './NamedText';
import {
  AXIS_INDENT, CELL, FACT, HoldingNotFound, HoldingRow, IndexList, Invitation, MEASURE, PAGE, PageHead,
  QUIET_LINK, SPACE, SectionHead, WisdomSubNav,
} from './wisdomShared';

const ROOT = '/wisdom/yixing-pots';
const STORIES = file.groups.flatMap(group => group.stories);
type PotStory = (typeof STORIES)[number];

const Prose: React.FC<{ label: string; paragraphs: string[] }> = ({ label, paragraphs }) => (
  <section aria-label={label} className={SPACE.section}>
    <SectionHead label={label} />
    <div className={`${MEASURE} ${AXIS_INDENT}`}>
      <NamedParagraphs texts={paragraphs} className={`${FACT} m-0 [&+p]:mt-4`} />
    </div>
  </section>
);

const Story: React.FC<{ story: PotStory }> = ({ story }) => {
  const next = STORIES[STORIES.indexOf(story) + 1];
  return (
    <>
      <PageHead kind="Old Yixing teapots" title={story.title} aka={story.when} note={story.teaser} />
      {'photo' in story && story.photo && (
        <figure className={`mt-7 mb-0 mx-0 ${MEASURE}`}>
          <img src={story.photo.src} width={story.photo.width} height={story.photo.height} alt={story.photo.alt} className="block w-full h-auto rounded-md" />
          <figcaption className={`${CELL} mt-2.5`}>{story.photo.caption}</figcaption>
        </figure>
      )}
      <Prose label="What to look for" paragraphs={[story.look]} />
      <Prose label="The story" paragraphs={story.story} />
      <Prose label="How we know" paragraphs={[story.how]} />
      <section aria-label="Sources" className={SPACE.section}>
        <SectionHead label="Sources" />
        <ul className={`list-none m-0 p-0 ${MEASURE} ${AXIS_INDENT}`}>
          {story.sources.map(source => (
            <li key={source.name} className={`${CELL} py-1.5`}>
              <a className={`${QUIET_LINK} tap-target`} href={source.href}>{source.name}</a>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="More stories" className={SPACE.section}>
        <SectionHead label={next ? 'Next' : 'All the stories'} />
        <IndexList>
          {next && <HoldingRow to={`${ROOT}/${next.id}`} name={next.title} cells={[next.when]} note={next.teaser} />}
          <HoldingRow to={ROOT} name="See all the stories" />
        </IndexList>
      </section>
    </>
  );
};

const YixingPotsPage: React.FC = () => {
  const { id } = useParams();
  const story = STORIES.find(entry => entry.id === id);
  if (id && !story) {
    return <HoldingNotFound section="overview" heading="No such story" backTo={ROOT} backLabel="See all the stories" subject="Old Yixing teapots" />;
  }
  return (
    <article className={PAGE}>
      <Helmet>
        <title>{`${story ? `${story.title} · ` : ''}Old Yixing teapots · Teajia`}</title>
        <meta name="description" content={story?.teaser ?? file.description} />
      </Helmet>
      <WisdomSubNav active="overview" />
      <div className="mt-7">
        {story ? <Story story={story} /> : (
          <>
            <PageHead kind="Teaware" title="Old Yixing teapots" chineseName="宜兴老壶" note={file.description} />
            {file.groups.map(group => (
              <section key={group.title} aria-label={group.title} className={SPACE.section}>
                <SectionHead label={group.title} />
                <IndexList>
                  {group.stories.map(entry => (
                    <HoldingRow key={entry.id} to={`${ROOT}/${entry.id}`} name={entry.title} cells={[entry.when]} note={entry.teaser} />
                  ))}
                </IndexList>
              </section>
            ))}
            <section aria-label="The clay" className={SPACE.section}>
              <SectionHead label="The clay" />
              <IndexList>
                <HoldingRow to={yixingClayHref()} name="Yixing clay" note="The colors it takes in the fire, and the teas people pour in it." />
              </IndexList>
            </section>
          </>
        )}
      </div>
      <Invitation subject={story?.title ?? 'Old Yixing teapots'} />
    </article>
  );
};

export default YixingPotsPage;

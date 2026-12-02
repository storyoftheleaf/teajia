import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import { Icons } from '../../components/Icons';
import { BAR_WORDS } from '../../components/navSections';
import {
  ActionBand, Band, BandDrawing, BandLine, BandList, BandPhoto, BandRun, CoverBand, SplitBand, TeaSpaceRoot,
} from '../../components/teaSpace/TeaSpaceBands';
import { RoomPlan, TeaTableDrawing, TwoCupsDrawing } from '../../components/teaSpace/drawings';

/**
 * /tea-houses/ideas: ideas for making a tea space of your own, the "Make
 * your own" row of Tea spaces (2026-12-02). Built from the tea space bands
 * (src/components/teaSpace/): the cover, the five things that matter first as
 * numbered bands alternating drawing and photograph, what to leave out, how
 * to brew there, then Open a tea space for someone who wants more.
 *
 * PLACEHOLDER WORDS: every line on this page is a draft written for Adrian
 * to replace with his own (todo/ux-upgrade/home-links.json, spaces-0 and
 * create-3). They replaced the old Craft "Six Tea Spaces" piece. The old
 * /read/lessons?v=spaces address forwards here.
 */

const FIRST_THINGS: { title: string; line: string; media: React.ReactNode }[] = [
  {
    title: 'A table at the right height',
    line: 'Sit where you will sit, then look at your hands. The table should meet them without you reaching up or bending down, so you can pour with your elbows at rest. A low table and a cushion on the floor works, and so does an ordinary table and a chair.',
    media: <BandDrawing wide><TeaTableDrawing /></BandDrawing>,
  },
  {
    title: 'A kettle',
    line: 'Any kettle that boils clean water is enough to begin with. Keep it within reach of where you sit, so you are not getting up between pours. Later you may want one that pours slowly and stops exactly where you want it to.',
    media: <BandPhoto src="/read/porcelain-and-tea/kettle-over-charcoal.jpg" position="40% 62%" />,
  },
  {
    title: 'A few cups',
    line: 'Two or three small cups are plenty, the kind with no handle that sits in your fingers. Small cups mean small pours, and many of them. Keep one more cup than the number of people you usually sit with.',
    media: <BandDrawing small><TwoCupsDrawing /></BandDrawing>,
  },
  {
    title: 'Light',
    line: 'Put the table where daylight falls, near a window if you can, so you can see the colour of the tea in the cup. In the evening, one low lamp to the side is kinder than a light overhead.',
    media: <BandPhoto src="/start/practice-row-3.webp" position="50% 50%" />,
  },
  {
    title: 'Quiet',
    line: 'Choose the corner where the house is quietest, away from the door everyone walks through. You should be able to hear the water start to boil.',
    media: <BandDrawing small><RoomPlan kind="quiet" /></BandDrawing>,
  },
];

const LEAVE_OUT = [
  'Clutter. Keep on the table only what one session needs, and put the rest away on a shelf.',
  'Screens. Leave the phone in another room, or face down and silent, and keep the television out of sight.',
  'Too many teas at once. Have two or three open and finish them before you open more.',
  'Anything you have to set up every time. If it takes longer than boiling the water, it will keep you from sitting down.',
];

export default function TeaSpaceIdeasPage() {
  const navigate = useNavigate();
  return (
    <TeaSpaceRoot testId="tea-space-ideas" padNav>
      <Helmet>
        <title>Ideas for your own space · Teajia</title>
        <meta
          name="description"
          content="Making a tea corner at home: a table at the right height, a kettle, a few cups, light and quiet, and what to leave out."
        />
      </Helmet>

      <CoverBand
        src="/start/open-a-space-row-2.webp"
        position="50% 60%"
        back={
          <button
            type="button"
            onClick={() => navigate('/tea-houses')}
            className="tap-target flex items-center gap-2 px-3 text-tea-text-sec hover:text-tea-text transition-colors duration-200"
          >
            <Icons.ChevronLeft className="w-4 h-4" />
            <span className="text-ui-13">{BAR_WORDS.houses}</span>
          </button>
        }
        kicker="Make your own"
        title="Ideas for your"
        italic="own space"
        lede="A tea space at home can be one corner of one room. It needs less than you think, and it gets better the more you sit in it."
      />

      <Band drawn centered kicker="What matters first" heading="Five things, then sit down">
        <BandLine>Start with these. Everything else can wait until you have made tea there a few times and know what you miss.</BandLine>
      </Band>

      <BandRun>
        {FIRST_THINGS.map((thing, i) => (
          <SplitBand key={thing.title} numeral={i + 1} title={thing.title} media={thing.media}>
            <BandLine>{thing.line}</BandLine>
          </SplitBand>
        ))}
        <SplitBand
          kicker="Less is the point"
          title="What to leave out"
          level={2}
          media={<BandPhoto src="/start/discover-row-2.webp" position="50% 52%" />}
        >
          <BandList items={LEAVE_OUT} />
        </SplitBand>
        <SplitBand
          kicker="When you brew"
          title="Make it gongfu"
          level={2}
          media={<BandPhoto src="/read/porcelain-and-tea/pouring.jpg" position="50% 64%" />}
        >
          <BandLine>
            Gongfu is a small pot or a gaiwan, a good amount of leaf for its size, and many short steeps. You pour each steep into the cups straight away and drink it while it is hot, then pour the water again. A session can run to ten steeps or more, and each one tastes a little different.
          </BandLine>
          <BandLine>
            You do not need a tray with a drain to start. A bowl for the water you pour away does the same job.
          </BandLine>
        </SplitBand>
      </BandRun>

      <ActionBand
        src="/start/open-a-space-row-1.webp"
        position="50% 55%"
        kicker="When you want more"
        title="Open a"
        italic="tea space"
        line="For a room made for tea, from a corner of a home to a space for many people, Adrian designs it with you."
        to="/advise"
        testId="ideas-open-a-tea-space"
      />
    </TeaSpaceRoot>
  );
}

import React from 'react';
import { Link } from 'react-router-dom';
import { BandDrawing, BandImage, BandKicker, BandLine, BandPhoto, BandRun, SplitBand } from './TeaSpaceBands';
import { PhotoCard, PHOTO_CARD_IMG } from '../shared/PhotoCard';
import { ROMAN_LOWER } from '../../pages/start/startWays';
import { SpaceGlyph } from './drawings';
import { isTeajiaWork, useTeaSpaces, type PublicTeaSpace } from '../../lib/teaHousesApi';
import { mediaUrl } from '../../lib/mediaUrl';
import { teaSpacePath } from '../../pages/teaHouses/teaSpacePath';

/**
 * The shown tea spaces as a walk through rooms: one split band per space, its
 * cover photograph, its area, its name, one line on its look and whose it is,
 * each opening the space's own page (TeaSpacePage). Photograph and words swap
 * sides band by band on desktop. One part for every page that shows the rooms:
 * Tea table (/tea-table), the tea spaces page (/tea-houses), and, as `work`,
 * the spaces Teajia set up (Offerings at /advise). No words of its own beyond
 * the two short links: every line is the space's record.
 */

/** What the shown spaces split into: rooms to sit in, and Teajia's work at houses of their own. */
export function useTeaSpaceRooms() {
  const spaces = useTeaSpaces();
  const shown = spaces.data?.spaces ?? [];
  return {
    /** Rooms where tables happen. Teajia's own work is not a place to ask for a seat. */
    rooms: shown.filter(space => !isTeajiaWork(space)),
    /** Teajia's work at houses of their own (Intaaya first). */
    work: shown.filter(isTeajiaWork),
    settled: spaces.isFetched,
  };
}

const TeaSpaceRoomBand: React.FC<{ space: PublicTeaSpace; work?: boolean }> = ({ space, work }) => {
  const line = work ? space.teajia ?? space.line : space.line;
  return (
    <SplitBand
      kicker={(work ? ['Set up by Teajia', space.area] : [space.area]).filter(Boolean).join(' · ') || undefined}
      title={<Link to={teaSpacePath(space.id)} className="tap-target">{space.name}</Link>}
      level={2}
      photoFirst
      media={space.photos[0]
        ? <BandPhoto src={mediaUrl(space.photos[0])} />
        : <BandDrawing><SpaceGlyph kind="home" /></BandDrawing>}
    >
      <div data-testid={work ? 'teajia-work-band' : 'tea-spaces-space'}>
        {line && <BandLine>{line}</BandLine>}
        {!work && (space.keeper ? (
          <p className="tsb-meta">A space of {space.keeper}</p>
        ) : space.served_by && (
          <p className="tsb-meta">
            A space of{' '}
            <Link to={`/people/${encodeURIComponent(space.served_by.slug)}`} className="tap-target inline-flex items-center underline underline-offset-4">
              {space.served_by.name}
            </Link>
          </p>
        ))}
        <p className="tsb-meta">
          <Link to={teaSpacePath(space.id)} className="tap-target inline-flex items-center">See the space</Link>
        </p>
      </div>
    </SplitBand>
  );
};

/** The run of room bands. Inside another `BandRun`, pass `bare` so the sides keep swapping with the bands around them. */
export const TeaSpaceRoomBands: React.FC<{ spaces: readonly PublicTeaSpace[]; work?: boolean; bare?: boolean }> = ({ spaces, work, bare }) => {
  if (spaces.length === 0) return null;
  const bands = spaces.map(space => <TeaSpaceRoomBand key={space.id} space={space} work={work} />);
  return bare ? <>{bands}</> : <BandRun>{bands}</BandRun>;
};

/** The spaces Teajia set up, read from the records; nothing while there are none. */
export const TeajiaWorkBands: React.FC<{ bare?: boolean }> = ({ bare }) => {
  const { work } = useTeaSpaceRooms();
  return <TeaSpaceRoomBands spaces={work.filter(space => space.photos[0])} work bare={bare} />;
};

/**
 * The rooms as a row of photograph doors (Tea table, Adrian 2026-12-07: "hard
 * to know which one to click on"): each room one card, the whole card its
 * link, its name and line over the picture and Enter always shown. Tall
 * cards, so the eye looks into each room. One across on a phone, two on a
 * tablet, three from desktop.
 */
export const TeaSpaceRoomCards: React.FC<{
  spaces: readonly PublicTeaSpace[];
  kicker?: React.ReactNode;
  heading?: React.ReactNode;
  headingId?: string;
  line?: React.ReactNode;
}> = ({ spaces, kicker, heading, headingId, line }) => {
  if (spaces.length === 0) return null;
  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-10">
      {(kicker || heading) && (
        <header className="mb-8 lg:mb-10">
          {kicker && <BandKicker>{kicker}</BandKicker>}
          {heading && <h2 id={headingId} className="tsb-heading">{heading}</h2>}
          {line && <BandLine>{line}</BandLine>}
        </header>
      )}
      <nav aria-labelledby={headingId} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {spaces.map((space, index) => (
          <PhotoCard
            key={space.id}
            to={teaSpacePath(space.id)}
            testId="tea-spaces-space"
            heightClass="h-[var(--room-card-h)] lg:h-[var(--room-card-h-lg)]"
            numeral={ROMAN_LOWER[index]}
            kicker={space.area ?? undefined}
            title={space.name}
            line={space.line}
            cueShown
            lightShade
            photo={(
              <span className="absolute inset-0 -z-20 overflow-hidden bg-tea-surface">
                {space.photos[0]
                  ? <span className={`block h-full w-full ${PHOTO_CARD_IMG}`}><BandImage src={mediaUrl(space.photos[0])} alt={space.name} /></span>
                  : <span className="flex h-full w-full items-center justify-center"><SpaceGlyph kind="home" /></span>}
              </span>
            )}
          />
        ))}
      </nav>
    </div>
  );
};

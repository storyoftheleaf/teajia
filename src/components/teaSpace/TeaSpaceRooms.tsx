import React from 'react';
import { Link } from 'react-router-dom';
import { BandDrawing, BandLine, BandPhoto, BandRun, SplitBand } from './TeaSpaceBands';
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

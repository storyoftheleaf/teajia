import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { BAR_WORDS } from '../../components/navSections';
import {
  ActionBand, Band, BandDoors, BandDrawing, isBandFilm, BandImage, BandLine, BandPhoto, BandRows, BandRun, CoverBand, SplitBand, TeaSpaceRoot, type BandDoorPicture,
} from '../../components/teaSpace/TeaSpaceBands';
import { KettleDrawing, RoomPlan, ShelfDrawing, SpaceGlyph, TeaTableDrawing, TwoCupsDrawing } from '../../components/teaSpace/drawings';
import { isTeajiaWork, useTeaHouseWork, useTeaSpaces } from '../../lib/teaHousesApi';
import { mediaUrl } from '../../lib/mediaUrl';
import { teaSpacePath } from './teaSpacePath';
import { HOST_TABLE_PATH } from '../../hooks/useMayHost';
import { useWwtOption, WWT_NAME } from '../../lib/wwtPreview';

/**
 * The tea spaces page, /tea-houses (tea spaces, step 3, todo/plans/tea-spaces.md).
 *
 * Adrian: "Let's focus on the spaces, not the houses. Because anyone can own a
 * space." Nothing ranks them.
 *
 * Adrian, 2026-12-04: "Tea spaces are places inside of people's houses or
 * places inside of tea houses... This will never show the location, just how
 * beautiful the place is. A little bit around the design aesthetic, the
 * concept, and it can link to whose space it is." Its area shows, never the
 * point ("It's the area, not the point"). So the page is a walk
 * through rooms (option 1, "The rooms"): one band per shown space, its
 * photograph, its name, one line on its look and whose it is, each opening
 * the space's own page (TeaSpacePage). Then making a space of your own, then
 * every Tea spaces page in three rows: Visit, Make your own, Work with Teajia.
 *
 * Built from the tea space bands (src/components/teaSpace/, 2026-12-02): the
 * cover photograph full-bleed with the title over it, the houses beside a
 * photograph, then each row as a band of doors, every door a photograph or a
 * line drawing, the two in turn.
 */
/** The cover photograph at the top of the page. */
const COVER_PHOTO = '/photos/tea-houses/cover.webp';


/** Each door's picture, photograph and drawing in turn along a row. */
const DOOR_PICTURES: Record<string, BandDoorPicture> = {
  '/tea-houses/visit': { photo: '/start/open-a-space-cover.webp', position: '50% 45%' },
  '/spaces': { drawing: <TwoCupsDrawing /> },
  '/find-a-table': { photo: '/read/porcelain-and-tea/cup-on-wood.jpg', position: '50% 50%' },
  '/tea-houses/ideas': { photo: '/start/new-to-tea-row-3.webp', position: '50% 55%' },
  '/advise': { drawing: <RoomPlan kind="quiet" /> },
  '/for-your-space': { photo: '/start/business-cover.webp', position: '50% 60%' },
  '/store-launch-playbook': { drawing: <ShelfDrawing /> },
  '/tea-houses/build': { photo: '/read/porcelain-and-tea/pouring.jpg', position: '50% 64%' },
  '/tea-houses/work': { drawing: <TeaTableDrawing /> },
};
const FALLBACK_PICTURE: BandDoorPicture = { drawing: <KettleDrawing /> };

/** Where a person makes and writes their own tea space: their hosting page, at Your tea space. */
const OWN_SPACE_PATH = HOST_TABLE_PATH;

/** "Tea spaces" set as "Tea" and an italic gold "spaces". */
function splitTitle(words: string): { title: string; italic?: string } {
  const cut = words.lastIndexOf(' ');
  return cut > 0 ? { title: words.slice(0, cut), italic: words.slice(cut + 1) } : { title: words };
}

export default function TeaHousesOverviewPage() {
  const work = useTeaHouseWork();
  const spaces = useTeaSpaces();
  const hasWork = (work.data?.houses.length ?? 0) > 0;
  const houses = spaces.data?.houses ?? [];
  // Teajia's work at a house of its own shows as a door under Work with Teajia, not as a room to sit in.
  const shownSpaces = spaces.data?.spaces ?? [];
  const ownSpaces = shownSpaces.filter(space => !isTeajiaWork(space));
  const workSpaces = shownSpaces.filter(isTeajiaWork);
  // Every Tea spaces page is listed here, in three rows, so none is found
  // only from a side link (site map, 2026-12-02). The row names are
  // placeholders until Adrian names them.
  const rows: { label: string; doors: { to: string; label: string }[] }[] = [
    {
      label: 'Visit',
      doors: [
        { to: '/tea-houses/visit', label: 'Visit a tea space' },
        { to: '/spaces', label: 'Places to sit with tea' },
        { to: '/find-a-table', label: 'Find a table near you' },
      ],
    },
    {
      label: 'Make your own',
      doors: [{ to: '/tea-houses/ideas', label: 'Ideas for your own space' }],
    },
    {
      label: 'Work with Teajia',
      doors: [
        // The design offer, reachable from Create (home board, create-1).
        { to: '/advise', label: 'Open a tea space' },
        { to: '/for-your-space', label: 'Tea for your business' },
        { to: '/store-launch-playbook', label: 'Open a tea shop' },
        ...workSpaces.map(space => ({ to: teaSpacePath(space.id), label: space.name })),
        ...(hasWork ? [
          { to: '/tea-houses/build', label: 'Build one with me' },
          { to: '/tea-houses/work', label: 'Houses I have worked on' },
        ] : []),
      ],
    },
  ];
  const title = BAR_WORDS.houses;
  // Preview (?wwt=1|2, src/lib/wwtPreview.ts): the offer at the top of the page.
  const wwt = useWwtOption();
  const workPhoto = workSpaces.find(space => space.photos[0])?.photos[0];
  // Visit's own door picture is the room at Intaaya too, so the choice shows a room to sit in beside it.
  const visitPhoto = ownSpaces.find(space => space.photos[0] && !isBandFilm(space.photos[0]))?.photos[0];
  const workDoorPictures: Record<string, BandDoorPicture> = wwt
    ? Object.fromEntries(workSpaces.filter(space => space.photos[0]).map(space => [teaSpacePath(space.id), { photo: mediaUrl(space.photos[0]) }]))
    : {};

  return (
    <TeaSpaceRoot testId="tea-houses-overview" revealDeps={[houses.length, ownSpaces.length, hasWork]} padNav>
      <Helmet><title>{`${title} · Teajia`}</title></Helmet>

      {/* The page's cover: Adrian's own tea space photograph, the same one on home's Create door (2026-12-02). */}
      <CoverBand
        lede="Rooms made for sitting with tea, in homes and in tea houses."
        media={(
          <BandImage
            src={COVER_PHOTO}
            alt="A tea space open to a stone garden: a low wooden table on tatami, a kettle and cups set out in the afternoon light"
            position="62% 50%"
            eager
            testId="tea-spaces-cover"
          />
        )}
        {...splitTitle(title)}
      />

      {/* Option 1: the offer as the first band under the cover, with the work at Intaaya as its photograph. */}
      {wwt === 1 && (
        <BandRun>
          <SplitBand
            kicker={WWT_NAME}
            title={<Link to="/advise" className="tap-target">Open a tea space</Link>}
            level={2}
            media={workPhoto ? <BandPhoto src={mediaUrl(workPhoto)} /> : <BandDrawing><RoomPlan kind="quiet" /></BandDrawing>}
          >
            <div data-testid="tea-spaces-work-top">
              <BandLine>Every tea space starts with a conversation about who it is for.</BandLine>
              <p className="tsb-meta">
                <Link to="/advise" className="tap-target inline-flex items-center">How a space comes together</Link>
              </p>
            </div>
          </SplitBand>
        </BandRun>
      )}

      {/* Option 2: the page opens on a choice of its two halves. */}
      {wwt === 2 && (
        <Band label={title} testId="tea-spaces-halves">
          <BandDoors
            doors={[
              { to: '/tea-houses/visit', label: 'Visit', picture: visitPhoto ? { photo: mediaUrl(visitPhoto) } : DOOR_PICTURES['/tea-houses/visit'] },
              { to: '/advise', label: WWT_NAME, picture: workPhoto ? { photo: mediaUrl(workPhoto) } : DOOR_PICTURES['/advise'] },
            ]}
          />
        </Band>
      )}

      {/* The rooms: one band per shown space, photograph and words swapping sides on desktop. */}
      {ownSpaces.length > 0 && (
        <BandRun>
          {ownSpaces.map(space => (
            <SplitBand
              key={space.id}
              kicker={space.area ?? undefined}
              title={<Link to={teaSpacePath(space.id)} className="tap-target">{space.name}</Link>}
              level={2}
              media={space.photos[0]
                ? <BandPhoto src={mediaUrl(space.photos[0])} />
                : <BandDrawing><SpaceGlyph kind="home" /></BandDrawing>}
            >
              <div data-testid="tea-spaces-space">
                {space.line && <BandLine>{space.line}</BandLine>}
                {space.keeper ? (
                  <p className="tsb-meta">A space of {space.keeper}</p>
                ) : space.served_by && (
                  <p className="tsb-meta">
                    A space of{' '}
                    <Link to={`/people/${encodeURIComponent(space.served_by.slug)}`} className="tap-target inline-flex items-center underline underline-offset-4">
                      {space.served_by.name}
                    </Link>
                  </p>
                )}
                <p className="tsb-meta">
                  <Link to={teaSpacePath(space.id)} className="tap-target inline-flex items-center">See the space</Link>
                </p>
              </div>
            </SplitBand>
          ))}
        </BandRun>
      )}

      {houses.length > 0 && (
        <Band heading="Tea houses and their spaces" headingId="tea-spaces-houses-heading" testId="tea-spaces-houses">
          <BandRows>
            {houses.map(house => (
              <li key={house.slug}>
                <article data-testid="tea-spaces-house">
                  <h3 className="tsb-way-title">
                    <Link to={`/tea-houses/work/${encodeURIComponent(house.slug)}`} className="tap-target inline-flex items-center">{house.name}</Link>
                  </h3>
                  {house.spaces.length > 0 && (
                    <ul className="tsb-names">
                      {house.spaces.map(name => <li key={name}>{name}</li>)}
                    </ul>
                  )}
                </article>
              </li>
            ))}
          </BandRows>
        </Band>
      )}

      {/* Anyone can make a space of their own: on their own page, under Your tea space. */}
      <ActionBand
        src="/photos/tea-spaces/round-window.webp"
        position="50% 50%"
        kicker="Anyone can"
        title="Make a space"
        italic="of your own"
        line="A corner of a room is enough. Name it, add photographs, and say what it is for."
        to={OWN_SPACE_PATH}
        testId="tea-spaces-make-own"
      />

      {rows.map(row => (
        <Band key={row.label} heading={row.label} label={row.label} testId="tea-spaces-row">
          <BandDoors
            doors={row.doors.map(door => ({ ...door, picture: DOOR_PICTURES[door.to] ?? workDoorPictures[door.to] ?? FALLBACK_PICTURE }))}
          />
        </Band>
      ))}
    </TeaSpaceRoot>
  );
}

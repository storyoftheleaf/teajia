import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { BAR_WORDS } from '../../components/navSections';
import {
  Band, BandDoors, BandImage, BandPhoto, BandRows, BandRun, CoverBand, SplitBand, TeaSpaceRoot, type BandDoorPicture,
} from '../../components/teaSpace/TeaSpaceBands';
import { KettleDrawing, RoomPlan, ShelfDrawing, TeaTableDrawing, TwoCupsDrawing } from '../../components/teaSpace/drawings';
import { useTeaHouseWork, useTeaSpaces } from '../../lib/teaHousesApi';

/**
 * The tea spaces page, /tea-houses (tea spaces, step 3, todo/plans/tea-spaces.md).
 *
 * Adrian: "Let's focus on the spaces, not the houses. Because anyone can own a
 * space." One page of spaces: a tea house he shows sits under its own name
 * with the spaces inside it, and a host's own tea space appears once they turn
 * it on, by its area only, with who serves there. Nothing ranks them.
 *
 * Until his own house is shown, it stands first as a placeholder, one house
 * with two spaces, plainly marked for him to replace (his words: placeholders
 * never hold a build). Below it, every Tea spaces page in three rows: Visit,
 * Make your own, Work with Adrian.
 *
 * Built from the tea space bands (src/components/teaSpace/, 2026-12-02): the
 * cover photograph full-bleed with the title over it, the houses beside a
 * photograph, then each row as a band of doors, every door a photograph or a
 * line drawing, the two in turn.
 */
/** The cover photograph at the top of the page. */
const COVER_PHOTO = '/photos/tea-houses/cover.webp';

const PLACEHOLDER_HOUSE = {
  name: 'Adrian’s house',
  spaces: ['First tea space', 'Second tea space'],
};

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
  const ownSpaces = spaces.data?.spaces ?? [];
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
      label: 'Work with Adrian',
      doors: [
        // The design offer, reachable from Create (home board, create-1).
        { to: '/advise', label: 'Open a tea space' },
        { to: '/for-your-space', label: 'Tea for your business' },
        { to: '/store-launch-playbook', label: 'Open a tea shop' },
        ...(hasWork ? [
          { to: '/tea-houses/build', label: 'Build one with me' },
          { to: '/tea-houses/work', label: 'Houses I have worked on' },
        ] : []),
      ],
    },
  ];
  const title = BAR_WORDS.houses;
  const showPlaceholder = houses.length === 0 && spaces.isSuccess;

  return (
    <TeaSpaceRoot testId="tea-houses-overview" revealDeps={[houses.length, ownSpaces.length, hasWork]} padNav>
      <Helmet><title>{`${title} · Teajia`}</title></Helmet>

      {/* The page's cover: Adrian's own tea space photograph, the same one on home's Create door (2026-12-02). */}
      <CoverBand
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

      <BandRun>
        <SplitBand
          title="Tea houses and their spaces"
          level={2}
          headingId="tea-spaces-houses-heading"
          media={<BandPhoto src="/start/open-a-space-row-1.webp" position="50% 55%" />}
        >
          <div data-testid="tea-spaces-houses">
            <BandRows>
              {showPlaceholder && (
                <li>
                  <article data-testid="tea-spaces-placeholder">
                    <h3 className="tsb-way-title">{PLACEHOLDER_HOUSE.name} <span className="tsb-dim">(placeholder)</span></h3>
                    <ul className="tsb-names">
                      {PLACEHOLDER_HOUSE.spaces.map(name => (
                        <li key={name}>{name} <span className="tsb-dim">(placeholder)</span></li>
                      ))}
                    </ul>
                  </article>
                </li>
              )}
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
          </div>
        </SplitBand>
      </BandRun>

      {ownSpaces.length > 0 && (
        <Band drawn heading="At a host’s own table" headingId="tea-spaces-own-heading" testId="tea-spaces-own">
          <BandRows>
            {ownSpaces.map(space => (
              <li key={space.id} data-testid="tea-spaces-space">
                <p className="tsb-way-title">{space.area}</p>
                {space.served_by && (
                  <p className="tsb-meta">
                    Served by{' '}
                    <Link to={`/people/${encodeURIComponent(space.served_by.slug)}`} className="tap-target inline-flex items-center">
                      {space.served_by.name}
                    </Link>
                  </p>
                )}
              </li>
            ))}
          </BandRows>
        </Band>
      )}

      {rows.map(row => (
        <Band key={row.label} heading={row.label} label={row.label} testId="tea-spaces-row">
          <BandDoors
            doors={row.doors.map(door => ({ ...door, picture: DOOR_PICTURES[door.to] ?? FALLBACK_PICTURE }))}
          />
        </Band>
      ))}
    </TeaSpaceRoot>
  );
}

import { Helmet } from 'react-helmet-async';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BAR_WORDS } from '../../components/navSections';
import { TEA_SPACES_TITLE } from '../../lib/teaHouses';
import { Icons } from '../../components/Icons';
import {
  ActionBand, Band, BandDrawing, BandImage, BandKicker, BandLine, BandPhoto, BandRun, CoverBand, SplitBand, TeaSpaceRoot,
} from '../../components/teaSpace/TeaSpaceBands';
import { KettleDrawing, TeaTableDrawing, TwoCupsDrawing } from '../../components/teaSpace/drawings';
import {
  SpaceOwnerBar, SpacePhotoEditButton, SpacePhotos, SpaceWords, useSpacePhotoEdit, useTeaSpaceOwner,
} from '../../components/host/TeaSpacePageEditor';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { Button } from '../../components/shared/Button';
import { PhotoSheet } from '../../components/teaTable/PhotoSheet';
import { isBandFilm } from '../../components/teaSpace/TeaSpaceBands';
import { PageOutline } from '../../components/shared/SectionSkeleton';
import { useSignedIn } from '../../hooks/useMayHost';
import { mediaUrl } from '../../lib/mediaUrl';
import { yourTablePlaceOpen } from '../../lib/yourTablePlace';
import { isTeajiaWork, keeperLinkLabel, photosByPart, useTeaSpace, type PublicTeaSpace } from '../../lib/teaHousesApi';

/**
 * One tea space's own page, /tea-houses/space/:id (Adrian, 2026-12-04): "This
 * will never show the location, just how beautiful the place is. A little bit
 * around the design aesthetic, the concept, and it can link to whose space it
 * is." The cover photograph with its name and one line on its look; then the
 * owner's three answers, each beside one of their photographs (the room, the
 * table, how tea is poured here); the rest of the photographs; whose space it
 * is; and a seat. Its area shows ("It's the area, not the point"); never an
 * address or a map, which stay with guests the host says yes to.
 *
 * Its owner edits it here, on the page as people will see it (Adrian,
 * 2026-12-04: "It should look basically how it's gonna look for the public"):
 * the line and the answers are written in place, photographs dropped in, and
 * shown or not from the bar over it. `?as=guest` shows the owner the plain page.
 *
 * The worker answers the public only for a space its owner has shown
 * (worker/src/teaSpacePages.ts); the owner's own answer comes from /api/me.
 */

const ANSWERS = [
  { key: 'room', kicker: 'The room', short: 'The room', drawing: <TeaTableDrawing />, hint: 'What it is made of, the light, what you see from where you sit.' },
  { key: 'table', kicker: 'The table', short: 'The table', drawing: <TwoCupsDrawing />, hint: 'The table itself, and what is always on it.' },
  { key: 'pour', kicker: 'How tea is poured here', short: 'The pour', drawing: <KettleDrawing />, hint: 'The way a sit goes in this room.' },
] as const;

export default function TeaSpacePage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const query = useTeaSpace(id);
  const signedIn = useSignedIn();
  const owner = useTeaSpaceOwner(id, signedIn);
  const editing = owner.owned && params.get('as') !== 'guest';
  const photoEdit = useSpacePhotoEdit(owner);
  const own = editing ? owner.answer.data : undefined;
  // The owner sees their own words as they stand, shown or not; as a guest, only what the public sees.
  const space: PublicTeaSpace | undefined = own
    ? { ...(query.data?.space ?? { id, served_by: null }), id, name: own.name, area: own.area, ...own.page }
    : query.data?.space;
  const back = (
    <Link to="/tea-houses" className="tap-target flex items-center gap-2 px-3 font-sans text-ui-13 text-tea-text-sec transition-colors duration-200 hover:text-tea-text">
      <Icons.ChevronLeft className="h-4 w-4" aria-hidden="true" />
      {TEA_SPACES_TITLE}
    </Link>
  );

  if (query.isPending || (signedIn && owner.answer.isPending)) return <PageOutline />;
  if (!space) {
    return (
      <TeaSpaceRoot testId="tea-space-page" padNav>
        <Helmet><title>{`${TEA_SPACES_TITLE} · Teajia`}</title></Helmet>
        <Band heading="This space is not shown just now" centered>
          <LoadFailed sentence="Its owner may have taken it off for a while, or it could not be opened just now." onRetry={() => { void query.refetch(); }} />
          <p className="tsb-meta"><Link to="/tea-houses" className="tap-target inline-flex items-center underline underline-offset-4">Every tea space</Link></p>
        </Band>
      </TeaSpaceRoot>
    );
  }

  const [cover, ...rest] = space.photos;
  const answered = editing ? ANSWERS : ANSWERS.filter(answer => space[answer.key]);
  // Each answer takes the next photograph; the closing seat takes the last one
  // left after them (or the cover again, far from it, when none is left), and
  // whatever remains between shows as the gallery: no photograph shows twice
  // in a row.
  const beside = rest.slice(0, answered.length);
  const after = rest.slice(answered.length);
  // Read top to bottom every photograph has its part, so the closing seat takes the cover, far from it.
  const closing = (editing ? after[after.length - 1] : undefined) ?? cover ?? '/photos/tea-houses/cover.webp';
  const more = after.slice(0, -1);
  const served = space.served_by;
  // A space that is a house of its own (Adrian, 2026-12-06: the Intaaya
  // retreat's tea temple) is that house's, with its own links, not the
  // account's person; and no one else hosts at it from here.
  const keeper = space.keeper ?? null;
  const keeperLinks = space.keeper_links ?? [];
  const work = isTeajiaWork(space);
  const hostHere = !owner.owned && !work && yourTablePlaceOpen();

  return (
    <TeaSpaceRoot testId="tea-space-page" revealDeps={[space.id, editing]} padNav>
      <Helmet>
        <title>{`${space.name} · ${TEA_SPACES_TITLE} · Teajia`}</title>
        {space.line && <meta name="description" content={space.line} />}
      </Helmet>

      {editing && <SpaceOwnerBar owner={owner} placeId={id} />}

      <CoverBand
        src={cover ? mediaUrl(cover) : '/photos/tea-houses/cover.webp'}
        media={editing && cover ? (
          <>
            <BandImage src={mediaUrl(cover)} eager />
            <SpacePhotoEditButton editor={photoEdit} url={cover} label="the cover photograph" />
          </>
        ) : undefined}
        kicker={[work ? 'Set up by Teajia' : 'A tea space', space.area].filter(Boolean).join(' · ')}
        title={space.name}
        lede={editing
          ? <SpaceWords owner={owner} field="line" value={space.line} label="One line on its look" max={160}
              placeholder="One line on its look." className="tsp-edit-lede" testId="tea-space-edit-line" />
          : space.line ?? undefined}
        back={back}
      />

      {editing && (
        <Band kicker="Photographs" heading="The first is the cover" testId="tea-space-edit-photos">
          <SpacePhotos owner={owner} name={space.name} editor={photoEdit} />
        </Band>
      )}

      {!editing && <SpaceWalk space={space} parts={answered} photos={rest} />}

      {editing && answered.length > 0 && (
        <BandRun>
          {answered.map((answer, i) => (
            <SplitBand
              key={answer.key}
              title={answer.kicker}
              media={beside[i]
                ? <BandPhoto src={mediaUrl(beside[i])} media={editing ? (
                    <>
                      <BandImage src={mediaUrl(beside[i])} />
                      <SpacePhotoEditButton editor={photoEdit} url={beside[i]} label={`the photograph beside ${answer.kicker.toLowerCase()}`} />
                    </>
                  ) : undefined} />
                : <BandDrawing>{answer.drawing}</BandDrawing>}
            >
              {editing
                ? <SpaceWords owner={owner} field={answer.key} value={space[answer.key]} label={answer.kicker} max={600}
                    placeholder={answer.hint} className="tsb-line" testId={`tea-space-edit-${answer.key}`} />
                : <BandLine>{space[answer.key]}</BandLine>}
            </SplitBand>
          ))}
        </BandRun>
      )}

      {editing && more.length > 0 && (
        <Band label={`More of ${space.name}`} testId="tea-space-more">
          <ul className="tsp-gallery" aria-label={`Photographs of ${space.name}`}>
            {more.map(url => (
              <li key={url} className="tsp-gallery-photo">
                <BandImage src={mediaUrl(url)} />
                {editing && <SpacePhotoEditButton editor={photoEdit} url={url} label="this photograph" />}
              </li>
            ))}
          </ul>
        </Band>
      )}

      {space.teajia && (
        <Band kicker="With Teajia" testId="tea-space-teajia">
          <BandLine>{space.teajia}</BandLine>
        </Band>
      )}

      {(keeper || served || hostHere) && (
        <Band label={`Whose space ${space.name} is`} testId="tea-space-people" id="whose">
          <div className="tsp-people">
            {keeper ? (
              <div data-testid="tea-space-owner">
                <BandKicker>Whose space it is</BandKicker>
                <h2 className="tsb-heading">{keeper}</h2>
                {keeperLinks.map(url => (
                  <p key={url} className="tsb-meta">
                    <a href={url} target="_blank" rel="noopener noreferrer" className="tap-target inline-flex items-center underline underline-offset-4">
                      {keeperLinkLabel(url)}
                    </a>
                  </p>
                ))}
              </div>
            ) : served && (
              <div data-testid="tea-space-owner">
                <BandKicker>Whose space it is</BandKicker>
                <h2 className="tsb-heading">{served.name}</h2>
                <p className="tsb-meta">
                  <Link to={`/people/${encodeURIComponent(served.slug)}`} className="tap-target inline-flex items-center underline underline-offset-4">
                    Their page, and the tables they pour
                  </Link>
                </p>
              </div>
            )}
            {hostHere && (
              <div data-testid="tea-space-host-here">
                <BandKicker>Host here</BandKicker>
                <h2 className="tsb-heading">Pour at this space</h2>
                <p className="tsb-meta">
                  <Link to={`/account/host?space=${encodeURIComponent(id)}`} className="tap-target inline-flex items-center underline underline-offset-4">
                    Host a table here
                  </Link>
                </p>
                <p className="tsb-meta">It opens once {served?.name ?? 'its owner'} says yes.</p>
              </div>
            )}
          </div>
        </Band>
      )}

      {work ? (
        <ActionBand
          src={mediaUrl(closing)}
          kicker={<>{BAR_WORDS.offerings}</>}
          title="Open a"
          italic="tea space"
          line="A tea space of your own, set up the same way."
          to="/advise"
          testId="tea-space-work"
        />
      ) : (
        <ActionBand
          src={mediaUrl(closing)}
          title="Ask for a"
          italic="seat"
          line="The next sits, and how to ask for one."
          to="/events"
          testId="tea-space-seat"
        />
      )}
      {photoEdit.photoEditor}
    </TeaSpaceRoot>
  );
}

type Part = (typeof ANSWERS)[number];


/**
 * The space read top to bottom (Adrian, 2026-12-15, round five "The plate and
 * the walk-through"): a short row to jump to each part, then each part's words
 * with its own photographs right under them, then where it is. Every
 * photograph sits with the words about what it shows; none shows on its own.
 */
function SpaceWalk({ space, parts, photos }: { space: PublicTeaSpace; parts: readonly Part[]; photos: string[] }) {
  const stills = photos.filter(src => !isBandFilm(src));
  const shared = photosByPart(stills, parts.length);
  const whose = Boolean(space.keeper || space.served_by);
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <>
      {(parts.length > 1 || whose) && (
        <nav className="tsb-wrap tsp-walk-nav" aria-label={`Parts of ${space.name}`}>
          {parts.map(part => (
            <Button key={part.key} type="button" variant="chip" onClick={() => jump(`part-${part.key}`)}>{part.short}</Button>
          ))}
          {whose && <Button type="button" variant="chip" onClick={() => jump('whose')}>Whose space</Button>}
        </nav>
      )}
      {parts.map((part, index) => (
        <Band key={part.key} testId={`tea-space-part-${part.key}`} id={`part-${part.key}`}>
          <h2 className="tsb-kicker">{part.kicker}</h2>
          <BandLine>{space[part.key]}</BandLine>
          {shared[index].length > 0 && (
            <div className="tsp-walk-photos">
              <PhotoSheet photos={shared[index].map(src => ({ id: src, src: mediaUrl(src), alt: `${part.kicker}, ${space.name}` }))}
                label={`${part.kicker}, ${space.name}`} />
            </div>
          )}
        </Band>
      ))}
      {parts.length === 0 && stills.length > 0 && (
        <Band label={`Photographs of ${space.name}`} testId="tea-space-more">
          <div className="tsp-walk-photos">
            <PhotoSheet photos={stills.map(src => ({ id: src, src: mediaUrl(src), alt: space.name }))} label={`Photographs of ${space.name}`} />
          </div>
        </Band>
      )}
      {space.area && (
        <Band testId="tea-space-where">
          <h2 className="tsb-kicker">Where</h2>
          <p className="tsb-heading">{space.area}</p>
        </Band>
      )}
    </>
  );
}

import { Helmet } from 'react-helmet-async';
import { Link, useParams } from 'react-router-dom';
import { BAR_WORDS } from '../../components/navSections';
import { Icons } from '../../components/Icons';
import {
  ActionBand, Band, BandDrawing, BandLine, BandPhoto, BandRun, CoverBand, SplitBand, TeaSpaceRoot,
} from '../../components/teaSpace/TeaSpaceBands';
import { KettleDrawing, TeaTableDrawing, TwoCupsDrawing } from '../../components/teaSpace/drawings';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { EmblemLoader } from '../../components/shared/EmblemLoader';
import { mediaUrl } from '../../lib/mediaUrl';
import { useTeaSpace } from '../../lib/teaHousesApi';

/**
 * One tea space's own page, /tea-houses/space/:id (Adrian, 2026-12-04): "This
 * will never show the location, just how beautiful the place is. A little bit
 * around the design aesthetic, the concept, and it can link to whose space it
 * is." The cover photograph with its name and one line on its look; then the
 * owner's three answers, each beside one of their photographs (the room, the
 * table, how tea is poured there); the rest of the photographs; whose space it
 * is; and a seat. Its area shows ("It's the area, not the point"); never an
 * address or a map, which stay with guests the host says yes to.
 *
 * The worker answers only a space its owner has shown (worker/src/teaSpacePages.ts).
 */

const ANSWERS = [
  { key: 'room', kicker: 'The room', drawing: <TeaTableDrawing /> },
  { key: 'table', kicker: 'The table', drawing: <TwoCupsDrawing /> },
  { key: 'pour', kicker: 'How tea is poured here', drawing: <KettleDrawing /> },
] as const;

export default function TeaSpacePage() {
  const { id = '' } = useParams();
  const query = useTeaSpace(id);
  const space = query.data?.space;
  const back = (
    <Link to="/tea-houses" className="tap-target flex items-center gap-2 px-3 font-sans text-ui-13 text-tea-text-sec transition-colors duration-200 hover:text-tea-text">
      <Icons.ChevronLeft className="h-4 w-4" aria-hidden="true" />
      {BAR_WORDS.houses}
    </Link>
  );

  if (query.isPending) return <EmblemLoader />;
  if (!space) {
    return (
      <TeaSpaceRoot testId="tea-space-page" padNav>
        <Helmet><title>{`${BAR_WORDS.houses} · Teajia`}</title></Helmet>
        <Band heading="This space is not shown just now" centered>
          <LoadFailed sentence="Its owner may have taken it off for a while, or it could not be opened just now." onRetry={() => { void query.refetch(); }} />
          <p className="tsb-meta"><Link to="/tea-houses" className="tap-target inline-flex items-center underline underline-offset-4">Every tea space</Link></p>
        </Band>
      </TeaSpaceRoot>
    );
  }

  const [cover, ...rest] = space.photos;
  const answered = ANSWERS.filter(answer => space[answer.key]);
  // Each answer takes the next photograph; what is left shows after them.
  const beside = rest.slice(0, answered.length);
  const more = rest.slice(answered.length);
  const owner = space.served_by;

  return (
    <TeaSpaceRoot testId="tea-space-page" revealDeps={[space.id]} padNav>
      <Helmet>
        <title>{`${space.name} · ${BAR_WORDS.houses} · Teajia`}</title>
        {space.line && <meta name="description" content={space.line} />}
      </Helmet>

      <CoverBand
        src={cover ? mediaUrl(cover) : '/photos/tea-houses/cover.webp'}
        kicker={space.area ? `A tea space · ${space.area}` : 'A tea space'}
        title={space.name}
        lede={space.line ?? undefined}
        back={back}
      />

      {answered.length > 0 && (
        <BandRun>
          {answered.map((answer, i) => (
            <SplitBand
              key={answer.key}
              title={answer.kicker}
              media={beside[i] ? <BandPhoto src={mediaUrl(beside[i])} /> : <BandDrawing>{answer.drawing}</BandDrawing>}
            >
              <BandLine>{space[answer.key]}</BandLine>
            </SplitBand>
          ))}
        </BandRun>
      )}

      {more.length > 0 && (
        <Band label={`More of ${space.name}`} testId="tea-space-more">
          <ul className="tsp-gallery" aria-label={`Photographs of ${space.name}`}>
            {more.map(url => (
              <li key={url}><img src={mediaUrl(url)} alt="" loading="lazy" decoding="async" className="tsb-img" /></li>
            ))}
          </ul>
        </Band>
      )}

      {owner && (
        <Band kicker="Whose space it is" heading={owner.name} testId="tea-space-owner">
          <p className="tsb-meta">
            <Link to={`/people/${encodeURIComponent(owner.slug)}`} className="tap-target inline-flex items-center underline underline-offset-4">
              Their page, and the tables they pour
            </Link>
          </p>
        </Band>
      )}

      <ActionBand
        src={mediaUrl(rest[rest.length - 1] ?? cover ?? '/photos/tea-houses/cover.webp')}
        title="Ask for a"
        italic="seat"
        line="The next sits, and how to ask for one."
        to="/events"
        testId="tea-space-seat"
      />
    </TeaSpaceRoot>
  );
}

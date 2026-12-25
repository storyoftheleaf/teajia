import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { mediaUrl } from '../../lib/mediaUrl';
import { spacePhotoSet } from '../../lib/smallShopPhoto';
import { recapPath } from '../../lib/publicSitConnections';
import { sessionPhotoSrc, usePublicSitRecap } from '../../lib/publicSitRecap';
import { teaTableMoment, type TeaTableRecap, type TeaTableTasting } from '../../lib/teaTableContract';
import type { PublicTeaSpace } from '../../lib/teaHousesApi';
import type { ContributorListItem } from '../../types';
import { teaSpacePath } from '../../pages/teaHouses/teaSpacePath';
import { isBandFilm } from '../teaSpace/TeaSpaceBands';
import { Icons } from '../Icons';
import { ContributorIdentityMark } from '../shared/ContributorIdentityMark';
import { SessionTeas, byPourer } from '../sessions/SessionTeas';
import { AddSitPhoto } from '../sessions/AddSitPhoto';
import { PhotoSheet, type SheetPhoto } from './PhotoSheet';

// The pieces of the Tea table as Adrian picked them (2026-12-15, round three):
// one kicker, one title, the contact sheet, one italic line, one name line,
// then the teas in the shop's own rows and a few real buttons. Nothing is
// written on a photograph.

const CHINESE_FONT_STACK = "'Noto Serif SC','Cormorant Garamond',serif";
export const quietLink = 'tap-target text-tea-text underline decoration-tea-border underline-offset-4 hover:text-tea-gold-lt';

/** "9 December", with the year only when it is not this one. */
export function tableDay(value: string, calendarDay = false): string {
  const date = teaTableMoment(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = (d: Date) => calendarDay ? d.getUTCFullYear() : d.getFullYear();
  return date.toLocaleDateString('en-GB', {
    timeZone: calendarDay ? 'UTC' : undefined, day: 'numeric', month: 'long',
    year: year(date) === year(new Date()) ? undefined : 'numeric',
  });
}

/** The frame every piece shares: kicker, title, sheet, then its words and its doors. */
export function TablePiece({ kicker, title, sheet, children, actions, testId = 'tea-table-piece' }: {
  kicker: ReactNode; title: ReactNode; sheet?: ReactNode; children?: ReactNode; actions?: ReactNode; testId?: string;
}) {
  return (
    <article className="pt-12" data-testid={testId}>
      <p className="font-sans text-ui-11 font-medium uppercase tracking-[0.12em] text-tea-gold" data-testid="tea-table-kicker">{kicker}</p>
      <h2 className="mt-1.5 mb-4 break-words font-display text-ui-28 leading-tight text-tea-text">{title}</h2>
      {sheet}
      {(children || actions) && (
        <div className="mt-4 space-y-3">
          {children}
          {actions && <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div>}
        </div>
      )}
    </article>
  );
}

/** The one italic line a piece carries. */
export function PieceLine({ children }: { children: ReactNode }) {
  return <p className="line-clamp-4 whitespace-pre-line break-words font-display text-ui-20 italic leading-snug text-tea-text">{children}</p>;
}

/** The one name line. */
export function PieceBy({ children }: { children: ReactNode }) {
  return <p className="font-body text-ui-15 text-tea-text-sec">{children}</p>;
}

/**
 * Under an opened photograph of a sit: the guest's own line, what is in it
 * (the tea, the space, the people they named) and who took it.
 */
export function PhotoWords({ photo, tea }: { photo: { words?: string; tags?: string[]; by: { name: string } | null }; tea?: string }) {
  const named = [...new Set([...(tea ? [tea] : []), ...(photo.tags ?? [])])];
  return (
    <span className="grid gap-1">
      {photo.words && <span className="font-display text-ui-18 italic text-tea-text">{photo.words}</span>}
      {named.length > 0 && <span>{named.join(' · ')}</span>}
      {photo.by && <span>Photograph by {photo.by.name}</span>}
    </span>
  );
}

/** A name that opens the person's page when it is published, plain words otherwise. */
function Pourer({ person }: { person: { name: string; slug: string | null } }) {
  return person.slug
    ? <Link to={`/people/${encodeURIComponent(person.slug)}`} className={quietLink}>{person.name}</Link>
    : <>{person.name}</>;
}

/**
 * A sit its host put on the table: everyone's photographs from it as one
 * sheet, the host's note, who poured, and the teas in the shop's own rows
 * (SessionTeas: Save, Taste and the shop's page). The recap itself is read
 * from its public answer, the same one /event/:slug/recap shows.
 */
export function SitPiece({ item }: { item: TeaTableRecap }) {
  const recap = usePublicSitRecap(item.slug).data;
  const photos: SheetPhoto[] = [];
  recap?.table.forEach((photo, index) => photos.push({
    id: `table-${index}`, src: sessionPhotoSrc(photo.src), alt: photo.alt || item.title, credit: <PhotoWords photo={photo} />,
  }));
  recap?.teas.forEach((tea, teaIndex) => tea.items.forEach((entry, index) => {
    if (entry.kind === 'photo') photos.push({ id: `tea-${teaIndex}-${index}`, src: sessionPhotoSrc(entry.src), alt: entry.alt || tea.name,
      credit: <PhotoWords photo={entry} tea={tea.name} /> });
  }));
  if (photos.length === 0 && recap?.galleryPhoto) photos.push({ id: 'gallery', src: mediaUrl(recap.galleryPhoto), alt: item.title });
  const words = recap?.note?.text?.trim() || item.writing;
  // With more than one pourer the teas say who poured each; with one, a single line does.
  const severalPourers = !!recap && byPourer(recap.teas, item.host).some(group => group.by);
  // The people come from the recap's own credits, each opening their page when
  // it is published; `item.host` is the shop's name, kept as words when the
  // recap names no host.
  const leads = (recap?.people ?? []).filter(person => person.role === 'lead_host');
  const beside = recap?.poured_with ?? (recap?.people ?? []).filter(person => person.role !== 'lead_host');
  const pourers: { name: string; slug: string | null }[] = [
    ...(leads.length > 0 ? leads : item.host ? [{ name: item.host, slug: null }] : []),
    ...beside.filter(person => !leads.some(lead => lead.slug === person.slug)),
  ].filter(person => person.name.trim());
  const space = recap?.space ?? null;
  const showPourers = pourers.length > 0 && !severalPourers;
  return (
    <TablePiece
      kicker={<>A sit · {tableDay(item.session_day || item.session_date, true)}</>}
      title={<Link to={recapPath(item.slug)} className="hover:text-tea-gold">{item.title}</Link>}
      sheet={<PhotoSheet photos={photos} label={`Photographs from ${item.title}`} testId="tea-table-sheet" />}
      actions={<AddSitPhoto slug={item.slug} />}>
      {words && <PieceLine>{words}</PieceLine>}
      {(showPourers || space) && (
        <PieceBy>
          {showPourers && <span data-testid="sit-piece-pourers">Poured by {pourers.map((person, index) => (
            <span key={`${person.slug ?? person.name}-${index}`}>{index > 0 && ' and '}<Pourer person={person} /></span>
          ))}</span>}
          {space && <span data-testid="sit-piece-space">{showPourers ? ' at ' : 'At '}<Link to={teaSpacePath(space.id)} className={quietLink}>{space.name}</Link></span>}
        </PieceBy>
      )}
      {recap && recap.teas.length > 0 ? <SessionTeas teas={recap.teas} look="cards" host={item.host} />
        : item.teas.length > 0 && <p className="break-words font-body text-ui-15 text-tea-text">{item.teas.join(' · ')}</p>}
    </TablePiece>
  );
}

/** A tasting someone shared: their photographs as a sheet, their last words, and the tea's own page. */
export function TastingPiece({ item, actions }: { item: TeaTableTasting; actions: ReactNode }) {
  const photos: SheetPhoto[] = item.photographs.map(photo => ({
    id: photo.id, src: mediaUrl(photo.small_url), fullSrc: mediaUrl(photo.full_url), alt: `${item.tea.name}, photographed by ${item.person.name}`,
    width: photo.small_width, height: photo.small_height, shape: photo.shape, frame: photo.frame, film: photo.film ?? null,
    credit: <>Photograph by {item.person.name}</>,
  }));
  const words = item.words[item.words.length - 1]?.text;
  return (
    <TablePiece
      kicker={<>A tasting · {tableDay(item.at)}</>}
      title={<Link to={item.tea.path} className="inline-flex flex-wrap items-baseline gap-x-2 hover:text-tea-gold">
        <span className="min-w-0 break-words">{item.tea.name}</span>
        {item.tea.chinese_name && <span className="text-ui-17 text-tea-text-sec" style={{ fontFamily: CHINESE_FONT_STACK }}>{item.tea.chinese_name}</span>}
      </Link>}
      sheet={<PhotoSheet photos={photos} label={`Photographs of ${item.tea.name}`} testId="tea-table-photographs" />}
      actions={<>
        <Link to={item.tea.path} className="btn-secondary btn-sm tap-target">The tea</Link>
        {actions}
      </>}>
      {words && <div data-testid="tea-table-words"><PieceLine>{words}</PieceLine></div>}
      <PieceBy>Tasted by <Link to={item.person.path} className={quietLink}>{item.person.name}</Link></PieceBy>
    </TablePiece>
  );
}

/**
 * A tea space on the table as one framed plate (Adrian, 2026-12-15, round five
 * "The plate and the walk-through"): its lead photograph, three more beneath,
 * its area, name and own line, and the door to it as the plate's own foot. The
 * whole plate opens the space's page, where each photograph sits with the words
 * about what it shows; nothing here pops up on its own.
 */
export function SpacePiece({ space }: { space: PublicTeaSpace }) {
  const photos = space.photos.filter(src => !isBandFilm(src));
  const [lead, ...more] = photos;
  const row = more.slice(0, 3);
  const path = teaSpacePath(space.id);
  return (
    <article className="pt-12" data-testid="tea-table-space">
      <Link to={path} className="group block overflow-hidden border border-tea-border bg-tea-surface"
        aria-label={`${space.name}: see the space`}>
        {lead && (
          <img src={mediaUrl(lead)} srcSet={spacePhotoSet(lead)} sizes="(min-width: 768px) 672px, 100vw" alt="" loading="lazy" className="block aspect-[3/2] w-full object-cover" />
        )}
        {row.length > 0 && (
          <span className={`mt-0.5 grid gap-0.5 ${ROW_COLUMNS[row.length]}`} aria-hidden="true">
            {row.map(src => <img key={src} src={mediaUrl(src)} srcSet={spacePhotoSet(src)} sizes={ROW_SIZES[row.length]} alt="" loading="lazy" className={`block w-full object-cover ${ROW_SHAPE[row.length]}`} />)}
          </span>
        )}
        <span className="block px-4 pb-4 pt-4">
          <span className="block font-sans text-ui-11 font-medium uppercase tracking-[0.12em] text-tea-text-dim" data-testid="tea-table-kicker">
            A tea space{space.area ? <> · {space.area}</> : null}
          </span>
          <span className="mt-1.5 block break-words font-display text-ui-28 leading-tight text-tea-text group-hover:text-tea-gold-lt">{space.name}</span>
          {space.line && <span className="mt-2 block font-display text-ui-20 italic leading-snug text-tea-text-sec">{space.line}</span>}
        </span>
        <span className="flex min-h-tap items-center justify-between border-t border-tea-border px-4 py-3 font-sans text-ui-14 font-medium text-tea-text group-hover:text-tea-gold-lt">
          See the space
          <Icons.Next className="h-4 w-4 text-tea-text-sec" aria-hidden="true" />
        </span>
      </Link>
    </article>
  );
}

const ROW_COLUMNS = ['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3'];
// One photograph under the lead runs as a wide strip, so a plate with one
// keeps the height of a plate with three instead of doubling it.
const ROW_SHAPE = ['', 'aspect-[3/1]', 'aspect-square', 'aspect-square'];
// Wider than the square on screen, because a landscape photograph fills it by its height.
const ROW_SIZES = ['', '100vw', '(min-width: 768px) 500px, 75vw', '(min-width: 768px) 340px, 50vw'];

/** The people who pour, side by side: portrait, name, their own line. */
export function PeoplePiece({ people }: { people: ContributorListItem[] }) {
  if (people.length === 0) return null;
  return (
    <TablePiece testId="tea-table-people" kicker="The people" title="Who pours">
      <ul className="-mx-4 grid grid-cols-2 gap-0.5 md:mx-0 md:grid-cols-3">
        {people.map(person => {
          const image = person.card_image_url ?? person.avatar_url;
          return (
            <li key={person.id}>
              <Link to={`/people/${encodeURIComponent(person.id)}`} className="group block">
                <span className="block aspect-[4/5] overflow-hidden bg-tea-surface">
                  {image
                    ? <img src={mediaUrl(image)} alt={person.display_name} loading="lazy" className="h-full w-full object-cover" style={{ objectPosition: person.card_image_focus ?? undefined }} />
                    : <ContributorIdentityMark name={person.display_name} />}
                </span>
                <span className="block px-4 pt-3 md:px-0">
                  <span className="block font-display text-ui-20 text-tea-text group-hover:text-tea-gold">{person.display_name}</span>
                  {person.own_line && <span className="mt-1 line-clamp-3 block font-body text-ui-14 text-tea-text-sec">{person.own_line}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </TablePiece>
  );
}

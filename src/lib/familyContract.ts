/**
 * Teajia family: the contract between the phone and the upload door.
 *
 * Shared by the worker (worker/src/familyRoutes.ts) and the site
 * (src/lib/api.ts `familyApi`, src/lib/familyPhotographSizes.ts), so a limit
 * is stated once and the browser and the server cannot drift apart.
 * Plain TypeScript only: the worker compiles this file without DOM types.
 *
 * Decisions behind the numbers: https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/teajia-family.md, decision 16.
 */

/** Six photographs per tea per person. Removing one from your page frees its place. */
export const FAMILY_PHOTOS_PER_TEA = 6;
/** Photographs one person may add across all teas in a day. */
export const FAMILY_PHOTOS_PER_DAY = 24;
/** Voice notes one member may send in a day. Shop staff keep their own limits. */
export const FAMILY_VOICE_NOTES_PER_DAY = 20;
/** Two minutes of speech. */
export const FAMILY_VOICE_MAX_SECONDS = 120;
/** Two minutes at the highest bitrate a phone records speech (256 kbit/s is 3.84 MB). */
export const FAMILY_VOICE_MAX_BYTES = 4 * 1024 * 1024;

/** The large copy: long edge at most 2000px, stored under one megabyte. */
export const FAMILY_FULL_LONG_EDGE = 2000;
export const FAMILY_FULL_MAX_BYTES = 1_000_000;
/** The small copy every grid asks for. */
export const FAMILY_SMALL_LONG_EDGE = 480;
export const FAMILY_SMALL_MAX_BYTES = 150_000;
/** Anything smaller than this on its long edge is not a photograph of a tea. */
export const FAMILY_MIN_LONG_EDGE = 64;
/** The only type the door accepts. The phone re-encodes every picture to it. */
export const FAMILY_PHOTO_TYPE = 'image/jpeg';

/**
 * The shape a photograph is shown in. Square unless its author picks another
 * from the zoom. The stored file is never changed.
 */
export type FamilyPhotographShape = 'square' | 'upright' | 'across';
export const FAMILY_PHOTOGRAPH_SHAPES: readonly FamilyPhotographShape[] = ['square', 'upright', 'across'];
export function isFamilyPhotographShape(value: unknown): value is FamilyPhotographShape {
  return typeof value === 'string' && (FAMILY_PHOTOGRAPH_SHAPES as readonly string[]).includes(value);
}

/**
 * How its author framed a photograph: the part of the stored picture that is
 * shown, in percent of the picture, with the editor's own position and zoom so
 * it reopens where it was left. Null means the middle of the picture. The
 * stored file is never changed, so a frame can always be undone.
 */
export interface FamilyPhotographFrame {
  crop: { x: number; y: number };
  zoom: number;
  /** Degrees the picture is turned, straightening included. Missing means none. */
  rotation?: number;
  area: { x: number; y: number; width: number; height: number };
}

/** A frame as it may be stored, or `undefined` when what was sent is not one. Null stays null. */
export function readFamilyPhotographFrame(value: unknown): FamilyPhotographFrame | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object') return undefined;
  const v = value as { rotation?: unknown; crop?: { x?: unknown; y?: unknown }; zoom?: unknown; area?: { x?: unknown; y?: unknown; width?: unknown; height?: unknown } };
  const numbers = [v.crop?.x, v.crop?.y, v.zoom, v.area?.x, v.area?.y, v.area?.width, v.area?.height];
  if (!numbers.every(n => typeof n === 'number' && Number.isFinite(n))) return undefined;
  const [cx, cy, zoom, x, y, width, height] = (numbers as number[]).map(n => Math.round(n * 1000) / 1000);
  // The part shown lies inside the picture, and the zoom is the editor's own range.
  const inside = x >= -0.5 && y >= -0.5 && width >= 1 && height >= 1 && x + width <= 100.5 && y + height <= 100.5;
  if (!inside || zoom < 1 || zoom > 4 || Math.abs(cx) > 10000 || Math.abs(cy) > 10000) return undefined;
  const turn = v.rotation === undefined || v.rotation === null ? 0 : v.rotation;
  if (typeof turn !== 'number' || !Number.isFinite(turn) || Math.abs(turn) > 360) return undefined;
  const rotation = Math.round(turn * 10) / 10;
  return { crop: { x: cx, y: cy }, zoom, ...(rotation ? { rotation } : {}), area: { x, y, width, height } };
}

/**
 * A film a photograph carries (Adrian, 2026-12-16): the photograph is its still,
 * and opening it plays the film. A YouTube film plays from youtube-nocookie.com
 * through the one player (VideoEmbed); a file film is kept in the media bucket
 * beside the photograph and served by the same door.
 */
export type FamilyFilm = { kind: 'youtube'; id: string } | { kind: 'file'; url: string };

/** The YouTube video id in a watch, short, embed, shorts or live link, or null. */
export function youtubeFilmId(link: string): string | null {
  let url: URL;
  try { url = new URL(link.trim()); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^(www\.|m\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const match = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname);
      id = match ? match[1] : null;
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** A film as a reader may be sent it, or null. */
export function readFamilyFilm(value: unknown): FamilyFilm | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as { kind?: unknown; id?: unknown; url?: unknown };
  if (v.kind === 'youtube' && typeof v.id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(v.id)) return { kind: 'youtube', id: v.id };
  if (v.kind === 'file' && typeof v.url === 'string' && v.url) return { kind: 'file', url: v.url };
  return null;
}

/** Who can see a photograph or a tasting. Keep private is the default. */
/** How many of the family the people list shows before "See everyone". */
export const PEOPLE_LIST_FAMILY_SHOWN = 24;
/** The group a person sits in on the people list. */
export type PeopleListGroup = 'season' | 'founding' | 'family';

export type FamilyShareState = 'private' | 'page' | 'offered';
export const FAMILY_SHARE_STATES: readonly FamilyShareState[] = ['private', 'page', 'offered'];

/** What the shop has done with an offered photograph. */
export type FamilyShopUse = 'none' | 'placed' | 'lead' | 'passed';

/** What a visitor may report and the owner may hide. A page is addressed by its contributor id. */
export type FamilyTargetKind = 'page' | 'photograph' | 'tasting';
export const FAMILY_TARGET_KINDS: readonly FamilyTargetKind[] = ['page', 'photograph', 'tasting'];

/** The tasting page a photograph was taken on, when the phone says. */
export type FamilyPhotoPage = 'impression' | 'texture' | 'effect' | 'taste' | 'storage' | 'notes' | 'other';
export const FAMILY_PHOTO_PAGES: readonly FamilyPhotoPage[] = ['impression', 'texture', 'effect', 'taste', 'storage', 'notes', 'other'];

/** One photograph as its author sees it. */
export interface FamilyPhotograph {
  id: string;
  product_id: string;
  journal_entry_id: string | null;
  page: FamilyPhotoPage | null;
  full_url: string;
  small_url: string;
  full_width: number;
  full_height: number;
  small_width: number;
  small_height: number;
  share_state: FamilyShareState;
  shape: FamilyPhotographShape;
  frame?: FamilyPhotographFrame | null;
  /** The photographer's own yes to "photograph by <first name>". Starts at no. */
  credit_name_shown?: boolean;
  /** The film this photograph is the still of, when it carries one. */
  film?: FamilyFilm | null;
  created_at: string;
}

/** Everything the member's own tea shop needs for one tea. */
export interface FamilyMyTea {
  product_id: string;
  photographs: FamilyPhotograph[];
  cover_photograph_id: string | null;
  /** The tasting's share state, or null when the tasting has not been saved to the server yet. */
  tasting_share_state: FamilyShareState | null;
  /** How many more photographs this person may add to this tea. */
  remaining: number;
  /** Whether the person already has a page. False: the first share makes it, and the share step asks how the name reads. */
  has_page?: boolean;
}

/** The name a photograph is credited to, and the page it links to when there is one. */
export interface FamilyAuthor {
  name: string;
  /** The contributor id of the person's page, or null when they have no page yet. */
  page_id: string | null;
}

/** A shared photograph on a public tea page. Never carries a score. */
export interface FamilySharedPhotograph {
  id: string;
  full_url: string;
  small_url: string;
  full_width: number;
  full_height: number;
  small_width: number;
  small_height: number;
  shape: FamilyPhotographShape;
  frame?: FamilyPhotographFrame | null;
  /**
   * Who took it. On a public answer this is present only when the photographer
   * allowed their name, and then holds their first name; otherwise null, so
   * neither their name nor their page leaves the worker. The shop's own
   * offered pile always knows who sent it.
   */
  author: FamilyAuthor | null;
  /**
   * "Photograph by <first name>": the photographer's first name, only when they
   * allowed it (credit_name_shown). Null when they did not, so nothing is shown.
   */
  photograph_by?: string | null;
  /** The film this photograph is the still of, when it carries one. */
  film?: FamilyFilm | null;
}

/** What a public tea page shows from the family. */
export interface FamilyTeaPhotographs {
  product_id: string;
  /** The shop's chosen lead picture, credited. Null keeps the tea's own picture. */
  lead: FamilySharedPhotograph | null;
  /** Photographs the shop placed on the tea page. */
  placed: FamilySharedPhotograph[];
  /** "From the family": photographs their authors shared. */
  family: FamilySharedPhotograph[];
}

/** One photograph in the shop's offered pile. */
export interface FamilyOfferedPhotograph extends FamilySharedPhotograph {
  author: FamilyAuthor;
  product_id: string;
  product_name: string | null;
  share_state: FamilyShareState;
  shop_use: FamilyShopUse;
  /** True when the author has removed it from their own page. The shop may still use it. */
  removed_by_author: boolean;
  offered_at: string;
}

export interface FamilyRestockRequest {
  id: string;
  product_id: string;
  product_name: string | null;
  requester_name: string;
  requester_email: string | null;
  note: string | null;
  status: 'open' | 'answered' | 'closed';
  created_at: string;
}

export interface FamilyReport {
  id: string;
  target_kind: FamilyTargetKind;
  target_id: string;
  reason: string | null;
  status: 'open' | 'acted' | 'dismissed';
  created_at: string;
  /** What was reported, in words the shop can read: a person's name, or a tea and who made it. */
  label?: string | null;
  /** The small copy of a reported photograph. */
  small_url?: string | null;
  /** Whether the shop has already hidden the thing reported. */
  hidden?: boolean;
}

/** The impression a member chose for a tea. Owner only: it never reaches a page. */
export type FamilyImpression = 'love' | 'like' | 'neutral' | 'pass';

/**
 * One note a member wrote, as the shop reads it. The impression and the score
 * the member gave are theirs alone and are not part of it (Adrian, 2026-11-26).
 */
export interface FamilyFeedbackNote {
  journal_entry_id: string;
  note_key: string;
  product_id: string;
  product_name: string | null;
  author_name: string;
  /** The person's live page, or null when they have none. */
  page_id: string | null;
  text: string;
  written_at: string | null;
  status: 'open' | 'promoted' | 'dismissed';
  /** True when the member shared this tasting, which is what a tasting hide needs. */
  shared: boolean;
  tasting_hidden: boolean;
  page_hidden: boolean;
}

/** A moment range for the owner's day sheet: instants, so the worker needs no time zone. */
export interface FamilySheetRange {
  /** The calendar day shown in the file name, YYYY-MM-DD. */
  day: string;
  from: string;
  to: string;
}

/** A refusal from the door: a plain sentence plus a code the screen can branch on. */
export interface FamilyRefusal {
  error: string;
  code: string;
}

// ── The word on a person's page ───────────────────────────────────────────

/** Who a person is on Teajia. Only the owner grants the last two. */
export type FamilyPageTier = 'family' | 'creator' | 'master';
export const FAMILY_PAGE_TIERS: readonly FamilyPageTier[] = ['family', 'creator', 'master'];

/** The word printed on the page for each. The address and the content never change with it. */
export const FAMILY_PAGE_WORDS: Record<FamilyPageTier, string> = {
  family: 'Teajia family',
  creator: 'Tea creator',
  master: 'Host',
};

/**
 * Pay shows for tea masters only. A page from before the family (no word
 * stored) keeps its Pay exactly as it was.
 */
export function familyPageAllowsPay(tier: FamilyPageTier | null | undefined): boolean {
  return tier == null || tier === 'master';
}

/** Family pages go live without review. Every other page keeps the draft-and-approve gate. */
export function familyPageNeedsReview(tier: FamilyPageTier | null | undefined): boolean {
  return tier !== 'family';
}

export function familyPageTierOf(value: unknown): FamilyPageTier | null {
  return value === 'family' || value === 'creator' || value === 'master' ? value : null;
}

// ── A person's page: shared tastings ──────────────────────────────────────

/** One dated note from a shared tasting. Words only: never a score, verdict or private note. */
export interface FamilyPersonWord {
  /** ISO date the note was written, or null when none was kept. */
  date: string | null;
  text: string;
}

/** A photograph on a person's page. Grids ask for the small copy. */
export interface FamilyPersonPhotograph {
  id: string;
  small_url: string;
  small_width: number;
  small_height: number;
  full_url: string;
  shape: FamilyPhotographShape;
  frame?: FamilyPhotographFrame | null;
  /** A consent-projected first name, when the photographer allowed it. */
  photograph_by?: string | null;
  /** The film this photograph is the still of, when it carries one. */
  film?: FamilyFilm | null;
}

/**
 * One tea on a person's page: the words and photographs they chose to share.
 * A tea that has sold out stays, with `sold_out` true and one action: ask
 * Teajia to find more (`familyApi.requestRestock`).
 */
export interface FamilyPersonTasting {
  product_id: string;
  name: string;
  chinese_name: string | null;
  public_path: string;
  sold_out: boolean;
  words: FamilyPersonWord[];
  photographs: FamilyPersonPhotograph[];
}

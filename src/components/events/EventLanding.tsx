import { dialCountryForTable } from '../../lib/dialCodes';
import React, { useState, lazy, Suspense, useEffect, useMemo } from 'react';
import { usableSeat } from '../../lib/mySeat';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { TableGuestCard } from '../host/tableCard/TableCard';
import { flowMoments, tableClock } from '../../lib/tableWords';
import { GatheringTimingShown } from '../host/tableCard/GatheringTiming';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import { mediaUrl } from '../../lib/mediaUrl';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { forgetWay } from '../../lib/keptWay';
import { useCancelRSVP } from '../../hooks/useEventPolling';
import { MapPin, ChevronDown, Users, BookOpen, Edit3, UserCheck } from 'lucide-react';
import { api, ApiError, hasToken, isTransientApiError } from '../../lib/api';
import { LoadFailed } from '../shared/LoadFailed';
import { anyoneHostsOpen } from '../../lib/anyoneHosts';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { useAppStore } from '../../lib/store';
import { useAuth } from '../../hooks/useAuth';
import { useParallax } from '../../hooks/useParallax';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { SessionDoor, TeaEvent, TeaMenuItem } from '../../types/events';
import { forgetSeatKey } from '../../lib/seatKey';
import AvailabilityBadge from './AvailabilityBadge';
import { GroupHead, IndexRow, SplitName } from '../people/immersive';
import type { PublicPerson } from '../../types';
import EventCountdown from './EventCountdown';
import { ReportLink } from '../shared/ReportLink';
import { yourTableLine } from '../../lib/yourTablePlace';
import { SessionSeriesLine } from './SessionSeriesLine';
import { sessionClock, zoneIfElsewhere } from '../../../shared/sessionClock';
import { sessionHasEnded } from '../../../shared/sessionEnd';
import { SITE_TITLE } from '../../lib/siteMeta';
import type { InventoryItem } from '../../types';
import { LinkTeaPage } from '../shop/LinkTeaPage';
import { useOpenLinkTea } from '../shop/useOpenLinkTea';
import { linkTeaInventoryItem, type LinkTeaDetailFields } from '../shop/linkTeaItem';
import { SaleTeaRow, SessionTeaRow } from '../sessions/SessionTeaRow';
import { ShareLinkRow } from '../shared/ShareLinkRow';
import { InvitationPass, SeatDots, seatsTakenWords } from './InvitationPass';
import { YourPass } from './YourPass';
import { HostTableBar } from './HostTableBar';
import { AskForATea } from './AskForATea';
import { teaSpacePath } from '../../pages/teaHouses/teaSpacePath';
import { isBandFilm } from '../teaSpace/TeaSpaceBands';

type PublicEvent = TeaEvent & {
  reading?: { slug: string; title: string } | null;
  contribution_kind?: 'free' | 'contribution' | 'price' | null;
  contribution_note?: string | null;
};

function contributionLine(event: PublicEvent): string | null {
  if (!anyoneHostsOpen()) return null;
  const note = event.contribution_note;
  switch (event.contribution_kind) {
    case 'free':
      return note ? `Free. ${note}` : 'Free.';
    case 'contribution':
      return note ? `By contribution. ${note}` : 'By contribution.';
    case 'price':
      return note || null;
    default:
      return null;
  }
}
/** A person on the session's page: their name, and their page when they have one. */
type SessionPerson = { name: string; path: string | null };
const isSessionPerson = (value: unknown): value is SessionPerson =>
  !!value && typeof (value as SessionPerson).name === 'string' && (value as SessionPerson).name.trim().length > 0;

/** A name, as a link to its page when it has one and as plain words when not. */
const PersonName: React.FC<{ person: SessionPerson }> = ({ person }) => (
  person.path && person.path.startsWith('/')
    ? <Link to={person.path} className="tap-target text-tea-readgold hover:text-tea-gold-lt transition-colors">{person.name}</Link>
    : <span className="text-tea-text">{person.name}</span>
);

// ── The teas of the session ──────────────────────────────────────────────
type CartAdd = (item: InventoryItem, grams: number, totalUsd: number) => void;

/** A menu tea as the shop's own card reads it, from what the public menu carries. */
export function menuTeaItem(item: TeaMenuItem): InventoryItem {
  return linkTeaInventoryItem({
    productId: item.productId ?? item.id,
    name: item.customName || item.productName,
    type: item.productType,
    form: item.form,
    originRegion: item.originRegion,
    originCountry: item.originCountry,
    year: item.year,
    image: item.productImageUrl,
    images: item.images,
    ...item.detail,
  });
}

/**
 * The teas to be poured, in pouring order, each the shop's own row. A tea of
 * the shop opens as the shop's own tea page over the invitation, with the
 * host's few words on top; ?tea= holds it in the address, so Back and Forward
 * move between the invitation and each tea, and the arrows walk the menu.
 * A tea named only by the host keeps its row and its words, with nothing to open.
 */
const PublicTeaMenuSection: React.FC<{ items: TeaMenuItem[]; host?: string; onAddToCart?: CartAdd }> = ({ items, host, onAddToCart }) => {
  const { openId, open, move, close } = useOpenLinkTea();
  const sorted = useMemo(() => [...items].sort((a, b) => (a.brewOrder ?? 0) - (b.brewOrder ?? 0)), [items]);
  const shop = useMemo(() => sorted.filter(item => item.productId).map(item => ({ menu: item, tea: menuTeaItem(item) })), [sorted]);
  if (sorted.length === 0) return null;
  const at = openId ? shop.findIndex(entry => entry.tea.id === openId) : -1;
  return (
    <section aria-labelledby="session-teas" className="mb-10">
      <h3 id="session-teas" className="h3 mb-1">What we'll be tasting</h3>
      <p className="label-caps text-tea-text-dim mb-3">
        {sorted.length} {sorted.length === 1 ? 'tea' : 'teas'}, in pouring order
      </p>
      <div>
        {sorted.map(item => {
          const tea = item.productId ? menuTeaItem(item) : null;
          const name = item.customName || item.productName || 'Tea';
          return (
            <div key={item.id}>
              {tea
                ? <SaleTeaRow identity={tea} href={null} onOpen={() => open(tea.id)} />
                : <SessionTeaRow tea={{ kind: 'name', id: item.id, name }} />}
              {item.customDescription && (
                <p className="body-light -mt-1 pb-3 pl-12 pr-4 border-b border-tea-border">{item.customDescription}</p>
              )}
            </div>
          );
        })}
      </div>
      {at >= 0 && (
        <LinkTeaPage
          item={shop[at].tea}
          onClose={close}
          onAddToCart={onAddToCart}
          yoursLine="Poured at this session"
          yoursNote={{ text: shop[at].menu.customDescription, by: host }}
          yoursNav={{
            index: at + 1,
            count: shop.length,
            onPrev: at > 0 ? () => move(shop[at - 1].tea.id) : undefined,
            onNext: at < shop.length - 1 ? () => move(shop[at + 1].tea.id) : undefined,
          }}
        />
      )}
    </section>
  );
};

// ── Venue Photos ──────────────────────────────────────────────────────────
interface VenuePhotosProps {
  photos: string[];
}

const VenuePhotosSection: React.FC<VenuePhotosProps> = ({ photos }) => {
  const visible = photos.slice(0, 2);
  if (visible.length === 0) return null;
  return (
    <div className="mb-10">
      <p className="label-caps text-tea-text-dim mb-4">The space</p>
      <div className={`grid gap-2 ${visible.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {visible.map((url, idx) => (
          <div key={idx} className="rounded-xl overflow-hidden border border-tea-border aspect-[4/3]">
            <img
              src={url}
              alt={`Venue photo ${idx + 1}`}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          </div>
        ))}
      </div>
    </div>
  );
};

const RSVPFormSheet = lazy(() => import('./RSVPFormSheet'));
const FindRSVPSheet = lazy(() => import('./FindRSVPSheet'));
const VenueGuide = lazy(() => import('./VenueGuide'));
const InterestCapture = lazy(() => import('./InterestCapture'));

const EVENT_FORMAT_LABELS: Record<string, string> = {
  private_tasting: 'Private tasting',
  public_tasting: 'Tasting',
  workshop: 'Workshop',
  pop_up: 'Pop-up',
  wholesale_showing: 'Wholesale Showing',
  other: 'Session',
};

const GATHERING_TYPE_LABELS: Record<string, string> = {
  private: 'Private',
  'semi-private': 'Semi-private',
  open: 'Open',
  bespoke: 'Bespoke',
};

/** The role, said by the host: "I lead the evening." Roles are the five the events record. */
function hostRoleLine(role: string): string | null {
  switch (role) {
    case 'lead_host': return 'I lead the session.';
    case 'co_host': return 'I pour alongside.';
    case 'guest_host': return 'I am the guest at the table.';
    case 'photographer': return 'I take the photographs.';
    case 'author': return 'I write it up.';
    default: return null;
  }
}

function hostRoleWord(role: string): string {
  switch (role) {
    case 'lead_host': return 'lead host';
    case 'co_host': return 'co-host';
    case 'guest_host': return 'guest host';
    default: return role.replace(/_/g, ' ');
  }
}

/** The person's own seat here, said plainly. */
function mySeatWords(status: string): string {
  switch (status) {
    case 'confirmed': return 'You have a seat at this table.';
    case 'waitlist': return 'You are on the waiting list.';
    case 'requested': return 'You asked for a seat. The host has not answered yet.';
    default: return 'You have asked for a seat.';
  }
}

/** The table's time in its own zone, with the zone named (shared/sessionClock.ts, review W1-2). */
function formatEventDate(dateStr: string, timeZone?: string | null): { date: string; time: string; day: string } {
  const clock = sessionClock(dateStr, timeZone);
  return { date: clock?.date ?? '', time: clock?.time ?? '', day: clock?.day ?? '' };
}

/** The shop's written fields the public menu sends for a shop tea (worker handleGetPublicTeaMenu). */
function menuTeaDetail(m: Record<string, unknown>): LinkTeaDetailFields {
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);
  return {
    description: text(m.product_description),
    lore: text(m.lore), terroir: text(m.terroir), processing_notes: text(m.processing_notes),
    mood: text(m.mood), experience: text(m.experience), cultivar: text(m.cultivar),
    tasting: text(m.tasting), variant_name: text(m.variant_name),
  };
}

const EventLanding: React.FC<{ onAddToCart?: CartAdd }> = ({ onAddToCart }) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const queryClient = useQueryClient();
  const { data: event, isLoading, isError, error } = useQuery<PublicEvent>({
    queryKey: ['event-public', slug],
    // First names at the table come only with a confirmed seat taken on this device.
    queryFn: () => {
      let seat: string | null = null;
      try { seat = localStorage.getItem(`teajia_rsvp_${slug}`); } catch { /* private mode */ }
      return api.events.getPublic(slug!, seat);
    },
    enabled: !!slug,
  });

  // Attempt to fetch public tea menu, may return empty if not exposed publicly.
  const { data: publicTeaMenu = [] } = useQuery<TeaMenuItem[]>({
    queryKey: ['event-public-tea-menu', slug],
    queryFn: async () => {
      try {
        const data = await api.events.getPublicTeaMenu(slug!);
        if (!Array.isArray(data)) return [];
        return data.map((m: Record<string, unknown>) => ({
          id: m.id as string,
          eventId: m.event_id as string,
          productId: (m.product_id as string) || undefined,
          shopPath: typeof m.shop_path === 'string' && m.shop_path.startsWith('/shop/') ? m.shop_path : undefined,
          customName: (m.custom_name as string) || undefined,
          customDescription: (m.custom_description as string) || undefined,
          revealDate: (m.reveal_date as string) || undefined,
          brewOrder: m.brew_order != null ? Number(m.brew_order) : undefined,
          productName: (m.product_name as string) || undefined,
          productType: (m.product_type as string) || undefined,
          productImageUrl: (m.product_image_url as string) || undefined,
          year: m.product_year != null ? String(m.product_year) : undefined,
          originRegion: (m.product_origin_region as string) || undefined,
          originCountry: (m.product_origin_country as string) || undefined,
          form: (m.product_form as string) || undefined,
          images: Array.isArray(m.product_images) ? (m.product_images as string[]) : undefined,
          detail: menuTeaDetail(m),
        })) as TeaMenuItem[];
      } catch {
        return [];
      }
    },
    enabled: !!slug && !!event,
    staleTime: 60_000,
  });

  const platformRole = useAppStore(s => s.platformRole);
  const isAdmin = !!platformRole;

  const [showRSVP, setShowRSVP] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('rsvp') !== '1') return;
    setShowRSVP(true);
    params.delete('rsvp');
    const search = params.toString();
    navigate(`${location.pathname}${search ? `?${search}` : ''}${location.hash}`, { replace: true });
  }, [location.pathname, location.search, location.hash, navigate]);
  const [showFindRSVP, setShowFindRSVP] = useState(false);
  // "Find my seat", signed in: the account is asked in the one tap and its seat's page opens (C13).
  // Only an account that holds no seat here gets the sheet, which then asks for the number or email used.
  const { user: signedInUser } = useAuth();
  const [findingSeat, setFindingSeat] = useState(false);
  const [accountTried, setAccountTried] = useState<string | null>(null);
  const findMySeat = () => {
    if (findingSeat) return;
    if (!slug || !hasToken()) { setAccountTried(null); setShowFindRSVP(true); return; }
    setFindingSeat(true);
    api.rsvp.findByAccount(slug)
      .then((found: { magic_token?: string | null } | null) => {
        const token = typeof found?.magic_token === 'string' ? found.magic_token.trim() : '';
        if (token) { navigate(`/m/${encodeURIComponent(token)}`); return; }
        setAccountTried(signedInUser?.email || signedInUser?.name || 'your account');
        setShowFindRSVP(true);
      })
      .catch(() => { setAccountTried(null); setShowFindRSVP(true); })
      .finally(() => setFindingSeat(false));
  };
  const [guidelinesExpanded, setGuidelinesExpanded] = useState(false);
  const [loadingTooLong, setLoadingTooLong] = useState(false);

  // 10s loading timeout, gives the user something to do if the worker is
  // cold-starting and React Query's silent retries haven't completed yet.
  useEffect(() => {
    if (!isLoading) { setLoadingTooLong(false); return; }
    const t = setTimeout(() => setLoadingTooLong(true), 10000);
    return () => clearTimeout(t);
  }, [isLoading]);
  const [myAttendee, setMyAttendee] = useState<any>(null);
  // Only move focus when the form the guest was using has been replaced.
  // A saved pass arriving on page load should not take focus.
  const focusNewPass = React.useRef(false);
  const focusPassStatus = React.useCallback((heading: HTMLHeadingElement | null) => {
    if (heading && focusNewPass.current) {
      focusNewPass.current = false;
      heading.focus();
    }
  }, []);
  // A guest with a seat at a person's table may write to its host; a seat found by the account carries no number, so its own page is read once.
  const seatToken: string | null = myAttendee && !('host_whatsapp' in myAttendee) && myAttendee.status === 'confirmed'
    ? (myAttendee.magic_token || myAttendee.magicToken || null) : null;
  const seatPage = useQuery({
    queryKey: ['seat-host-whatsapp', seatToken],
    queryFn: () => api.rsvp.get(seatToken!),
    enabled: Boolean(seatToken),
    retry: false,
    staleTime: 60_000,
  });
  const seatWhatsapp: string | null = typeof (seatPage.data as any)?.attendee?.host_whatsapp === 'string' ? (seatPage.data as any).attendee.host_whatsapp : null;
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const { mutateAsync: cancelSeat, isPending: cancelling } = useCancelRSVP(myAttendee?.magic_token || myAttendee?.magicToken || '');
  const [cancelFeedback, setCancelFeedback] = useState('');

  // Parallax for flyer image
  const { ref: heroRef, offset: parallaxOffset } = useParallax(0.3);
  const reducedMotion = useReducedMotion();

  // OG meta tags for social sharing previews
  useEffect(() => {
    if (!event) return;

    const evRaw = event as TeaEvent & Record<string, any>;
    const evDate: string = evRaw.eventDate ?? evRaw.event_date;
    const { date } = formatEventDate(evDate, evRaw.timezone);
    document.title = `${event.title} · Teajia`;

    const setMeta = (name: string, content: string, prop = false) => {
      const sel = prop
        ? `meta[property="${name}"]`
        : `meta[name="${name}"]`;
      let el = document.querySelector<HTMLMetaElement>(sel);
      if (!el) {
        el = document.createElement('meta');
        prop ? el.setAttribute('property', name) : el.setAttribute('name', name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    // A person's table with no area given names no place (H13 finding 1).
    const rawEvent = event as PublicEvent & Record<string, any>;
    const place: string | undefined = rawEvent.areaHint ?? rawEvent.area_hint ?? rawEvent.locationName ?? rawEvent.location_name
      ?? (rawEvent.private_host === true ? undefined : 'Taipei');
    const description = event.description
      ? event.description.slice(0, 140)
      : place ? `${date} · ${place}` : date;

    setMeta('description', description);
    setMeta('og:title', event.title, true);
    setMeta('og:description', description, true);
    setMeta('og:type', 'event', true);
    setMeta('og:url', window.location.href, true);
    if (event.flyerImageUrl) {
      setMeta('og:image', event.flyerImageUrl, true);
    }
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', event.title);
    setMeta('twitter:description', description);
    if (event.flyerImageUrl) {
      setMeta('twitter:image', event.flyerImageUrl);
    }

    return () => {
      document.title = SITE_TITLE;
    };
  }, [event]);

  // The signed-in person's own seat here, or (signed out) one this browser asked for: their
  // state and a way back to their page instead of the form (H13 finding 3).
  // Asked again when the seat sheet closes, so a request just sent shows at once.
  const [seatLookups, setSeatLookups] = useState(0);
  const [seatLookup, setSeatLookup] = useState<'checking' | 'ready' | 'failed'>('checking');
  const seatNotice = seatLookup === 'failed'
    ? <LoadFailed sentence="We couldn’t open your seat just now." onRetry={() => {
      setSeatLookup('checking');
      setSeatLookups(n => n + 1);
    }} />
    : seatLookup === 'checking' ? <p role="status" className="subtitle">Checking your seat…</p> : null;

  // Back from "Keep this sit": the seat asked for on this
  // device becomes the account's (worker/src/seatKeep.ts), once.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('keep') !== '1' || !slug || !hasToken()) return;
    params.delete('keep');
    const search = params.toString();
    navigate(`${location.pathname}${search ? `?${search}` : ''}${location.hash}`, { replace: true });
    let token: string | null = null;
    try { token = localStorage.getItem(`teajia_rsvp_${slug}`); } catch { /* private mode */ }
    if (!token) return;
    api.rsvp.keep(token).catch(() => undefined).finally(() => setSeatLookups(n => n + 1));
  }, [slug, location.pathname, location.search, location.hash, navigate]);
  useEffect(() => {
    if (!slug || !event) return;
    let live = true;
    const key = `teajia_rsvp_${slug}`;
    const lookup = async () => {
      let token: string | null = null;
      try { token = localStorage.getItem(key); } catch { /* private mode */ }
      if (hasToken()) {
        // A seat requested before sign-in may only be known to this device.
        const account = await api.rsvp.findByAccount(slug).catch(error => {
          if (!token && isTransientApiError(error)) throw error;
          return null;
        });
        if (!live) return;
        const seat = usableSeat(account);
        if (seat) { setMyAttendee(seat); return; }
      }
      if (!token) return;
      try {
        const response = await api.rsvp.get(token);
        if (!live) return;
        const data = response?.attendee ?? response;
        const seat = usableSeat(data);
        if (seat) { setMyAttendee(seat); return; }
        if (data?.status !== 'cancelled' && data?.status !== 'denied') {
          throw new Error('Incomplete seat response');
        }
      } catch (error) {
        // A timeout or service interruption must never erase a guest's only way back.
        if (!(error instanceof ApiError && (error.status === 404 || error.status === 410))) throw error;
      }
      if (!live) return;
      // The invitation can hear about a withdrawn seat before the guest
      // opens their own link again. Retire only that seat's private data.
      void forgetWay(token);
      queryClient.removeQueries({ queryKey: ['guest-management', token], exact: true });
      queryClient.removeQueries({ queryKey: ['seat-host-whatsapp', token], exact: true });
      try {
        if (localStorage.getItem(key) === token) localStorage.removeItem(key);
      } catch { /* private mode */ }
      setMyAttendee(null);
    };
    lookup().then(
      () => { if (live) setSeatLookup('ready'); },
      () => { if (live) setSeatLookup('failed'); },
    );
    return () => { live = false; };
  }, [slug, event, seatLookups, queryClient]);

  if (isLoading) {
    return (
      <div className="page-bleed min-h-screen bg-tea-bg flex items-center justify-center px-6" role="status">
        <div className="text-center max-w-xs">
          <span className="sr-only">Loading the table</span>
          <div className="animate-pulse">
            <div className="w-12 h-12 rounded-full bg-tea-gold/10 mx-auto mb-4" />
            <div className="h-3 w-32 bg-tea-text-sec/10 rounded-md mx-auto" />
          </div>
          {loadingTooLong && (
            <p className="text-ui-12 text-tea-text-dim mt-8 leading-relaxed">
              Taking a moment. If this stays stuck, try refreshing the page.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (isError || !event) {
    const missing = !isError || (error as { status?: number } | null)?.status === 404;
    return (
      <div className="page-bleed min-h-screen bg-tea-bg flex items-center justify-center px-6">
        <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6">
          <h1 className="h2 mb-3">Table not found</h1>
          <p className="text-ui-12 text-tea-text-dim leading-relaxed mb-6">
            {missing ? 'The host may have taken it down, or the link is not complete.' : 'It could not be opened just now. Try again in a moment.'}
          </p>
          <button
            onClick={() => navigate('/')}
            className="btn-primary"
          >
            Return home
          </button>
        </div>
      </div>
    );
  }

  // The public endpoint returns raw snake_case JSON. Access camelCase with snake_case fallback
  // throughout this component. Fields added to the SELECT in handleGetEventBySlug are returned
  // as snake_case; fields that have gone through mapEvent() arrive as camelCase.
  const ev = event as PublicEvent & Record<string, any>;
  const eventDate: string = ev.eventDate ?? ev.event_date;
  const flyerImageUrl: string | undefined = ev.flyerImageUrl ?? ev.flyer_image_url;
  const locationName: string | undefined = ev.locationName ?? ev.location_name;
  // The tea space it is held in opens that space's own page (its room, table and pour).
  const teaSpace: { id: string; name: string; photos?: string[] } | null = ev.tea_space ?? null;
  // Launch 4, K4: a session at the host's own table is described by its area only.
  const tableLine = yourTableLine(ev.your_table, ev.host?.name);
  const areaHint: string | undefined = tableLine ?? ev.areaHint ?? ev.area_hint;
  const confirmedCount: number = (ev.confirmedCount ?? ev.confirmed_count) as number ?? 0;
  const seatsRemaining: number = (ev.seatsRemaining ?? ev.seats_remaining) as number ?? 0;
  const guidelinesText: string | undefined = ev.guidelinesText ?? ev.guidelines_text;
  const venueGuide: any = ev.venueGuide ?? (ev.venue_guide ? (typeof ev.venue_guide === 'string' ? JSON.parse(ev.venue_guide) : ev.venue_guide) : undefined);
  const moodHints: string[] | undefined = ev.moodHints ?? (ev.mood_hints ? (typeof ev.mood_hints === 'string' ? JSON.parse(ev.mood_hints) : ev.mood_hints) : undefined);
  // A person's table carries the default format; its label follows whether the host made it a tasting (J13 finding 4).
  const eventFormat: import('../../types/events').EventFormat | undefined = ev.private_host === true
    ? (ev.is_tasting === true ? 'public_tasting' : undefined)
    : ev.format ?? ev.event_format ?? undefined;
  const gatheringType: import('../../types/events').GatheringType | undefined = ev.gatheringType ?? ev.gathering_type ?? undefined;
  const reading = ev.reading;
  const contribution = contributionLine(event);
  // requires_approval: raw integer from worker (0 or 1); default true for old events without the column
  const rawRequiresApproval = ev.requires_approval ?? ev.requiresApproval;
  const isInstantConfirm = rawRequiresApproval === false || rawRequiresApproval === 0;
  // A hosted table's door (Launch 2). At 'link' a name is a seat, and a full table has no waiting list.
  const door: SessionDoor = ev.door === 'link' || ev.door === 'request' || ev.door === 'open' ? ev.door : null;
  // "Hosted by" and "Pouring", from the public answer: a name, linked only when it has a page.
  const sessionHost: SessionPerson | null = isSessionPerson(ev.host) ? ev.host : null;
  const pouring: SessionPerson[] = Array.isArray(ev.pouring) ? ev.pouring.filter(isSessionPerson) : [];
  // A person's own table rather than a shop's session (the public answer's private_host).
  const privateHost = ev.private_host === true;

  // The tea space's first still, the table's picture when the host gave none (Adrian, 2026-12-15).
  const spaceStill = (ev.tea_space?.photos as unknown[] | undefined)?.map(String).find(url => !isBandFilm(url));
  const { date: formattedDate, time: formattedTime, day: formattedDay } = formatEventDate(eventDate, ev.timezone);
  // A session whose time has passed takes no more seats, even before anyone
  // marks it closed: the worker already refuses the booking, so the page must
  // not offer one. Only a closed session has a recap to link to.
  const isClosed = event.status === 'closed';
  const isCompleted = isClosed || sessionHasEnded({ event_date: ev.event_date ?? ev.eventDate, event_end_date: ev.event_end_date ?? ev.eventEndDate, timezone: ev.timezone });
  const isCancelled = event.status === 'archived';
  const isFull = seatsRemaining === 0;
  const canRSVP = !isCompleted && !isCancelled && !isFull;
  const showWaitlist = !isCompleted && !isCancelled && isFull && door !== 'link';
  const tableFull = !isCompleted && !isCancelled && isFull && door === 'link';
  const showInterestOnly = isCompleted || isCancelled;

  const teaGradients: Record<string, string[]> = {
    'aged-liu-bao-may-2026': ['#3d2817', '#1a0e08', '#5a3a20'],
    'yancha-workshop-may-2026': ['#4a2818', '#1f0d05', '#6b3a1e'],
    'quiet-sitting-may-2026': ['#1f1a14', '#0c0a08', '#2e2820'],
    'wild-puerh-may-2026': ['#3a2a15', '#1a1108', '#544020'],
  };
  const gradientColors = (slug && teaGradients[slug]) || ['#3d2817', '#1a0e08', '#5a3a20'];

  // An upcoming session is an invitation: one pass (Adrian, 2026-12-02, the
  // ticket look). A session that is over or cancelled keeps the page below.
  if (!isCompleted && !isCancelled) {
    const capacity = Number(ev.total_capacity ?? ev.totalCapacity ?? ev.capacity) || null;
    const seatsLine = seatsTakenWords(capacity, seatsRemaining);
    const hostName = sessionHost?.name ?? ev.account_name ?? ev.accountName ?? null;
    const hostFirst = (hostName ?? '').split(/\s+/)[0] || null;
    const venuePhotos: string[] = Array.isArray(ev.venue_photos ?? ev.venuePhotos) ? (ev.venue_photos ?? ev.venuePhotos) : [];
    const photo = flyerImageUrl || venuePhotos[0] || null;
    const inviteUrl = `${window.location.origin}/event/${encodeURIComponent(slug ?? '')}`;
    const myToken: string | null = myAttendee ? (myAttendee.magic_token || myAttendee.magicToken || null) : null;
    // A person's table shows the card its host wrote (Adrian, 2026-12-05).
    const clock = tableClock(eventDate, ev.timezone ?? null);
    // How it runs, when the host said (gatheringTiming.ts): its kind and its close on the table's clock.
    const timingKind: 'timetable' | 'free_flow' | null = ev.timing_kind === 'timetable' || ev.timing_kind === 'free_flow' ? ev.timing_kind : null;
    const endDate: string | null = ev.event_end_date ?? ev.eventEndDate ?? null;
    const timing = timingKind && endDate
      ? { flow: timingKind, start: clock.time, until: tableClock(endDate, ev.timezone ?? null).time, moments: flowMoments(ev.session_flow ?? ev.sessionFlow) }
      : null;
    const cardSpace = teaSpace
      ? { id: teaSpace.id, name: teaSpace.name, cover: spaceStill ? mediaUrl(spaceStill) : photo }
      : null;
    const hostWhatsapp: string | null = typeof myAttendee?.host_whatsapp === 'string' ? myAttendee.host_whatsapp : seatWhatsapp;
    // The seat: the pass once held, the form while a place is open, or the full line; shared by both cards.
    const seatBlock = (
      <>
            {myAttendee ? (
              <YourPass statusRef={focusPassStatus} byRequest={privateHost && door === 'request' && anyoneHostsOpen()}
                status={myAttendee.status} name={myAttendee.full_name ?? myAttendee.fullName}
                token={myToken} inviteUrl={inviteUrl} title={event.title} signedIn={hasToken()}
                ownLink={door === 'link' ? (myAttendee.link ?? null) : null}>
                {myToken && <AskForATea token={myToken} hostName={hostFirst} />}
              </YourPass>
            ) : seatNotice ?? ((canRSVP || showWaitlist) && slug ? (
              <>
                {showWaitlist && <p className="subtitle mb-4">The table is full. Ask for a place on the waiting list.</p>}
                <Suspense fallback={null}>
                  <RSVPFormSheet slug={slug} onClose={() => undefined}
                    accountLocationCountry={(event as any).account_location_country} timezone={ev.timezone}
                    requiresApproval={!isInstantConfirm} door={door} title={ev.title}
                    inline={{
                      waitlist: showWaitlist,
                      hostName: hostFirst,
                      onAsked: answer => {
                        focusNewPass.current = true;
                        setMyAttendee({ ...answer, status: answer.status ?? (isInstantConfirm ? 'confirmed' : 'requested') });
                        setSeatLookups(n => n + 1);
                      },
                    }} />
                </Suspense>
                <p className="mt-4 text-center text-ui-13 text-tea-text-sec">
                  Asked already?{' '}
                  <button onClick={findMySeat} disabled={findingSeat} data-testid="find-my-seat" className="tap-target font-semibold text-tea-readgold hover:text-tea-gold-lt">Find my seat</button>
                </p>
              </>
            ) : (
              <p className="subtitle" data-testid="table-full">This table is full.</p>
            ))}
      </>
    );
    const flow: Array<{ title: string; description?: string; duration_minutes?: number }> = (() => {
      const raw = ev.sessionFlow ?? ev.session_flow;
      try {
        const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return Array.isArray(list) ? list.filter((step: any) => step && typeof step.title === 'string' && step.title.trim()) : [];
      } catch { return []; }
    })();
    const moodLine = (moodHints ?? []).map(hint => String(hint).trim()).filter(Boolean).join(' · ');
    const goodToKnow = [
      ...(moodLine ? [moodLine] : []),
      ...(guidelinesText ?? '').split('\n').map(line => line.trim()).filter(Boolean),
    ];
    const facts = [
      { label: 'When', value: formattedTime, note: `${formattedDay}, ${formattedDate}` },
      ...((locationName || areaHint) ? [{
        label: 'Where',
        value: teaSpace
          ? <Link to={teaSpacePath(teaSpace.id)} className="tap-target underline underline-offset-4" data-testid="session-tea-space">{locationName || teaSpace.name}</Link>
          : locationName || <span data-testid="session-area">{areaHint}</span>,
        note: locationName && areaHint && locationName !== areaHint ? <span data-testid="session-area">{areaHint}</span> : undefined,
      }] : []),
      ...(hostName ? [{
        label: 'Host',
        value: <span data-testid="session-host">{sessionHost ? <PersonName person={sessionHost} /> : hostName}</span>,
        note: pouring.length > 0 ? (
          <span data-testid="session-pouring">
            Pouring:{' '}
            {pouring.map((person, index) => (
              <React.Fragment key={`${person.name}-${index}`}>{index > 0 && ', '}<PersonName person={person} /></React.Fragment>
            ))}
          </span>
        ) : publicTeaMenu.length > 0 ? `pours ${publicTeaMenu.length === 1 ? 'one tea' : `${publicTeaMenu.length} teas`}` : undefined,
      }] : []),
      ...(seatsLine ? [{ label: 'Seats', value: isFull ? 'The table is full' : seatsLine, note: <SeatDots capacity={capacity} remaining={seatsRemaining} /> }] : []),
    ];
    return (
      <div className={`min-h-screen bg-tea-bg ${reducedMotion ? '' : 'animate-[fadeIn_0.5s_ease-out]'}`}>
        <div className="mx-auto max-w-xl px-4 pt-14 md:pt-10 lg:pb-4">
          <button
            onClick={() => { if (window.history.length > 1) navigate(-1); else navigate('/'); }}
            className="tap-target absolute left-4 top-3 z-dropdown flex h-9 w-9 items-center justify-center rounded-full text-tea-text-sec transition-colors hover:text-tea-text"
            aria-label="Back"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M19 12H5m7-7l-7 7 7 7"/></svg>
          </button>
          {isAdmin && event.id && (
            <button onClick={() => navigate(`/admin/events/${event.id}`)} className="btn-primary btn-afloat absolute right-4 top-3 z-dropdown">
              <Edit3 size={13} /> Edit
            </button>
          )}

          {slug && <HostTableBar slug={slug} ended={false} />}
          {privateHost && door ? (
            <>
              <TableGuestCard title={event.title} area={areaHint ?? ''} space={cardSpace} date={clock.date} time={clock.time} until={endDate ? tableClock(endDate, ev.timezone ?? null).time : ''}
                zone={zoneIfElsewhere(eventDate, ev.timezone)}
                seats={capacity ?? 0} taken={Math.max(0, (capacity ?? 0) - seatsRemaining)} door={door}>
                {(canRSVP || showWaitlist) && !myAttendee && !seatNotice && (
                  <a href="#table-join" className="btn-primary tap-target">{showWaitlist ? 'Join the waiting list' : 'Join'}</a>
                )}
                {hostWhatsapp && (
                  <a href={buildWhatsAppUrl(hostWhatsapp, `About ${event.title}`)} target="_blank" rel="noreferrer" className="btn-secondary tap-target"
                    data-testid="table-whatsapp-host">WhatsApp the host</a>
                )}
                {teaSpace && (
                  <Link to={teaSpacePath(teaSpace.id)} className="btn-quiet tap-target" data-testid="table-see-space">See the space</Link>
                )}
              </TableGuestCard>
              {timing && <GatheringTimingShown {...timing} />}
              <p className="mt-3 text-center text-ui-13 text-tea-text-sec">
                {eventFormat && (
                  <>
                    <span className="label-caps text-tea-text-sec">{EVENT_FORMAT_LABELS[eventFormat]}</span>
                    {hostName && ' · '}
                  </>
                )}
                {hostName && <span data-testid="session-host">Hosted by {sessionHost ? <PersonName person={sessionHost} /> : hostName}</span>}
                {pouring.length > 0 && (
                  <span data-testid="session-pouring">
                    {' · '}Pouring:{' '}
                    {pouring.map((person, index) => (
                      <React.Fragment key={`${person.name}-${index}`}>{index > 0 && ', '}<PersonName person={person} /></React.Fragment>
                    ))}
                  </span>
                )}
              </p>
              {contribution && <p className="mt-1 text-center text-ui-13 text-tea-text-sec" data-testid="session-contribution">{contribution}</p>}
              <section id="table-join" className="mt-6 scroll-mt-20" aria-label="Your seat">
                {seatBlock}
              </section>
            </>
          ) : (
          <InvitationPass
            photoUrl={photo}
            photoAlt={locationName || event.title}
            eyebrow={myAttendee ? 'Your pass' : hostFirst ? `${hostFirst} invites you` : 'You are invited'}
            title={event.title}
            subtitle={event.subtitle}
            line={contribution ? <span data-testid="session-contribution">{contribution}</span> : null}
            facts={facts}
          >
            {seatBlock}
          </InvitationPass>
          )}

          {goodToKnow.length > 0 && (
            <section className="mt-10" aria-labelledby="good-to-know" data-testid="good-to-know">
              <h2 id="good-to-know" className="label-caps text-tea-gold">Good to know</h2>
              <ul className="mt-3 divide-y divide-tea-border border-y border-tea-border">
                {goodToKnow.map((line, index) => (
                  <li key={index} className="py-3 text-ui-16 text-tea-text">{line}</li>
                ))}
              </ul>
            </section>
          )}

          {event.description && (
            <p className="body-prose mt-8 whitespace-pre-line">{event.description}</p>
          )}
          {reading && (
            <a href={`/article/${encodeURIComponent(reading.slug)}`}
              className="tap-target mt-6 inline-flex flex-wrap items-center gap-1.5 text-ui-14 text-tea-gold hover:text-tea-gold-lt">
              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>To read before you come: {reading.title}</span>
            </a>
          )}

          {/* Once the seat is asked for: how the sit goes. The teas show to everyone, as the shop's own rows. */}
          {myAttendee && flow.length > 0 && !(privateHost && timing?.flow === 'timetable') && (
            <section className="mt-10" aria-labelledby="how-it-goes" data-testid="how-it-goes">
              <h2 id="how-it-goes" className="label-caps text-tea-gold">How the sit goes</h2>
              <ol className="mt-4 border-l border-tea-border pl-5">
                {flow.map((step, index) => (
                  <li key={index} className="relative pb-5 last:pb-0">
                    <span className="absolute -left-[25px] top-2 h-2 w-2 rounded-full bg-tea-gold" aria-hidden="true" />
                    <p className="font-display text-ui-20 text-tea-text">
                      {step.title}
                      {step.duration_minutes ? <span className="ml-2 text-ui-14 text-tea-text-sec">{step.duration_minutes} min</span> : null}
                    </p>
                    {step.description && <p className="subtitle text-ui-15">{step.description}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}
          {publicTeaMenu.length > 0 && (
            <div className="mt-10" data-testid="pass-teas">
              <PublicTeaMenuSection items={publicTeaMenu} onAddToCart={onAddToCart} host={hostFirst || undefined} />
            </div>
          )}

          {slug && (
            <ShareLinkRow url={inviteUrl} message={`${ev.title}:`} label="Pass the invitation on" className="mt-10 text-center" />
          )}
          <div className="pb-12 pt-6 text-center">
            {slug && <ReportLink targetKind="session" targetSlug={slug} />}
          </div>
        </div>
        {showFindRSVP && slug && (
          <Suspense fallback={null}>
            <FindRSVPSheet slug={slug} accountTried={accountTried} onClose={() => setShowFindRSVP(false)} openOn={dialCountryForTable({ country: (event as any).account_location_country, timezone: ev.timezone })} />
          </Suspense>
        )}
      </div>
    );
  }

  const heroPhoto = flyerImageUrl || (spaceStill ? mediaUrl(spaceStill) : undefined);
  return (
    <div className={`min-h-screen bg-tea-bg ${reducedMotion ? '' : 'animate-[fadeIn_0.5s_ease-out]'}`}>
      {/* Hero: the flyer, else the tea space's photograph, else a gradient */}
      <div ref={heroRef} className="relative w-full pb-6">
        {heroPhoto ? (
          <div className="w-full overflow-hidden" style={{ maxHeight: '70vh' }}>
            <div style={{ transform: `translateY(${reducedMotion ? 0 : parallaxOffset}px)` }}>
              <div style={{ minHeight: '50vh', maxHeight: '75vh' }}>
                <img
                  src={heroPhoto}
                  alt={flyerImageUrl ? event.title : teaSpace?.name ?? event.title}
                  fetchPriority="high"
                  className="w-full h-full object-cover"
                  style={{ minHeight: '50vh', maxHeight: '75vh', objectFit: 'cover' }}
                />
              </div>
            </div>
            <div className="absolute inset-x-0 top-0 bottom-6 bg-gradient-to-t from-tea-bg via-tea-bg/20 to-transparent pointer-events-none" />
          </div>
        ) : (
          <div
            className="w-full relative overflow-hidden"
            style={{
              height: '280px',
              background: `radial-gradient(ellipse at 30% 40%, ${gradientColors[2]} 0%, ${gradientColors[0]} 50%, ${gradientColors[1]} 100%)`,
            }}
          >
            <div
              className="absolute inset-0"
              style={{ background: `radial-gradient(circle at 70% 30%, rgba(184,146,78,0.13) 0%, transparent 40%)` }}
            />
            <div
              className="absolute bottom-0 left-0 right-0"
              style={{ height: '50%', background: `linear-gradient(to top, var(--tea-bg), transparent)` }}
            />
          </div>
        )}

        {/* Back button, top-left, text-tea-text-sec hover floor (§15) */}
        <button
          onClick={() => {
            if (window.history.length > 1) navigate(-1);
            else navigate('/');
          }}
          className="tap-target absolute top-3 left-4 z-dropdown flex items-center justify-center w-9 h-9 rounded-full bg-tea-bg/60 text-tea-text-sec hover:text-tea-text transition-colors backdrop-blur-md"
          aria-label="Back"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M19 12H5m7-7l-7 7 7 7"/>
          </svg>
        </button>

        {/* Admin edit shortcut */}
        {/* A private host's session carries no id (worker, A2 F4), so no Edit. */}
        {isAdmin && event.id && (
          <button
            onClick={() => navigate(`/admin/events/${event.id}`)}
            className="btn-primary btn-afloat absolute top-3 right-4 z-dropdown"
          >
            <Edit3 size={13} /> Edit
          </button>
        )}

        {/* Availability badge hanging below hero */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
          {!isCompleted && !isCancelled && <AvailabilityBadge slug={slug!} />}
        </div>
      </div>

      {/* Content, editorial reader chrome */}
      <div className="max-w-2xl mx-auto px-4 md:px-6 pt-12 lg:pb-4">
        {slug && <HostTableBar slug={slug} ended={isCompleted} />}
        {/* Title block */}
        <div className="text-center mb-10">
          {isCancelled && (
            <p className="label-caps text-tea-error mb-4">Event cancelled</p>
          )}
          {isCompleted && (
            <p className="label-caps text-tea-text-dim mb-4">Session complete</p>
          )}

          {/* Date eyebrow */}
          <p className="label-caps text-tea-text-dim mb-4">
            {formattedDay} · {formattedDate}
          </p>

          {/* Title, .h1 hero */}
          <h1 className="h1 mb-3">
            {event.title}
          </h1>

          {/* Descriptor, italic subtitle */}
          {event.subtitle && (
            <p className="subtitle mb-5">
              {event.subtitle}
            </p>
          )}

          {/* Gathering type / format, .label-caps */}
          {(eventFormat || gatheringType) && (
            <div className="flex items-center justify-center gap-2 mb-4">
              {eventFormat && (
                <span className="label-caps text-tea-text-sec">
                  {EVENT_FORMAT_LABELS[eventFormat] ?? eventFormat}
                </span>
              )}
              {eventFormat && gatheringType && (
                <span className="text-ui-10 text-tea-text-dim">·</span>
              )}
              {gatheringType && (
                <span className="label-caps text-tea-text-sec">
                  {GATHERING_TYPE_LABELS[gatheringType] ?? gatheringType}
                </span>
              )}
            </div>
          )}

          {/* Time */}
          <p
            className="text-ui-15 text-tea-readgold mb-4"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {formattedTime}
          </p>

          {/* Area hint (not full address) or location name, .label-caps.
              A person's table with no area given shows no place line at all;
              a shop's session keeps its own words (H13 finding 1). */}
          {(areaHint || locationName || !privateHost) && (
            <div className="flex items-center justify-center gap-1.5 mb-5" data-testid="session-area">
              <MapPin className="w-[11px] h-[11px] shrink-0 text-tea-text-dim" />
              <span className="label-caps text-tea-text-sec">
                {areaHint || locationName || 'Location shared after RSVP'}
              </span>
            </div>
          )}

          {contribution && (
            <p data-testid="session-contribution" className={`${TYPOGRAPHY_CLASSES.body} text-tea-text-sec break-words mb-5`}>
              {contribution}
            </p>
          )}

          {(sessionHost || pouring.length > 0) && (
            <div className="flex flex-col items-center gap-1 mb-6 text-ui-13 text-tea-text-sec" data-testid="session-people">
              {sessionHost && (
                <p data-testid="session-host">Hosted by <PersonName person={sessionHost} /></p>
              )}
              {pouring.length > 0 && (
                <p data-testid="session-pouring">
                  Pouring:{' '}
                  {pouring.map((person, index) => (
                    <React.Fragment key={`${person.name}-${index}`}>
                      {index > 0 && ', '}
                      <PersonName person={person} />
                    </React.Fragment>
                  ))}
                </p>
              )}
            </div>
          )}

          <SessionSeriesLine series={ev.series} />

          {reading && (
            <a
              href={`/article/${encodeURIComponent(reading.slug)}`}
              className="tap-target inline-flex items-center justify-center gap-1.5 mb-6 text-ui-12 text-tea-gold hover:text-tea-gold-lt transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>To read before you come</span>
              <span aria-hidden="true">·</span>
              <span>{reading.title}</span>
            </a>
          )}

          {/* Confirmed seat count + opt-in guest names */}
          {confirmedCount > 0 && !isCompleted && (() => {
            const confirmedNames: string[] = ev.confirmed_names ?? ev.confirmedNames ?? [];
            const extra = confirmedCount - confirmedNames.length;
            return (
              <div className="flex flex-col items-center gap-1 mb-6">
                <div className="flex items-center gap-2 text-tea-text-sec">
                  <Users className="w-3.5 h-3.5" />
                  <span className="text-ui-12">
                    {confirmedCount} {confirmedCount === 1 ? 'seat' : 'seats'} confirmed
                    {seatsRemaining > 0 && seatsRemaining <= 3 && !isFull && !isCompleted && !isCancelled && (
                      <span className="text-tea-readgold"> · only {seatsRemaining} {seatsRemaining === 1 ? 'seat' : 'seats'} left</span>
                    )}
                  </span>
                </div>
                {confirmedNames.length > 0 && (
                  <p className="text-ui-11 text-tea-text-dim text-center">
                    {confirmedNames.join(', ')}{extra > 0 ? ` +${extra} more` : ''}
                  </p>
                )}
              </div>
            );
          })()}

          {/* Countdown */}
          {!isCompleted && !isCancelled && (
            <EventCountdown eventDate={eventDate} className="mb-8" />
          )}

          {/* Your own seat: its state and your page, instead of the form (H13 finding 3). */}
          {myAttendee && !isCompleted && !isCancelled && (
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2 mb-1">
                <UserCheck size={14} className="text-tea-gold" />
                <p className="text-ui-12 text-tea-text-sec" data-testid="my-seat">
                  {mySeatWords(myAttendee.status)}
                </p>
              </div>
              <div className="grid gap-2 grid-cols-2">
                <Link
                  to={`/m/${encodeURIComponent(myAttendee.magic_token || myAttendee.magicToken)}`}
                  className="btn-secondary tap-target"
                >
                  Open your page
                </Link>
                <button
                  onClick={() => setShowCancelConfirm(true)}
                  className="btn-secondary btn-danger"
                >
                  Cancel {myAttendee.status === 'confirmed' ? 'My Seat' : 'Registration'}
                </button>
              </div>
              {showCancelConfirm && (
                <div className="bg-tea-surface border border-tea-border rounded-xl p-5 space-y-3">
                  <p className="text-ui-15 text-tea-text text-center" style={{ fontFamily: 'var(--font-display)' }}>Cancel your spot?</p>
                  <p className="text-ui-12 text-tea-text-sec text-center">This can't be undone. We'll let the host know.</p>
                  {cancelFeedback && <p role="alert" className="text-ui-12 text-tea-error text-center">{cancelFeedback}</p>}
                  <div className="flex justify-between items-center gap-2 pt-1">
                    <button
                      onClick={() => { setShowCancelConfirm(false); setCancelFeedback(''); }}
                      disabled={cancelling}
                      className="px-3 py-2 text-xs font-semibold text-tea-text-sec hover:text-tea-text transition-colors"
                    >
                      Keep my seat
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await cancelSeat(undefined);
                          // A new request from this browser is a new seat.
                          if (slug) forgetSeatKey(slug);
                          setMyAttendee(null);
                          setShowCancelConfirm(false);
                        } catch {
                          setCancelFeedback('Could not cancel. Please contact us directly.');
                        }
                      }}
                      disabled={cancelling}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-tea-error text-tea-bg text-xs font-semibold hover:bg-tea-error/90 transition-colors disabled:opacity-40"
                    >
                      {cancelling ? 'Cancelling…' : 'Yes, cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CTA block */}
          {!myAttendee && seatNotice}
          {canRSVP && !myAttendee && !seatNotice && (
            // Default CTA, canonical primary button
            <div className="space-y-2.5">
              <button
                onClick={() => setShowRSVP(true)}
                className="btn-primary btn-primary-lg w-full"
              >
                {isInstantConfirm ? 'Reserve my seat' : 'Request your seat'}
              </button>
              {isInstantConfirm && (
                <p className="text-center text-ui-11 text-tea-text-dim">
                  Confirmed instantly · subject to capacity
                </p>
              )}
            </div>
          )}

          {/* Full / waitlist state */}
          {showWaitlist && !myAttendee && !seatNotice && (
            <div className="space-y-4">
              <p className="subtitle">
                The table is full.
              </p>
              <button
                onClick={() => setShowRSVP(true)}
                className="btn-secondary w-full"
              >
                Join the waiting list
              </button>
              <div className="pt-2">
                <p className="text-ui-12 text-tea-text-sec mb-3">Or tell me about the next table:</p>
                <Suspense fallback={null}>
                  <InterestCapture slug={slug!} />
                </Suspense>
              </div>
            </div>
          )}

          {/* A full table at a by-link door: said plainly, with no waiting list in this launch. */}
          {tableFull && !myAttendee && !seatNotice && (
            <p className="subtitle" data-testid="table-full">This table is full.</p>
          )}

          {/* The invitation, passed on by whoever holds it. */}
          {slug && (
            <ShareLinkRow
              url={`${window.location.origin}/event/${encodeURIComponent(slug)}`}
              message={`${ev.title}:`}
              className="pt-3"
            />
          )}

          {!myAttendee && !seatNotice && (canRSVP || showWaitlist) && (
            <p className="text-center text-ui-12 text-tea-text-sec py-2">
              Asked already?{' '}
              <button
                onClick={findMySeat} disabled={findingSeat} data-testid="find-my-seat"
                className="tap-target text-tea-readgold hover:text-tea-gold-lt transition-colors font-semibold"
              >
                Find my seat
              </button>
            </p>
          )}

          {/* Closed / archived, recap link + interest capture */}
          {showInterestOnly && (
            <div className="max-w-xs mx-auto space-y-5">
              {/* Your own seat at a finished sit: the way back to your teas, photographs and note. */}
              {isCompleted && !isCancelled && myAttendee?.status === 'confirmed' && (myAttendee.magic_token || myAttendee.magicToken) && (
                <Link to={`/m/${encodeURIComponent(myAttendee.magic_token || myAttendee.magicToken)}`}
                  className="btn-secondary tap-target w-full" data-testid="my-after-sit">
                  After the sit
                </Link>
              )}
              {/* Recap link, shown for completed events */}
              {isClosed && ev.recap_published === true && slug && (
                <button
                  onClick={() => navigate(`/event/${slug}/recap`)}
                  className="btn-secondary w-full group"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  View session recap
                </button>
              )}
              <p className="text-ui-12 text-tea-text-sec">Notify me of the next one:</p>
              <Suspense fallback={null}>
                <InterestCapture slug={slug!} />
              </Suspense>
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="w-8 h-px bg-tea-border mx-auto mb-8" />

        {/* Description, body-prose */}
        {event.description && (
          <div className="mb-10">
            <p className="body-prose whitespace-pre-line">
              {event.description}
            </p>
          </div>
        )}

        {/* Mood hints, serif italic dots */}
        {moodHints && moodHints.length > 0 && (
          <div className="mb-10 flex flex-wrap gap-0 justify-center">
            {moodHints.map((hint, i) => (
              <span key={i} className="subtitle text-ui-13">
                {i > 0 && <span className="mx-2 opacity-40">·</span>}
                {hint}
              </span>
            ))}
          </div>
        )}

        {/* Venue Photos, from the linked venue record */}
        {(() => {
          const raw = ev.venue_photos ?? (ev as any).venuePhotos;
          const photos: string[] = Array.isArray(raw) ? raw : [];
          return photos.length > 0 ? <VenuePhotosSection photos={photos} /> : null;
        })()}

        {/* Tea Menu Preview */}
        {publicTeaMenu.length > 0 && (
          <PublicTeaMenuSection items={publicTeaMenu} onAddToCart={onAddToCart} host={(sessionHost?.name ?? ev.account_name ?? ev.accountName ?? '').split(/\s+/)[0] || undefined} />
        )}

        {/* Guidelines (expandable) */}
        {guidelinesText && (
          <div className="mb-10">
            <button
              onClick={() => setGuidelinesExpanded(!guidelinesExpanded)}
              className="flex items-center justify-between w-full py-3 text-left group"
              aria-expanded={guidelinesExpanded}
              aria-controls="session-guidelines-panel"
            >
              <h3 className="h3 group-hover:text-tea-readgold transition-colors">
                Session guidelines
              </h3>
              <ChevronDown
                className={`w-5 h-5 text-tea-text-sec transition-transform duration-300 ${
                  guidelinesExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
            {guidelinesExpanded && (
              <div id="session-guidelines-panel" className={`pt-2 ${reducedMotion ? '' : 'animate-[fadeIn_0.3s_ease-out]'}`}>
                <ul className="space-y-3">
                  {guidelinesText.split('\n').filter(Boolean).map((guideline, idx) => (
                    <li key={idx} className="flex items-start gap-3 body-light">
                      <span className="w-1.5 h-1.5 rounded-full bg-tea-gold/40 mt-1.5 shrink-0" />
                      {guideline}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Venue guide, only show for confirmed guests, not on public page */}
        {/* (Venue guide hidden here; full address shown after approval in GuestManagement) */}

        {/* Hosted by: the public hosts, lead first, each in the first
            person. The reverse door of the profile's Hosting row. */}
        {(() => {
          const hosts: Array<PublicPerson & { role: string }> = Array.isArray(ev.hosts) ? ev.hosts : [];
          if (hosts.length === 0) return null;
          return (
            <section className="mb-6" aria-label="Hosted by" data-testid="event-hosts">
              <GroupHead label="Hosted by" />
              {hosts.map(host => (
                <IndexRow
                  key={`${host.slug}-${host.role}`}
                  to={`/people/${encodeURIComponent(host.slug)}`}
                  title={<SplitName name={host.display_name} />}
                  dek={[hostRoleLine(host.role), host.own_line].filter(Boolean).join(' ') || undefined}
                  testId="event-host-row"
                  ariaLabel={`${host.display_name}, ${hostRoleWord(host.role)}`}
                />
              ))}
            </section>
          );
        })()}

        {/* Footer: the shop, when the session names no host of its own above. */}
        <div className="text-center pt-6 pb-12">
          {!sessionHost && (
            <p className="label-caps text-tea-text-dim">
              Hosted by {ev.account_name ?? ev.accountName ?? 'Teajia'}
            </p>
          )}
          {slug && <ReportLink targetKind="session" targetSlug={slug} />}
        </div>
      </div>

      {/* RSVP Form Sheet */}
      {showRSVP && slug && !myAttendee && !seatNotice && (
        <Suspense fallback={null}>
          <RSVPFormSheet slug={slug} onClose={() => { setShowRSVP(false); setSeatLookups(n => n + 1); }} accountLocationCountry={(event as any).account_location_country} timezone={ev.timezone} requiresApproval={!isInstantConfirm} door={door} title={ev.title} />
        </Suspense>
      )}

      {/* Find RSVP Sheet */}
      {showFindRSVP && slug && (
        <Suspense fallback={null}>
          <FindRSVPSheet slug={slug} accountTried={accountTried} onClose={() => setShowFindRSVP(false)} openOn={dialCountryForTable({ country: (event as any).account_location_country, timezone: ev.timezone })} />
        </Suspense>
      )}
    </div>
  );
};

export default EventLanding;

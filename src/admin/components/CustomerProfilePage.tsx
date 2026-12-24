import React, { useState, useEffect, useMemo } from 'react';
import { stampDay } from '../../lib/serverStamp';
import { useParams, useNavigate } from 'react-router-dom';
import { useAdminBack } from '../hooks/useAdminBack';
import { ArrowLeft, MessageCircle, Leaf, Loader2, ShoppingBag, Calendar, Edit3, Package, Lock, Save } from 'lucide-react';
import { api } from '../../lib/api';
import { isNotHereYet } from '../../lib/closedPart';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { PageTop } from '../../components/shared/PageTop';
import { PageOutline } from '../../components/shared/SectionSkeleton';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { selectHasBundle, selectIsOwnerTier, useAppStore } from '../../lib/store';
import { CONTACT_RELATIONSHIP_ORDER, CONTACT_RELATIONSHIP_TAXONOMY } from '../../lib/contactTaxonomy';
import { ContactRelationshipKind, Customer } from '../types';
import { useProducts } from '../hooks/useAdminData';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import { useToast } from './Toast';
import { TeaMessageModal } from './TeaMessageModal';
import { QuickInvoiceModal } from './QuickInvoiceModal';
import { ContactTagEditor } from './contactTags/ContactTagEditor';
import { OrderPayRecipientLine } from './OrderPayLink';
import { STATUS_PILL_BASE, STATUS_PILL_VARIANTS, type StatusPillVariant } from '../constants';
import { THREADS, threadsFromStored } from '../../components/TeaDiscovery/threads';

interface CustomerTea {
  id: string;
  given_name?: string;
  product_name?: string;
  type?: string;
  origin_region?: string;
  image_url?: string;
  total_quantity: number;
  order_count: number;
  source?: 'purchased' | 'tasted_at_event';
}

interface CustomerEvent {
  id: string;
  slug?: string;
  title: string;
  event_date?: string;
  location_name?: string;
  attendee_status?: string;
  attended?: 0 | 1 | null;
}

interface CustomerJourney {
  sessionsAttended?: number;
  totalTeas?: number;
  milestones?: string[];
  teaTypeMap?: Record<string, number>;
  favorites?: string[];
  impressions?: Array<{ text: string; teaName: string; eventTitle: string; eventSlug?: string; date: string }>;
  memberSince?: string;
  portrait?: string;
  teaDiscoveryProfile?: {
    dispositionId: string | null;
    dispositionName: string | null;
    level: string | null;
    completedAt: string | null;
  } | null;
}

const fmtUSD = (v?: number | null) =>
  v == null ? '—' : `$${v.toFixed(0)}`;

const RELATIONSHIP_PILL_VARIANT: Record<ContactRelationshipKind, StatusPillVariant> = {
  buyer: 'active',
  vendor: 'success',
  event_guest: 'draft',
  collection_recipient: 'draft',
  contributor: 'draft',
  personal_connection: 'draft',
};

const relationshipLabel = (kind: ContactRelationshipKind) =>
  CONTACT_RELATIONSHIP_TAXONOMY[kind]?.shortLabel ?? kind;

const initialsFromName = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('') || '·';

const StatusPill: React.FC<{ variant?: StatusPillVariant; children: React.ReactNode }> = ({
  variant = 'draft',
  children,
}) => (
  <span className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS[variant]}`}>{children}</span>
);

const OwnerPrivateNote: React.FC<{
  customerId: string;
  onRelationshipKinds?: (kinds: ContactRelationshipKind[]) => void;
}> = ({ customerId, onRelationshipKinds }) => {
  const { showToast } = useToast();
  const [visible, setVisible] = useState(false);
  const [body, setBody] = useState('');
  const [savedBody, setSavedBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.customers.getPrivateNotes(customerId)
      .then(note => {
        if (cancelled) return;
        const nextBody = typeof note?.body === 'string' ? note.body : '';
        setBody(nextBody);
        setSavedBody(nextBody);
        setVisible(true);
      })
      .catch(() => {
        if (!cancelled) setVisible(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [customerId]);

  const save = async () => {
    setSaving(true);
    try {
      const result = await api.customers.updatePrivateNotes(customerId, body);
      setSavedBody(body);
      if (Array.isArray(result?.relationship_kinds)) {
        onRelationshipKinds?.(result.relationship_kinds);
      }
      showToast('Private note saved.', 'success');
    } catch {
      showToast('Could not save private note.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !visible) return null;

  const dirty = body !== savedBody;

  return (
    <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <Lock size={13} className="text-tea-gold" />
            <h2 className="h3">Owner private note</h2>
          </div>
          <p className="text-ui-12 text-tea-text-dim mt-1">
            Visible only to owner-tier accounts.
          </p>
        </div>
        <button
          onClick={save}
          disabled={!dirty || saving}
          className="btn-primary"
        >
          {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          Save
        </button>
      </div>
      <textarea
        value={body}
        onChange={e => setBody(e.target.value)}
        rows={4}
        placeholder="Context that belongs with the relationship, not in public or staff-facing notes…"
        className="w-full bg-tea-bg border border-tea-border rounded-md p-3 text-ui-13 text-tea-text resize-y min-h-[112px] focus:outline-none focus:border-tea-gold placeholder:text-tea-text-sec"
      />
    </section>
  );
};

// ── Main profile page ──────────────────────────────────────────────────────
/** The server sends computed_total; total is kept as a fallback. A zero is shown. */
function orderAmount(order: { computed_total?: unknown; total?: unknown }): number | null {
  for (const v of [order.computed_total, order.total]) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

export const CustomerProfilePage: React.FC = () => {
  const { customerId } = useParams<{ customerId: string }>();
  const scope = usePrivateQueryScope();
  const access = useAppStore(state => [selectIsOwnerTier(state), selectHasBundle(state, 'sell'),
    selectHasBundle(state, 'gather'), selectHasBundle(state, 'catalog'), selectHasBundle(state, 'publish')].join(','));
  // A renewal in any tab can change what this clerk may see on the same profile.
  return customerId && scope.ready
    ? <CustomerProfile key={JSON.stringify([...scope.key, access, customerId])} customerId={customerId} /> : null;
};

const CustomerProfile = ({ customerId }: { customerId: string }) => {
  const navigate = useNavigate();
  const goBack = useAdminBack('/admin/people?tab=customers');
  const { showToast } = useToast();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [teaRows, setTeas] = useState<CustomerTea[]>();
  const [eventRows, setEvents] = useState<CustomerEvent[]>();
  const [orderRows, setOrders] = useState<any[]>();
  const teas = teaRows ?? [];
  const events = eventRows ?? [];
  const orders = orderRows ?? [];
  const [journey, setJourney] = useState<CustomerJourney | null>(null);
  const [loadFailure, setLoadFailure] = useState<'missing' | 'failed' | null>(null);

  const [writing, setWriting] = useState<'recommend' | 'sample' | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);
  const { data: allProducts = [] } = useProducts({ enabled: showInvoice });

  useEffect(() => {
    if (loadFailure) return;
    let current = true;
    // Only the identity gates the page. Each history can arrive or fail independently.
    const read = <T,>(result: Promise<T>, apply: (value: T) => void) => {
      void result.then(value => { if (current && value != null) apply(value); }).catch(() => {});
    };
    api.customers.get(customerId).then(c => {
      if (!current) return;
      if (c?.id !== customerId || typeof c.name !== 'string' || !Array.isArray(c.contacts)) {
        setLoadFailure('failed');
        return;
      }
      setCustomer({
        ...c,
        relationshipKinds: Array.isArray(c.relationship_kinds)
          ? c.relationship_kinds
          : (c.relationshipKinds || []),
      });
      read(api.customers.getTeas(customerId), setTeas);
      read(api.customers.getEvents(customerId), setEvents);
      read(api.customers.getOrders(customerId), setOrders);
      read(api.events.getCustomerJourney(customerId), setJourney);
    }).catch(error => {
      if (current) setLoadFailure(isNotHereYet(error) ? 'missing' : 'failed');
    });
    return () => { current = false; };
  }, [customerId, loadFailure]);

  // Build a unified activity timeline from orders, events, and impressions.
  const timeline = useMemo(() => {
    const items: Array<{ date: string; iso: string; label: string; body: string; system?: boolean }> = [];

    orders.forEach((order: any) => {
      const iso = order.created_at || order.createdAt || '';
      items.push({
        iso,
        date: iso
          ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          : '—',
        label: 'Order',
        body: `Invoice #${order.invoice_number}${order.status ? ` · ${order.status}` : ''}`,
      });
    });

    events.forEach((evt) => {
      if (!evt.event_date) return;
      items.push({
        iso: evt.event_date,
        date: new Date(evt.event_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        label: evt.attended === 1 ? 'Session attended' : 'Event',
        body: evt.title,
      });
    });

    journey?.impressions?.forEach((imp) => {
      items.push({
        iso: imp.date,
        date: new Date(imp.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        label: 'Tasting note',
        body: `"${imp.text}" · ${imp.teaName}`,
        system: true,
      });
    });

    return items
      .filter(i => i.iso)
      .sort((a, b) => (b.iso || '').localeCompare(a.iso || ''))
      .slice(0, 10);
  }, [orders, events, journey]);

  if (loadFailure) {
    return (
      <div className="page-column h-full overflow-y-auto pb-nav-gap">
        <PageTop room back={{ onBack: goBack }} title="Customer profile" />
        {loadFailure === 'missing' ? (
          <p role="status" className={TYPOGRAPHY_CLASSES.body}>Customer not found.</p>
        ) : (
          <LoadFailed sentence="Could not load this profile." onRetry={() => setLoadFailure(null)} />
        )}
      </div>
    );
  }

  if (!customer) return <PageOutline title="Customer profile" />;

  const whatsappHandle =
    customer.contacts.find(c => c.channel === 'whatsapp')?.handle ||
    customer.whatsapp ||
    customer.phone;

  const preferredTypes: string[] = journey?.favorites?.length
    ? journey.favorites
    : Object.entries(journey?.teaTypeMap || {})
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k]) => k);

  const attendedEvents = events
    .filter(e => e.attended === 1)
    .sort((a, b) => (b.event_date || '').localeCompare(a.event_date || ''));

  const lastEvent = attendedEvents[0];

  const sessionsCount = journey?.sessionsAttended ?? customer.eventCount ?? (eventRows && attendedEvents.length) ?? '—';
  const initials = initialsFromName(customer.name);

  const orderedRelationshipKinds = CONTACT_RELATIONSHIP_ORDER.filter(
    kind => customer.relationshipKinds?.includes(kind),
  );

  const primaryContact =
    customer.email ||
    customer.contacts.find(c => c.channel === 'whatsapp')?.handle ||
    customer.whatsapp ||
    customer.phone ||
    '';

  const memberSinceText = journey?.memberSince
    ? `Member since ${new Date(journey.memberSince).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`
    : customer.company
      ? customer.company
      : '';

  return (
    <>
      <div className="h-full overflow-y-auto bg-tea-bg pb-nav-gap">
        {/* Narrow chrome */}
        <div className="max-w-3xl mx-auto px-4 md:px-6 pt-6 pb-3">
          <div className="flex items-center justify-between">
            <button
              onClick={goBack}
              className="inline-flex items-center gap-1.5 text-ui-13 text-tea-text-sec hover:text-tea-text transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>
            <button
              onClick={() => navigate(`/admin/people?customerId=${customerId}`)}
              className="btn-secondary"
            >
              <Edit3 size={13} />
              <span>Edit profile</span>
            </button>
          </div>
        </div>

        <div className="max-w-3xl mx-auto px-4 md:px-6 pb-12 space-y-6">
          {/* Identity card */}
          <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
            <div className="flex min-w-0 items-center gap-3">
              <div aria-hidden="true" className="w-12 h-12 shrink-0 rounded-full bg-tea-elevated text-tea-text-sec font-display text-ui-15 flex items-center justify-center">
                {initials}
              </div>
              <h1 className="h3 min-w-0 truncate" title={customer.name}>{customer.name}</h1>
            </div>
            {primaryContact && (
              <p className="text-ui-13 text-tea-text-sec mt-0.5 truncate">{primaryContact}</p>
            )}
            {memberSinceText && (
              <p className="text-ui-12 text-tea-text-dim mt-0.5">{memberSinceText}</p>
            )}
            {orderedRelationshipKinds.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {orderedRelationshipKinds.map(kind => (
                  <StatusPill key={kind} variant={RELATIONSHIP_PILL_VARIANT[kind] ?? 'draft'}>
                    {relationshipLabel(kind)}
                  </StatusPill>
                ))}
              </div>
            )}

            {/* Quick action bar */}
            <div className="flex flex-wrap gap-2 mt-5 pt-5 border-t border-tea-border">
              <button
                onClick={() => setWriting('recommend')}
                className="btn-primary"
              >
                <Leaf size={13} />
                <span>Recommend teas</span>
              </button>
              <button
                onClick={() => setWriting('sample')}
                className="btn-secondary"
              >
                <Package size={13} />
                <span>Send sample</span>
              </button>
              <button
                onClick={() => setShowInvoice(true)}
                className="btn-secondary"
              >
                <ShoppingBag size={13} />
                <span>Create invoice</span>
              </button>
              {whatsappHandle && (
                <a
                  href={`https://wa.me/${whatsappHandle.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                >
                  <MessageCircle size={13} />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
          </section>

          {/* Portrait, editorial detail */}
          {(journey?.portrait || preferredTypes.length > 0 || (journey?.milestones?.length ?? 0) > 0) && (
            <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
              <h2 className="h3 mb-1">Portrait</h2>
              <p className="label-caps text-tea-text-dim mb-4">Tea preferences & history</p>
              {journey?.portrait && (
                <p className="text-ui-13 text-tea-text-sec italic leading-relaxed">
                  {journey.portrait}
                </p>
              )}
              {preferredTypes.length > 0 && (
                <div className="flex items-center gap-1.5 mt-4 flex-wrap">
                  <Leaf size={11} className="text-tea-text-dim" />
                  {preferredTypes.map(t => (
                    <StatusPill key={t} variant="draft">{t}</StatusPill>
                  ))}
                </div>
              )}
              {journey?.milestones && journey.milestones.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {journey.milestones.map((m) => (
                    <StatusPill key={m} variant="active">{m}</StatusPill>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Tea Discovery: the threads that draw them, plus where they are in the
              practice. Stated preference, complementing the observed Portrait above. */}
          {journey?.teaDiscoveryProfile?.dispositionId && (() => {
            const disc = journey.teaDiscoveryProfile!;
            const threads = threadsFromStored(disc.dispositionId).map((id) => THREADS[id]).filter(Boolean);
            const name = threads.length
              ? threads.map((t) => t.name).join(' · ')
              : disc.dispositionName || 'Tea profile';
            return (
              <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
                <h2 className="h3 mb-1">Tea profile</h2>
                <p className="label-caps text-tea-text-dim mb-4">What draws them · from onboarding</p>
                <div className="bg-tea-bg border border-tea-border rounded-xl p-4">
                  <div className="font-display text-ui-20 text-tea-text leading-tight">{name}</div>
                  {threads.length > 0 && (
                    <div className="mt-2 flex flex-col gap-1.5">
                      {threads.map((t) => (
                        <p key={t.id} className="text-ui-13 text-tea-text-sec leading-relaxed">
                          <span className="text-tea-text">{t.name}</span> · {t.description}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 mt-3">
                    {disc.level && <StatusPill variant="draft">{disc.level}</StatusPill>}
                    {disc.completedAt && (
                      <span className="label-caps text-tea-text-dim">
                        {stampDay(disc.completedAt)}
                      </span>
                    )}
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Stats row */}
          <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
            <h2 className="h3 mb-4">At a Glance</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { value: String(sessionsCount), label: 'Sessions' },
                { value: String(teaRows?.length ?? '—'), label: 'Teas tried' },
                { value: String(customer.orderCount ?? orderRows?.length ?? '—'), label: 'Orders' },
                { value: fmtUSD(customer.totalSpentUSD), label: 'Total spent' },
              ].map(({ value, label }) => (
                <div key={label} className="bg-tea-bg border border-tea-border rounded-xl p-4">
                  <div className="font-mono text-ui-28 text-tea-text tabular-nums leading-none">
                    {value}
                  </div>
                  <div className="label-caps text-tea-text-dim mt-2">{label}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Tags row */}
          <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
            <h2 className="h3 mb-4">Tags</h2>
            <ContactTagEditor customerId={customer.id} />
          </section>

          {/* Relationship portrait */}
          {orderedRelationshipKinds.length > 0 && (
            <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
              <h2 className="h3 mb-1">Relationship portrait</h2>
              <p className="label-caps text-tea-text-dim mb-4">How we know them</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {orderedRelationshipKinds.map(kind => (
                  <div key={kind} className="bg-tea-bg border border-tea-border rounded-xl p-3">
                    <div className="h3 mb-1">{CONTACT_RELATIONSHIP_TAXONOMY[kind].label}</div>
                    <div className="text-ui-12 text-tea-text-sec leading-relaxed">
                      {CONTACT_RELATIONSHIP_TAXONOMY[kind].description}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recent orders */}
          {orders.length > 0 && (
            <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="h3">Recent orders</h2>
                <span className="label-caps text-tea-text-dim">{orders.length}</span>
              </div>
              <div className="border-t border-tea-border">
                {orders.slice(0, 8).map((order: any) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-3 py-3 border-b border-tea-border last:border-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-ui-13 text-tea-text tabular-nums truncate">
                        #{order.invoice_number}
                      </p>
                      {order.created_at && (
                        <p className="label-caps text-tea-text-dim mt-0.5">
                          {new Date(order.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </p>
                      )}
                      {/* Who this order is paid to, from the same component the
                          orders list uses. Renders nothing when the response
                          carries no payment object. */}
                      <OrderPayRecipientLine payment={order.payment} className="text-ui-10 mt-0.5" />
                    </div>
                    {orderAmount(order) != null && (
                      <span className="font-mono text-ui-13 text-tea-text tabular-nums">
                        ${orderAmount(order)!.toFixed(2)}
                      </span>
                    )}
                    <StatusPill
                      variant={
                        order.payment_status === 'paid'
                          ? 'success'
                          : order.payment_status === 'partial'
                            ? 'active'
                            : order.status === 'Filled'
                              ? 'active'
                              : 'draft'
                      }
                    >
                      {order.payment_status || order.status || '—'}
                    </StatusPill>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Teas tried */}
          {teas.length > 0 && (
            <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="h3">Teas tried</h2>
                <span className="label-caps text-tea-text-dim">{teas.length}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {teas.map(tea => (
                  <div
                    key={tea.id}
                    className="flex items-center gap-3 bg-tea-bg border border-tea-border rounded-xl p-3"
                  >
                    {tea.image_url ? (
                      <img src={tea.image_url} alt="" className="w-9 h-9 rounded-md object-cover shrink-0" />
                    ) : (
                      <div className="w-9 h-9 rounded-md bg-tea-elevated shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-ui-13 text-tea-text truncate">{tea.given_name || tea.product_name}</p>
                      <p className="label-caps text-tea-text-dim mt-0.5 truncate">
                        {[tea.type, tea.origin_region].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    {tea.source === 'tasted_at_event' && (
                      <StatusPill variant="draft">Session</StatusPill>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Last session highlight */}
          {lastEvent && (
            <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
              <h2 className="h3 mb-1">Last session</h2>
              <p className="label-caps text-tea-text-dim mb-4">Most recent event attended</p>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-ui-14 text-tea-text">{lastEvent.title}</p>
                  <p className="text-ui-12 text-tea-text-sec mt-0.5">
                    {lastEvent.event_date &&
                      new Date(lastEvent.event_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                    {lastEvent.location_name && ` · ${lastEvent.location_name}`}
                  </p>
                </div>
                <button
                  onClick={() => navigate(`/admin/events/${lastEvent.slug || lastEvent.id}`)}
                  className="btn-secondary shrink-0"
                >
                  <Calendar size={13} />
                  <span>View event</span>
                </button>
              </div>
              {attendedEvents.length > 1 && (
                <p className="text-ui-12 text-tea-text-dim mt-3">
                  +{attendedEvents.length - 1} earlier session{attendedEvents.length > 2 ? 's' : ''}, see Activity below
                </p>
              )}
            </section>
          )}

          {/* Activity timeline */}
          {timeline.length > 0 && (
            <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
              <h2 className="h3 mb-1">Activity</h2>
              <p className="text-ui-12 text-tea-text-dim mb-5">Customer audit thread</p>
              <ul className="relative pl-5 border-l border-tea-border space-y-5">
                {timeline.map((e, i) => (
                  <li key={i} className="relative">
                    <span
                      className={`absolute -left-[22px] top-1.5 w-2 h-2 rounded-full ${e.system ? 'bg-tea-text-dim' : 'bg-tea-gold'}`}
                    />
                    <div className="label-caps text-tea-text-dim mb-0.5">{e.date} · {e.label}</div>
                    <div className="text-ui-13 text-tea-text-sec">{e.body}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Notes (staff-facing) */}
          {customer.notes && (
            <section className="bg-tea-surface border border-tea-border rounded-xl p-5">
              <h2 className="h3 mb-1">Notes</h2>
              <p className="label-caps text-tea-text-dim mb-4">Staff-facing</p>
              <p className="text-ui-13 text-tea-text-sec leading-relaxed">{customer.notes}</p>
            </section>
          )}

          {/* Owner private note */}
          <OwnerPrivateNote
            customerId={customer.id}
            onRelationshipKinds={(kinds) => setCustomer(prev => prev ? ({ ...prev, relationshipKinds: kinds }) : prev)}
          />

          {/* Empty state */}
          {teaRows && orderRows && eventRows && !lastEvent && teas.length === 0 && orders.length === 0 && timeline.length === 0 && (
            <div className="text-center py-12 text-tea-text-dim text-ui-13">
              <p>No session history yet.</p>
              <p className="mt-1">
                When {customer.name.split(' ')[0]} attends an event and their record is linked, everything will appear here.
              </p>
            </div>
          )}
        </div>
      </div>

      {writing && (
        <TeaMessageModal
          about={writing}
          onClose={() => setWriting(null)}
          customer={customer}
          triedTeaIds={teas.map(t => t.id)}
          preferredTypes={preferredTypes}
          lastEventTitle={lastEvent?.title}
        />
      )}

      {showInvoice && (
        <QuickInvoiceModal
          isOpen
          onClose={() => setShowInvoice(false)}
          onSuccess={() => setShowInvoice(false)}
          products={allProducts}
          showToast={showToast}
          prefill={{ vendorName: customer.name }}
        />
      )}
    </>
  );
};

import { PageTop } from '../shared/PageTop';
import React, { useState, useMemo } from 'react';
import { stampMoment } from '../../lib/serverStamp';
import { Archive, RotateCcw, BookOpen, Calendar, Filter, Search, X, Mic, Pencil, Share2 } from 'lucide-react';
import { WhatThereIs, tableDoors } from '../teaTable/WhatThereIs';
import { TastingCardModal } from './TastingCard';
import { motion, AnimatePresence } from 'framer-motion';
import Fuse from 'fuse.js';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../lib/store';
import { getTeaColor, getTeaVividColor } from '../../designTokens';
import { TastingProfileStrip } from './TastingProfileStrip';
import { usePlatformPrivilege } from '../../lib/permissions';
import { formatRelativeDate, getDateGroup } from '../TeaCompass/BrowseCard';
import type { CustomerTasting, TastingRecord } from '../../types';
import { JournalTastingEditor } from './JournalTastingEditor';
import { entryEvent, latestTasting } from '../../lib/tastingAccessors';
import { flattenTastingNotes, resolveTermLabel, resolveTermIcon, LIQUOR_COLORS } from '../../data/tastingTaxonomy';
import { JournalSectionVoiceNote } from './JournalSectionVoiceNote';
import { api } from '../../lib/api';
import { persistTastingJournalEntry } from '../../lib/tastingJournalSync';
import { journalEntryMatchesId, journalEntryTime } from '../../lib/tastingJournalRead';
import { yourTablePageOpen } from '../../lib/yourTablePage';
import { useAuth } from '../../hooks/useAuth';
import { useStepParam } from '../../hooks/useStepParam';
import { JournalShareLine, JournalShareSheet, canShareFromJournal, useTastingShares } from './JournalShareLine';
import { useTeaTableMine } from '../../lib/teaTableApi';
import { teaTableOpen } from '../../lib/teaTable';
import { Button } from '../shared/Button';

interface TastingJournalProps {
  onOrderTea?: (productId: string) => void;
  initialProductId?: string | null;
  initialEntryId?: string | null;
  initialRecordId?: string;
}

type EventFilter = 'all' | 'event-only' | 'no-events';
type SortMode = 'recent' | 'rating' | 'type';

export function journalEntriesForDeepLink(
  entries: CustomerTasting[],
  productId?: string | null,
  entryId?: string | null,
): CustomerTasting[] {
  if (entryId) {
    return entries.filter(entry => journalEntryMatchesId(entry, entryId) && (!productId || entry.productId === productId));
  }
  if (productId) return entries.filter(entry => entry.productId === productId);
  return entries;
}

export const TastingJournal: React.FC<TastingJournalProps> = ({ onOrderTea, initialProductId, initialEntryId, initialRecordId }) => {
  const { tastingJournal, updateTasting } = useAppStore();
  const navigate = useNavigate();
  const isPlatformPrivileged = usePlatformPrivilege();

  const [expandedId, setExpandedId] = useState<string | null>(initialEntryId ?? null);
  const [showArchived, setShowArchived] = useState(false);
  const [shareCardEntry, setShareCardEntry] = useState<CustomerTasting | null>(null);
  const [tastingEditor, setTastingEditor] = useState<{ entryId: string; record: TastingRecord } | null>(null);
  const [dismissedInitialRecord, setDismissedInitialRecord] = useState(false);
  const editorEntry = tastingJournal.find(entry => journalEntryMatchesId(entry, tastingEditor?.entryId));
  const linkedEntry = initialEntryId && initialRecordId && !dismissedInitialRecord
    ? journalEntriesForDeepLink(tastingJournal, initialProductId, initialEntryId)
      .find(entry => !entry.archived && entry.tastings.some(record => record.id === initialRecordId))
    : undefined;
  const editingEntry = editorEntry ?? linkedEntry;
  const editingRecord = tastingEditor?.record ?? linkedEntry?.tastings.find(record => record.id === initialRecordId);
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [starredSections, setStarredSections] = useState<Record<string, boolean>>({});
  const [pendingSections, setPendingSections] = useState<Record<string, boolean>>({});
  const [sectionErrors, setSectionErrors] = useState<Record<string, string | null>>({});

  // Your Table's share lines (YOUR_TABLE_PAGE_OPEN): where each tasting is,
  // read once for the whole journal. The open Share step is a step in the
  // address, so back closes it.
  const { isAuthenticated } = useAuth();
  const shareLinesOn = yourTablePageOpen() && isAuthenticated;
  const tastingShares = useTastingShares(shareLinesOn);
  const teaTableMine = useTeaTableMine(shareLinesOn);
  const tableTastings = new Set(teaTableOpen() ? teaTableMine.data?.mine : []);
  const [shareStepProductId, setShareStepProductId] = useStepParam('share');

  const handleShare = (entry: CustomerTasting) => {
    setShareCardEntry(entry);
  };

  // Pre-derive per-entry event metadata so memoized blocks below can read it cheaply.
  const eventByEntryId = useMemo(() => {
    const m = new Map<string, ReturnType<typeof entryEvent>>();
    for (const e of tastingJournal) m.set(e.id, entryEvent(e));
    return m;
  }, [tastingJournal]);

  const hasEventTastings = useMemo(
    () => tastingJournal.some(e => !!eventByEntryId.get(e.id)?.eventId),
    [tastingJournal, eventByEntryId]
  );

  const uniqueTypes = useMemo(() => {
    const types = [...new Set(tastingJournal.map(e => e.productType).filter(Boolean))];
    return types.length > 1 ? types : [];
  }, [tastingJournal]);

  const stats = useMemo(() => {
    if (tastingJournal.length < 3) return null;
    const ratings = tastingJournal
      .map(e => e.note.tasting.rating ?? e.note.rating ?? 0)
      .filter(r => r > 0);
    const avgRating = ratings.length > 0
      ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)
      : null;
    const typeCounts = new Map<string, number>();
    for (const e of tastingJournal) {
      if (e.productType) typeCounts.set(e.productType, (typeCounts.get(e.productType) || 0) + 1);
    }
    let topType: string | null = null;
    let topCount = 0;
    for (const [t, c] of typeCounts) {
      if (c > topCount) { topType = t; topCount = c; }
    }
    return { count: tastingJournal.length, avgRating, topType };
  }, [tastingJournal]);

  const filterOptions = useMemo<[EventFilter, string][]>(() => {
    if (!hasEventTastings && eventFilter === 'all') return [];
    const opts: [EventFilter, string][] = [['all', 'All']];
    if (hasEventTastings) opts.push(['event-only', 'Events']);
    opts.push(['no-events', 'Solo']);
    return opts;
  }, [hasEventTastings, eventFilter]);

  const fuseInstance = useMemo(() => new Fuse(tastingJournal, {
    keys: [
      { name: 'productName', weight: 2 },
      { name: 'productType', weight: 1 },
      { name: 'note.personalNote', weight: 0.5 },
    ],
    threshold: 0.35,
    includeScore: true,
  }), [tastingJournal]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return null;
    return new Set(fuseInstance.search(searchQuery.trim()).map(r => r.item.id));
  }, [searchQuery, fuseInstance]);

  const filteredEntries = useMemo(() => {
    let result = journalEntriesForDeepLink(tastingJournal, initialProductId, initialEntryId)
      .filter(e => showArchived ? !!e.archived : !e.archived);
    if (searchResults !== null) result = result.filter(e => searchResults.has(e.id));
    if (eventFilter === 'event-only') result = result.filter(e => !!eventByEntryId.get(e.id)?.eventId);
    else if (eventFilter === 'no-events') result = result.filter(e => !eventByEntryId.get(e.id)?.eventId);
    if (typeFilter) result = result.filter(e => e.productType === typeFilter);
    if (sortMode === 'rating') {
      result = [...result].sort((a, b) => {
        const ra = a.note.tasting.rating ?? a.note.rating ?? 0;
        const rb = b.note.tasting.rating ?? b.note.rating ?? 0;
        return rb - ra;
      });
    } else if (sortMode === 'type') {
      result = [...result].sort((a, b) => (a.productType || '').localeCompare(b.productType || ''));
    } else {
      result = result.sort((a, b) => journalEntryTime(b) - journalEntryTime(a));
    }
    return result;
  }, [tastingJournal, initialProductId, initialEntryId, showArchived, eventFilter, searchResults, typeFilter, sortMode, eventByEntryId]);

  const groupedEntries = useMemo(() => {
    const groups: {
      eventId: string | null;
      eventSlug: string | null;
      eventTitle: string | null;
      date: string | null;
      dateGroup: string | null;
      entries: CustomerTasting[];
    }[] = [];
    const eventMap = new Map<string, typeof groups[number]>();

    for (const entry of filteredEntries) {
      const ev = eventByEntryId.get(entry.id) || {};
      if (ev.eventId) {
        const existing = eventMap.get(ev.eventId);
        if (existing) {
          existing.entries.push(entry);
        } else {
          const group = { eventId: ev.eventId, eventSlug: ev.eventSlug || null, eventTitle: ev.eventTitle || 'Event', date: entry.createdAt, dateGroup: null, entries: [entry] };
          eventMap.set(ev.eventId, group);
          groups.push(group);
        }
      } else if (sortMode === 'recent') {
        const dg = getDateGroup(entry.createdAt);
        const lastGroup = groups[groups.length - 1];
        if (lastGroup && !lastGroup.eventId && lastGroup.dateGroup === dg) {
          lastGroup.entries.push(entry);
        } else {
          groups.push({ eventId: null, eventSlug: null, eventTitle: null, date: entry.createdAt, dateGroup: dg, entries: [entry] });
        }
      } else {
        groups.push({ eventId: null, eventSlug: null, eventTitle: null, date: null, dateGroup: null, entries: [entry] });
      }
    }
    return groups;
  }, [filteredEntries, sortMode, eventByEntryId]);

  const handleArchive = (id: string) => {
    updateTasting(id, { archived: true });
    setExpandedId(null);
  };

  const handleRestore = (id: string) => {
    updateTasting(id, { archived: false });
  };

  const updateSectionText = (entry: CustomerTasting, tastingId: string, text: string) => {
    const tastings = entry.tastings.map(tasting => tasting.id === tastingId
      ? { ...tasting, tasting: { ...tasting.tasting, voiceNote: text } }
      : tasting);
    const latestId = entry.tastings[entry.tastings.length - 1]?.id;
    updateTasting(entry.id, {
      tastings,
      ...(latestId === tastingId ? {
        note: {
          ...entry.note,
          tasting: { ...entry.note.tasting, voiceNote: text },
          personalNote: text || undefined,
          updatedAt: new Date().toISOString(),
        },
      } : {}),
    });
  };

  const changeSectionStar = async (entry: CustomerTasting, tastingId: string, text: string, next: boolean) => {
    const key = `${entry.id}:${tastingId}`;
    const previous = !!starredSections[key];
    setStarredSections(value => ({ ...value, [key]: next }));
    setPendingSections(value => ({ ...value, [key]: true }));
    setSectionErrors(value => ({ ...value, [key]: null }));
    try {
      if (next) {
        const currentEntry = useAppStore.getState().tastingJournal.find(item => item.id === entry.id) ?? entry;
        const tasting = currentEntry.tastings.find(item => item.id === tastingId)?.tasting;
        await persistTastingJournalEntry(currentEntry);
        await api.tastingJournal.starCandidate(currentEntry.id, tastingId, { source_text: text, source_tasting: tasting });
      } else {
        await api.tastingJournal.unstarCandidate(entry.id, tastingId);
      }
    } catch (cause: unknown) {
      setStarredSections(value => ({ ...value, [key]: previous }));
      setSectionErrors(value => ({ ...value, [key]: cause instanceof Error ? cause.message : 'Could not update this private review note.' }));
    } finally {
      setPendingSections(value => ({ ...value, [key]: false }));
    }
  };

  const archivedCount = useMemo(
    () => tastingJournal.filter(e => e.archived).length,
    [tastingJournal]
  );
  const kept = tastingJournal.filter(e => !e.archived).length;

  return (
    <>
    <AnimatePresence>
      {shareCardEntry && (
        <TastingCardModal
          key="tasting-card-modal"
          entry={shareCardEntry}
          onClose={() => setShareCardEntry(null)}
        />
      )}
    </AnimatePresence>
    <div className="page-column flex flex-col">
      <PageTop
        back
        title="Tasting journal"
        className="!mb-4"
        aside={kept > 0 && <span className="text-ui-12 text-tea-text-sec tabular-nums">{kept} {kept === 1 ? 'tea' : 'teas'}</span>}
      />

      {tastingJournal.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-tea-border pb-2">
          <div className="relative min-w-0 flex-1 basis-52">
            <Search size={13} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-tea-text-sec pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              aria-label="Search teas and notes"
              placeholder="Search teas, notes…"
              className="input-field min-h-tap pl-8 pr-11 text-ui-16"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} className="btn-icon absolute right-0 top-1/2 -translate-y-1/2" aria-label="Clear journal search">
                <X aria-hidden="true" />
              </button>
            )}
          </div>

          <div role="group" aria-label="Sort tastings" className="flex flex-wrap items-center gap-1">
            {(['recent', 'rating', 'type'] as const).map(mode => (
              <button key={mode} type="button" onClick={() => setSortMode(mode)} aria-pressed={sortMode === mode} className="btn-chip">
                {mode === 'recent' ? 'Recent' : mode === 'rating' ? 'Rating' : 'Type'}
              </button>
            ))}
          </div>

          {(filterOptions.length > 0 || uniqueTypes.length > 0) && (
            <div role="group" aria-label="Filter tastings" className="flex min-w-0 items-start gap-2">
              <span className="flex min-h-tap shrink-0 items-center"><Filter size={12} aria-hidden="true" className="text-tea-text-sec" /></span>
              <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
                {filterOptions.length > 0 && (
                  <div role="group" aria-label="By occasion" className="flex flex-wrap gap-1">
                    {filterOptions.map(([value, label]) => (
                      <button key={value} type="button" onClick={() => setEventFilter(value)} aria-pressed={eventFilter === value} className="btn-chip">{label}</button>
                    ))}
                  </div>
                )}
                {uniqueTypes.length > 0 && (
                  <div role="group" aria-label="By tea type" className="flex min-w-0 flex-wrap gap-1">
                    {uniqueTypes.map(t => (
                      <button key={t} type="button" onClick={() => setTypeFilter(typeFilter === t ? null : t)} aria-pressed={typeFilter === t} className="btn-chip max-w-full">
                        <span className="truncate">{t}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex-1 overflow-auto py-3 space-y-2">
        {/* Stats row */}
        {stats && (
          <div className="text-ui-11 text-tea-text-dim tabular-nums mb-1 px-0.5 font-feature-settings-tnum">
            {stats.count} teas{stats.avgRating && <> · Avg {stats.avgRating}/10</>}{stats.topType && <> · Top: {stats.topType}</>}
          </div>
        )}

        {/* Empty states */}
        {tastingJournal.length === 0 ? (
          <div className="animate-[fadeIn_0.4s_ease-out]" data-testid="journal-onward">
            <p className="text-ui-14 text-tea-text-sec leading-relaxed">
              The teas you taste will show up here.
            </p>
            <WhatThereIs rooms={1} doors={tableDoors()} />
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="text-center py-12">
            <Filter size={24} className="mx-auto text-tea-text-dim/30 mb-3" />
            <div className="text-sm text-tea-text">No matching tastings</div>
            <div className="text-ui-13 text-tea-text-sec mt-1">Try a different filter or search</div>
          </div>
        ) : (
          groupedEntries.map((group, gi) => (
            <div key={group.eventId || `solo-${gi}`}>
              {/* Event group header */}
              {/* Only a sit with a page of its own is a link: a live tasting has an id and no /event/ page. */}
              {group.eventId && group.entries.length > 0 && (() => {
                const slug = group.eventSlug;
                const Head = slug ? 'button' : 'div';
                return (
                  <Head {...(slug ? { onClick: () => navigate(`/event/${encodeURIComponent(slug)}`) } : {})} className="flex items-center gap-2 mb-1.5 mt-3 first:mt-0 px-1 group w-full text-left">
                    <Calendar size={12} className="text-tea-gold shrink-0" />
                    <span className={`text-ui-11 font-medium text-tea-gold font-serif truncate ${slug ? 'group-hover:text-tea-gold-lt transition-colors' : ''}`}>
                      {group.eventTitle}
                    </span>
                    {group.date && <span className="text-ui-10 text-tea-text-dim shrink-0">{formatRelativeDate(group.date)}</span>}
                    <div className="flex-1 border-b border-tea-border ml-1" />
                  </Head>
                );
              })()}

              {/* Solo date session group header (only when sortMode=recent and 2+ entries same day) */}
              {!group.eventId && group.dateGroup && group.entries.length > 1 && (
                <div className="flex items-center gap-2 mb-1.5 mt-3 first:mt-0 px-1">
                  <Calendar size={12} className="text-tea-text-dim shrink-0" />
                  <span className="text-ui-11 font-medium text-tea-text-dim font-serif">{group.dateGroup}</span>
                  <div className="flex-1 border-b border-tea-border ml-1" />
                </div>
              )}

              {/* Entries */}
              <div className={`space-y-2 ${(group.eventId || (!group.eventId && group.dateGroup && group.entries.length > 1)) ? 'ml-1 pl-3 border-l border-tea-border' : ''}`}>
                {group.entries.map(entry => {
                  const isExpanded = journalEntryMatchesId(entry, expandedId);
                  const noteData = entry.note.tasting;
                  const allNotes = flattenTastingNotes(noteData);
                  const previewNotes = allNotes.slice(0, 3);
                  const typeColor = entry.productType ? getTeaColor(entry.productType) : null;
                  const typeVividColor = entry.productType ? getTeaVividColor(entry.productType) : null;
                  const rating = noteData.rating ?? entry.note.rating ?? 0;
                  const liquorColorTerms = noteData['liquor-color'];
                  const firstColorHex = liquorColorTerms?.[0] ? LIQUOR_COLORS[liquorColorTerms[0]] : null;
                  const ev = eventByEntryId.get(entry.id) || {};
                  const tastingsCount = entry.tastings.length;
                  const latest = latestTasting(entry);

                  return (
                    <div
                      key={entry.id}
                      data-journal-entry-id={entry.id}
                      className={`bg-tea-surface/60 rounded-xl overflow-hidden ${journalEntryMatchesId(entry, initialEntryId) ? 'ring-1 ring-tea-gold/40' : ''}`}
                    >
                      {typeColor && (
                        <div style={{ height: 2, background: `linear-gradient(90deg, ${typeColor}cc, ${typeColor}20)` }} />
                      )}
                      {/* The header opens the note. Tea and event buttons have independent hit areas and tab stops. */}
                      <div className="relative w-full text-left p-3.5 hover:bg-tea-elevated transition-colors">
                        <Button
                          variant="plain"
                          type="button"
                          aria-label={`Tasting details for ${entry.productName}`}
                          aria-expanded={isExpanded}
                          aria-controls={isExpanded ? `journal-details-${entry.id}` : undefined}
                          onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                          className="absolute inset-0 w-full h-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold focus-visible:-outline-offset-2"
                        />
                        <div className="relative pointer-events-none flex items-start gap-3">
                          {/* Thumbnail: product image → type color swatch → liquor color swatch → BookOpen fallback */}
                          {(() => {
                            const swatch = entry.productImage ? (
                              <img src={entry.productImage} alt="" className="w-11 h-11 rounded-xl object-cover" loading="lazy" />
                            ) : typeVividColor ? (
                              <div className="w-11 h-11 rounded-xl" style={{ backgroundColor: typeVividColor, opacity: 0.75 }} />
                            ) : firstColorHex ? (
                              <div className="w-11 h-11 rounded-xl shadow-inner" style={{ backgroundColor: firstColorHex }} />
                            ) : (
                              <div className="w-11 h-11 rounded-xl bg-tea-surface flex items-center justify-center">
                                <BookOpen size={16} className="text-tea-text-dim" />
                              </div>
                            );
                            const linkable = !!onOrderTea && !!entry.productId && !entry.productId.startsWith('member-tea:');
                            return linkable ? (
                              <button
                                type="button"
                                onClick={() => onOrderTea!(entry.productId)}
                                aria-label={`Open ${entry.productName}`}
                                className="pointer-events-auto shrink-0 ring-1 ring-transparent hover:ring-tea-gold/30 transition-[box-shadow,transform] duration-150 active:scale-[0.98]"
                              >
                                {swatch}
                              </button>
                            ) : (
                              <div className="shrink-0">{swatch}</div>
                            );
                          })()}

                          <div className="flex-1 min-w-0">
                            {/* Name row */}
                            <div className="flex min-w-0 items-center gap-2 mb-0.5">
                              {onOrderTea && entry.productId && !entry.productId.startsWith('member-tea:') ? (
                                <Button variant="plain" type="button"
                                  onClick={() => onOrderTea(entry.productId)}
                                  className="pointer-events-auto tap-target group/tealink max-w-full justify-start gap-1 text-sm font-serif text-tea-text hover:underline focus-visible:underline text-left"
                                >
                                  <span className="line-clamp-2 break-words">{entry.productName}</span>
                                  <span
                                    aria-hidden="true"
                                    className="text-ui-10 text-tea-gold-lt shrink-0 transition-all duration-200 ease-out lg:opacity-0 lg:-translate-x-1 lg:group-hover/tealink:opacity-100 lg:group-hover/tealink:translate-x-0 lg:group-focus-visible/tealink:opacity-100 lg:group-focus-visible/tealink:translate-x-0"
                                    style={{ fontFamily: 'var(--font-display)', fontWeight: 300 }}
                                  >
                                    →
                                  </span>
                                </Button>
                              ) : (
                                <span className="text-sm font-serif text-tea-text line-clamp-2 break-words">{entry.productName}</span>
                              )}
                            </div>

                            {/* Impression */}
                            {noteData.overallImpression && (
                              <div className="text-ui-13 text-tea-text-sec font-serif italic leading-snug mb-1.5">
                                &ldquo;{noteData.overallImpression}&rdquo;
                              </div>
                            )}

                            {/* Date + rating + huiGan + tastings count row */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui-12 text-tea-text-sec">
                              <span>{formatRelativeDate(entry.note.updatedAt || entry.createdAt)}</span>
                              {entry.productType && <span className="break-words">{entry.productType}</span>}
                              {noteData.mood && <span className="break-words italic">{noteData.mood}</span>}
                              {tastingsCount > 1 && (
                                <span className="text-ui-9 text-tea-text-sec">{tastingsCount} tastings</span>
                              )}
                              {rating > 0 && (
                                <span className="text-ui-11 font-semibold tabular-nums" style={typeColor ? { color: typeColor } : undefined}>
                                  {rating}/10
                                </span>
                              )}
                              {noteData.huiGan && (
                                <span className="text-ui-10 text-tea-gold font-medium" title="Returning sweetness (回甘)">回甘</span>
                              )}
                              {ev.eventId && (ev.eventSlug ? (
                                <Button
                                  variant="plain" type="button"
                                  onClick={() => navigate(`/event/${encodeURIComponent(ev.eventSlug!)}`)}
                                  className="pointer-events-auto tap-target max-w-full hover:opacity-80 transition-opacity"
                                >
                                  <span className="badge-status badge-status-gold max-w-full">
                                    <Calendar size={9} />
                                    <span className="truncate">{ev.eventTitle || 'Event'}</span>
                                  </span>
                                </Button>
                              ) : (
                                <span className="badge-status badge-status-gold">
                                  <Calendar size={9} />
                                  {ev.eventTitle || 'Event'}
                                </span>
                              ))}
                            </div>

                            {/* Primary notes */}
                            {noteData.primaryNotes && noteData.primaryNotes.length > 0 && (
                              <div className="flex flex-wrap gap-1 mb-1">
                                {noteData.primaryNotes.map(termId => {
                                  const Icon = resolveTermIcon(termId);
                                  return <span key={termId} className="tag"><Icon size={12} />{resolveTermLabel(termId)}</span>;
                                })}
                              </div>
                            )}

                            {/* Preview notes */}
                            <div className="flex flex-wrap gap-1">
                              {previewNotes.filter(t => !noteData.primaryNotes?.includes(t)).slice(0, 3).map(termId => {
                                const Icon = resolveTermIcon(termId);
                                return <span key={termId} className="tag"><Icon size={10} />{resolveTermLabel(termId)}</span>;
                              })}
                              {allNotes.length > 3 && <span className="badge-status text-ui-10">+{allNotes.length - 3}</span>}
                            </div>
                          </div>
                        </div>
                      </div>

                      {shareLinesOn && canShareFromJournal(entry.productId) && (
                        <JournalShareLine
                          productName={entry.productName}
                          state={tastingShares.isSuccess ? (tastingShares.data.get(entry.productId) ?? 'private') : null}
                          onTeaTable={[entry.id, ...(entry.previousIds ?? [])].some(id => tableTastings.has(`tasting:${id}`))}
                          onOpen={() => setShareStepProductId(entry.productId)}
                        />
                      )}

                      {/* Expanded detail */}
                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            id={`journal-details-${entry.id}`}
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="px-3.5 pb-3.5 border-t border-tea-border pt-3 space-y-2">
                              {/* Tasting profile from the synthesized note */}
                              <TastingProfileStrip value={noteData} onRemove={() => {}} variant="cloud" />

                              {/* Quality bar + secondary scores */}
                              {noteData.quality != null && (
                                <div className="flex items-center gap-2 pt-0.5">
                                  <div className="flex-1 h-[3px] rounded-full overflow-hidden bg-tea-elevated">
                                    <div
                                      className="h-full rounded-full"
                                      // Two hex fallbacks behind two variable names the
                                      // palette has never declared (`--color-tea-gold-lt`,
                                      // `--color-tea-gold`), so this bar has always painted
                                      // the fallbacks. It has not even painted those: the
                                      // stray `80` left over from a stripped `#d4ac6680`
                                      // alpha suffix sits outside the `var()` call, which
                                      // makes the whole declaration invalid and drops the
                                      // gradient. Real tokens, valid syntax, same intent.
                                      style={{ width: `${noteData.quality * 10}%`, background: 'linear-gradient(90deg, rgb(var(--tea-gold-lt-rgb) / 0.5), var(--tea-gold))' }}
                                    />
                                  </div>
                                  <span className="text-ui-10 text-tea-text-dim tabular-nums shrink-0">Quality {noteData.quality}</span>
                                </div>
                              )}
                              {(noteData.cleanliness != null || noteData.patience != null) && (
                                <div className="flex items-center gap-2 text-ui-10 text-tea-text-dim tabular-nums px-0.5">
                                  {noteData.cleanliness != null && <span>Cleanliness {noteData.cleanliness}</span>}
                                  {noteData.cleanliness != null && noteData.patience != null && <span>·</span>}
                                  {noteData.patience != null && <span>Patience {noteData.patience}</span>}
                                </div>
                              )}

                              {/* Voice note from the most recent tasting (platform-privileged only) */}
                              {isPlatformPrivileged && latest.tasting.voiceNote?.trim() && (
                                <div className="flex items-start gap-2 px-2 py-2 rounded-md bg-tea-gold/5">
                                  <Mic size={12} className="text-tea-gold shrink-0 mt-0.5" />
                                  <div className="text-ui-11 text-tea-text-sec italic leading-relaxed">
                                    {latest.tasting.voiceNote}
                                  </div>
                                </div>
                              )}

                              <JournalSectionVoiceNote
                                text={latest.tasting.voiceNote || ''}
                                starred={!!starredSections[`${entry.id}:${latest.id}`]}
                                starPending={!!pendingSections[`${entry.id}:${latest.id}`]}
                                error={sectionErrors[`${entry.id}:${latest.id}`]}
                                onTextChange={text => updateSectionText(entry, latest.id, text)}
                                onStarChange={starred => changeSectionStar(entry, latest.id, latest.tasting.voiceNote || '', starred)}
                              />

                              {/* Personal note */}
                              {entry.note.personalNote && (
                                <div className="text-ui-11 text-tea-text-dim italic px-1">
                                  "{entry.note.personalNote}"
                                </div>
                              )}

                              {/* Past tastings timeline. Shown when this tea has been tasted more than once. */}
                              {entry.tastings.length > 1 && (
                                <div className="mt-2 pt-2 border-t border-tea-border space-y-1.5">
                                  <div className="text-ui-10 uppercase tracking-[0.15em] text-tea-text-dim px-1" style={{ fontFamily: 'var(--font-display)' }}>
                                    Past tastings
                                  </div>
                                  {[...entry.tastings].reverse().map(t => (
                                    <div key={t.id} className="flex flex-wrap items-center justify-between gap-x-2 px-1 text-ui-11 leading-snug">
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-baseline gap-x-2 text-tea-text-sec">
                                          <span className="text-tea-text-dim">{formatRelativeDate(t.createdAt)}</span>
                                          {t.eventTitle && <span className="italic text-tea-text-dim">at {t.eventTitle}</span>}
                                        </div>
                                        {t.reason && <p className="mt-0.5 italic text-tea-text-sec">{t.reason}</p>}
                                      </div>
                                      {!entry.archived && (
                                        <button
                                          type="button"
                                          onClick={() => setTastingEditor({ entryId: entry.id, record: t })}
                                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-tea-text-sec hover:text-tea-text"
                                          title="Edit tasting"
                                          aria-label={`Edit tasting from ${stampMoment(t.createdAt)}`}
                                        >
                                          <Pencil size={16} aria-hidden="true" />
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Actions */}
                              <div className="flex flex-wrap items-center border-t border-tea-border mt-1 pt-2">
                                {!entry.archived && (
                                  <button type="button" className="btn-quiet"
                                    onClick={() => setTastingEditor({ entryId: entry.id, record: latest })}>
                                    Edit tasting note
                                  </button>
                                )}
                                <button
                                  onClick={() => handleShare(entry)}
                                  className="flex flex-1 items-center justify-center gap-1.5 py-1.5 text-ui-11 font-medium text-tea-text-dim hover:text-tea-text transition-colors border-r border-tea-border"
                                >
                                  <Share2 size={11} />
                                  Share card
                                </button>
                                {showArchived ? (
                                  <button
                                    onClick={() => handleRestore(entry.id)}
                                    className="flex flex-1 items-center justify-center gap-1.5 py-1.5 text-ui-11 font-medium text-tea-text-dim hover:text-tea-text transition-colors"
                                  >
                                    <RotateCcw size={11} />
                                    Restore
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleArchive(entry.id)}
                                    className="flex flex-1 items-center justify-center gap-1.5 py-1.5 text-ui-11 font-medium text-tea-text-dim hover:text-tea-text transition-colors"
                                  >
                                    <Archive size={11} />
                                    Archive
                                  </button>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}

        {/* Archived entries toggle */}
        {(archivedCount > 0 || showArchived) && (
          <div className="px-4 py-5 flex justify-center">
            <button
              type="button"
              onClick={() => setShowArchived(prev => !prev)}
              className="flex items-center gap-1.5 text-ui-11 text-tea-text-dim hover:text-tea-text-sec transition-colors"
              style={{ fontFamily: 'var(--font-body)' }}
            >
              <Archive size={11} />
              {showArchived
                ? 'Back to journal'
                : `${archivedCount} archived ${archivedCount === 1 ? 'entry' : 'entries'}`}
            </button>
          </div>
        )}
      </div>
    </div>
      {shareLinesOn && canShareFromJournal(shareStepProductId) && (
        <JournalShareSheet productId={shareStepProductId} onClose={() => setShareStepProductId(null)} />
      )}
      {editingRecord && editingEntry && (
        <JournalTastingEditor entry={editingEntry} record={editingRecord} onClose={() => {
          setDismissedInitialRecord(true);
          setTastingEditor(null);
        }} />
      )}
    </>
  );
};

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Printer, Trash2, Edit3, Package, Leaf, X, ChevronDown, ChevronUp, ArrowLeft, Archive, Info, Compass, ShoppingBag, Download } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSampleStore } from './sampleStore';
import { createEmptySample, createEmptySampleSet, SAMPLE_GRAM_PRESETS, SAMPLE_STATUS_CONFIG } from './types';
import { SampleLabelSheet } from './SampleLabelSheet';
import { useCurateRedesign } from '../components/curate/curateRedesign';
import { PAIR_WORDS } from '../components/curate/DecisionControl';
import type { TeaSample, SampleSet, SampleSetPurpose, SampleStatus } from './types';
import type { TeaType, TeaCompassEntry } from '../components/TeaCompass/types';
import { TEA_TYPES, createEmptyEntry, generateTeaKey } from '../components/TeaCompass/types';
import {
  GRADUATION_FALLBACK_CURRENCY, graduationCurrencyDefault, graduationNeedsCost, graduationPayload,
} from './graduation';
import { plainCostWords } from '../lib/costRefusalWords';
import { enteredNumber } from '../admin/productUpdatePayload';
import { CURRENCY_LABELS } from '../components/TeaCompass/PricingRow';
import { useTeaCompassStore } from '../lib/teaCompassStore';
import { useNotesStore } from '../lib/notesStore';
import { AutocompleteInput } from '../components/TeaCompass/AutocompleteInput';
import { VendorStrip } from '../components/TeaCompass/VendorStrip';
import type { VendorDetails } from '../components/TeaCompass/types';
import { buildVarietyDataMap, getTeaVarietyNames, getTeaVarietySuggestions } from '../data/teaVarieties';
import { useCustomers, useProducts } from '../admin/hooks/useAdminData';
import { api } from '../lib/api';

const PURPOSE_OPTIONS: { value: SampleSetPurpose; label: string }[] = [
  { value: 'sourcing', label: 'Sourcing' },
  { value: 'customer-gifted', label: 'Gifted' },
  { value: 'event', label: 'Event' },
  { value: 'panel', label: 'Panel' },
];

const PURPOSE_LABEL: Record<string, string> = {
  sourcing: 'Sourcing',
  'customer-gifted': 'Gifted',
  event: 'Event',
  panel: 'Panel',
};

const TYPE_SHORT: Record<string, string> = {
  Green: 'GRN',
  White: 'WHT',
  Yellow: 'YLW',
  Oolong: 'OOL',
  Red: 'RED',
  Dark: 'DRK',
  Sheng: 'SHG',
  Shou: 'SHU',
  Herbal: 'HRB',
};

// ── Quick-Add Sheet ────────────────────────────────────────────────────

interface QuickAddSheetProps {
  setId: string;
  sourceName?: string;
  sourceId?: string;
  onClose: () => void;
}

function QuickAddSheet({ setId, sourceName, sourceId, onClose }: QuickAddSheetProps) {
  const { addSample, updateSampleSet, getSampleSet } = useSampleStore();
  const addCompassEntry = useTeaCompassStore((s) => s.addEntry);

  const [name, setName] = useState('');
  const [chineseName, setChineseName] = useState<string | undefined>(undefined);
  const [type, setType] = useState<TeaType | undefined>(undefined);
  const [year, setYear] = useState('');
  const [grams, setGrams] = useState(10);
  const [region, setRegion] = useState('');
  const [addedFeedback, setAddedFeedback] = useState(false);

  // Per-sample vendor state — initialized from batch source
  const [localVendorId, setLocalVendorId] = useState<string | undefined>(sourceId);
  const [localVendorName, setLocalVendorName] = useState<string | undefined>(sourceName);
  const [localVendorDetails, setLocalVendorDetails] = useState<VendorDetails | undefined>(undefined);

  const handleVendorSelect = useCallback((vendorId: string | undefined, vendorName: string) => {
    setLocalVendorId(vendorId);
    setLocalVendorName(vendorName);
  }, []);
  const handleVendorClear = useCallback(() => {
    setLocalVendorId(undefined);
    setLocalVendorName(undefined);
    setLocalVendorDetails(undefined);
  }, []);
  const handleVendorDetailsChange = useCallback((details: VendorDetails) => {
    setLocalVendorDetails(details);
  }, []);

  const teaType = type && type !== 'Teaware' ? type as Exclude<TeaType, 'Teaware'> : undefined;
  const varietySuggestions = useMemo(() => getTeaVarietySuggestions(teaType), [teaType]);
  const varietyNameMap = useMemo(() => buildVarietyDataMap(teaType), [teaType]);
  const hintSuggestions = useMemo(() => getTeaVarietyNames(teaType).slice(0, 8), [teaType]);

  const { data: allProducts = [] } = useProducts();

  const currentTeaKey = useMemo(() => {
    if (!name.trim()) return null;
    return generateTeaKey({ name: name.trim(), type, year: year ? parseInt(year, 10) : undefined, originRegion: region.trim() || undefined });
  }, [name, type, year, region]);

  const duplicateProduct = useMemo(() =>
    currentTeaKey ? allProducts.find((p: any) => p.teaKey === currentTeaKey && p.status !== 'Archived') : null,
    [currentTeaKey, allProducts]
  );

  const handleVarietySelect = useCallback((data: { type?: string; originRegion?: string; chineseName?: string }) => {
    if (data.type && !type) setType(data.type as TeaType);
    if (data.originRegion && !region.trim()) setRegion(data.originRegion);
    if (data.chineseName) setChineseName(data.chineseName);
  }, [type, region]);

  const handleAdd = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const sample = createEmptySample(setId, {
      sourceName: localVendorName,
      sourceId: localVendorId,
      type,
    });
    sample.name = trimmed;
    sample.chineseName = chineseName;
    sample.year = year ? parseInt(year, 10) : undefined;
    sample.grams = grams;
    sample.originRegion = region.trim() || undefined;
    sample.teaKey = generateTeaKey({ name: trimmed, type, year: year ? parseInt(year, 10) : undefined, originRegion: region.trim() || undefined });

    const compassEntry = createEmptyEntry('tea', {
      vendorName: localVendorName,
      vendorId: localVendorId,
    });
    compassEntry.name = trimmed;
    compassEntry.chineseName = chineseName;
    compassEntry.type = type;
    compassEntry.year = year ? parseInt(year, 10) : undefined;
    compassEntry.originRegion = region.trim() || undefined;
    compassEntry.isSample = true;
    compassEntry.sampleState = 'received';
    compassEntry.sampleSetId = setId;
    compassEntry.sampleGrams = grams;
    compassEntry.teaKey = sample.teaKey;

    sample.compassEntryId = compassEntry.id;

    addSample(sample);
    addCompassEntry(compassEntry);

    const set = getSampleSet(setId);
    if (set) {
      updateSampleSet(setId, {
        sampleIds: [...set.sampleIds, sample.id],
      });
    }

    setName('');
    setChineseName(undefined);
    setYear('');
    setRegion('');
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1200);
  }, [name, type, year, grams, region, chineseName, setId, localVendorName, localVendorId, addSample, updateSampleSet, getSampleSet, addCompassEntry]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  };

  const inputCls = "min-h-tap w-full rounded-md border border-tea-border bg-tea-surface px-3 py-2 text-ui-16 text-tea-text outline-none placeholder:text-tea-text-dim focus:border-tea-gold";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-modal flex items-end lg:items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="w-full max-w-lg bg-tea-surface rounded-t-xl lg:rounded-xl"
        style={{ maxHeight: 'min(calc(100dvh - 60px), 90vh)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-4 pb-3"
             style={{ borderBottom: '1px solid var(--tea-accent-sub)' }}>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="tap-target nav-control nav-control-close" aria-label="Close">
              <X size={14} />
            </button>
            <span className="text-ui-16 font-semibold text-tea-text">Add sample</span>
          </div>
          <AnimatePresence>
            {addedFeedback && (
              <motion.span
                initial={{ opacity: 0, x: 4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="text-ui-12 text-tea-gold"
              >
                Added ✓
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <div className="px-4 pt-3 pb-4 space-y-3">
          {/* Vendor — same row style as CaptureCard */}
          <VendorStrip
            vendorName={localVendorName}
            vendorId={localVendorId}
            vendorDetails={localVendorDetails}
            onVendorSelect={handleVendorSelect}
            onClear={handleVendorClear}
            onDetailsChange={handleVendorDetailsChange}
          />

          {/* Name — outside any overflow container so autocomplete dropdown isn't clipped */}
          <div>
            <label className="text-ui-12 text-tea-text-sec block mb-1.5">
              Tea Name <span className="text-tea-text-dim normal-case tracking-normal">— required</span>
            </label>
            <AutocompleteInput
              value={name}
              onChange={setName}
              suggestions={varietySuggestions}
              itemData={varietyNameMap}
              hintSuggestions={hintSuggestions}
              onSelect={handleVarietySelect}
              placeholder="e.g. Tie Guan Yin, Da Hong Pao…"
              className={inputCls}
            />
            {duplicateProduct && (
              <div className="text-ui-12 text-tea-gold mt-1.5 flex items-center gap-1.5">
                <span>Already in stock:</span>
                <span className="font-medium">{(duplicateProduct as any).givenName || (duplicateProduct as any).productName}</span>
                {(duplicateProduct as any).stockGrams > 0 && (
                  <span className="text-tea-text-dim num">({(duplicateProduct as any).stockGrams}g)</span>
                )}
              </div>
            )}
          </div>

          {/* Type + Year on one row */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-ui-12 text-tea-text-sec block mb-1.5">Type</label>
              <select
                value={type || ''}
                onChange={(e) => setType((e.target.value as TeaType) || undefined)}
                className={inputCls + ' appearance-none cursor-pointer'}
                style={{ color: type ? 'var(--tea-text)' : 'var(--tea-text-dim)' }}
              >
                <option value="">— select —</option>
                {TEA_TYPES.filter(t => t !== 'Teaware').map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-ui-12 text-tea-text-sec block mb-1.5">Year</label>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="e.g. 2023"
                className={inputCls + ' num'}
              />
            </div>
          </div>

          {/* Region */}
          <div>
            <label className="text-ui-12 text-tea-text-sec block mb-1.5">Region</label>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="e.g. Wuyi, Phoenix Mountain…"
              className={inputCls}
            />
          </div>

          {/* Grams */}
          <div>
            <label className="text-ui-12 text-tea-text-sec block mb-1.5">Grams</label>
            <div className="flex flex-wrap gap-1 items-center">
              {SAMPLE_GRAM_PRESETS.map((g) => (
                <button
                  key={g}
                  className={`pill num ${grams === g ? 'pill-active' : ''}`}
                  onClick={() => setGrams(g)}
                >
                  {g}g
                </button>
              ))}
              <input
                type="number"
                min="1"
                max="500"
                value={SAMPLE_GRAM_PRESETS.includes(grams) ? '' : grams}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!isNaN(v) && v > 0) setGrams(v);
                }}
                placeholder="custom"
                className="min-h-tap w-24 bg-tea-surface text-tea-text rounded-md px-2 py-1 text-ui-16 num
                           border border-tea-border focus:border-tea-gold outline-none
                           placeholder:text-tea-text-dim"
              />
            </div>
          </div>
        </div>

        {/* Add button */}
        <div className="px-4 pb-5 pt-1">
          <button
            onClick={handleAdd}
            disabled={!name.trim()}
            className="tap-target min-h-tap w-full rounded-md bg-tea-accent-sub text-tea-gold flex items-center justify-center gap-1.5 text-ui-12 font-semibold disabled:opacity-30 disabled:cursor-default"
          >
            <Plus size={14} />
            Add sample
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** A status's word: with the redesign's pair on, To Order and Passed read as Want and Reject (Q1). */
function useStatusLabel() {
  const pair = useCurateRedesign()?.pair ?? false;
  return useCallback((status: SampleStatus) => {
    if (pair && status === 'ordering') return PAIR_WORDS.want;
    if (pair && status === 'passed') return PAIR_WORDS.reject;
    return SAMPLE_STATUS_CONFIG[status].label;
  }, [pair]);
}

// ── Sample Card (compact row) ──────────────────────────────────────────

interface SampleCardProps {
  sample: TeaSample;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onStatusChange: (id: string, status: SampleStatus) => void;
  onTaste?: (compassEntryId: string) => void;
  onGraduate?: (sample: TeaSample) => void;
  bulkMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  noteCount?: number;
}

function SampleCard({ sample, onEdit, onDelete, onStatusChange, onTaste, onGraduate, bulkMode, isSelected, onToggleSelect, noteCount }: SampleCardProps) {
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const statusLabel = useStatusLabel();
  const statusCfg = { ...SAMPLE_STATUS_CONFIG[sample.status], label: statusLabel(sample.status) };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -100 }}
      transition={{ duration: 0.2 }}
      className={`flex flex-wrap items-center gap-2 px-3 py-2 bg-tea-surface rounded mb-1.5 ${sample.status === 'untasted' ? 'opacity-60' : ''}`}
    >
      {bulkMode && (
        <button
          onClick={() => onToggleSelect?.(sample.id)}
          className="tap-target shrink-0 w-5 h-5 rounded-full border border-tea-border flex items-center justify-center"
          aria-label={`${isSelected ? 'Deselect' : 'Select'} ${sample.name || 'sample'}`}
          style={isSelected ? { background: 'var(--tea-gold)', borderColor: 'var(--tea-gold)' } : {}}
        >
          {isSelected && <span className="text-tea-bg text-ui-12">✓</span>}
        </button>
      )}

      <span className="badge-status badge-status-gold text-ui-12 shrink-0 w-8 text-center">
        {sample.type ? TYPE_SHORT[sample.type] || sample.type.slice(0, 3).toUpperCase() : '---'}
      </span>

      <div className="min-w-0 flex-1 basis-36">
        <div className="text-ui-16 text-tea-text truncate">{sample.name || 'Unnamed'}</div>
        <div className="flex items-center gap-2 text-ui-12 text-tea-text-dim">
          {sample.year && <span className="num">{sample.year}</span>}
          <span className="num">{sample.grams}g</span>
          {sample.originRegion && <span className="truncate">{sample.originRegion}</span>}
        </div>
        {sample.tastings && sample.tastings.length > 0 && (
          <div className="text-ui-12 text-tea-gold">
            {sample.tastings.length} tasting{sample.tastings.length !== 1 ? 's' : ''}
          </div>
        )}
        {noteCount != null && noteCount > 0 && (
          <div className="text-ui-12 text-tea-text-dim">
            {noteCount} note{noteCount !== 1 ? 's' : ''}
          </div>
        )}
        {sample.notes && (
          <div className="text-ui-12 text-tea-text-dim truncate mt-0.5 italic">
            {sample.notes.slice(0, 60)}{sample.notes.length > 60 ? '…' : ''}
          </div>
        )}
      </div>

      <button
        onClick={() => {
          const order: SampleStatus[] = ['requested', 'received', 'untasted', 'tasted', 'favorite', 'ordering', 'ordered', 'passed'];
          const idx = order.indexOf(sample.status);
          const next = order[(idx + 1) % order.length];
          onStatusChange(sample.id, next);
        }}
        className={`tap-target min-h-tap badge-status text-ui-12 shrink-0 cursor-pointer hover:opacity-80 transition-opacity ${statusCfg.color}`}
        title="Click to change status"
      >
        {statusCfg.label}
      </button>

      <button
        onClick={() => onEdit(sample.id)}
        aria-label={`Edit ${sample.name || 'sample'}`}
        className="tap-target p-1 text-tea-text-sec hover:text-tea-text transition-colors"
      >
        <Edit3 size={14} />
      </button>

      {sample.compassEntryId && (
        <button
          onClick={() => onTaste?.(sample.compassEntryId!)}
          className="tap-target p-1 text-tea-text-sec hover:text-tea-gold transition-colors"
          title="Open in Curate to taste"
        >
          <Compass size={14} />
        </button>
      )}

      {(sample.status === 'favorite' || sample.status === 'ordering') && !sample.productId && (
        <button
          onClick={() => onGraduate?.(sample)}
          className="tap-target p-1 text-tea-text-sec hover:text-tea-gold-lt transition-colors"
          title="Graduate to inventory"
        >
          <ShoppingBag size={14} />
        </button>
      )}
      {sample.productId && (
        <button
          type="button"
          onClick={() => navigate(`/admin/stock?panel=${encodeURIComponent(sample.productId!)}`)}
          className="tap-target min-h-tap shrink-0 px-1 text-ui-12 text-tea-gold hover:text-tea-gold-lt"
          aria-label="Open inventory product"
        >
          In stock
        </button>
      )}

      {confirmDelete ? (
        <div className="flex items-center gap-1">
          <button
            onClick={() => onDelete(sample.id)}
            className="tap-target p-1 text-tea-text-sec hover:text-tea-text transition-colors"
            aria-label={`Confirm delete ${sample.name || 'sample'}`}
          >
            <Trash2 size={14} />
          </button>
          <button
            onClick={() => setConfirmDelete(false)}
            className="tap-target p-1 text-tea-text-sec hover:text-tea-text transition-colors"
            aria-label="Close"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <button
          onClick={() => setConfirmDelete(true)}
          className="tap-target p-1 text-tea-text-sec hover:text-tea-text transition-colors"
          aria-label={`Delete ${sample.name || 'sample'}`}
        >
          <Trash2 size={14} />
        </button>
      )}
    </motion.div>
  );
}

// ── Batch Card ─────────────────────────────────────────────────────────

interface BatchCardProps {
  sampleSet: SampleSet;
  tastedCount: number;
  totalCount: number;
  favoriteCount: number;
  graduatedCount: number;
  passedCount: number;
  onClick: () => void;
}

function BatchCard({ sampleSet, tastedCount, totalCount, favoriteCount, graduatedCount, passedCount, onClick, isActive }: BatchCardProps & { isActive?: boolean }) {
  const purposeLabel = PURPOSE_LABEL[sampleSet.purpose] ?? sampleSet.purpose;
  const pair = useCurateRedesign()?.pair ?? false;
  return (
    <button
      onClick={onClick}
      className={`tap-target min-h-tap flex w-full flex-col items-stretch text-left rounded-md border border-tea-border px-4 py-3 hover:bg-tea-elevated transition-colors ${isActive ? 'bg-tea-elevated ring-1 ring-inset ring-tea-gold/25' : 'bg-tea-surface'}`}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="flex-1 min-w-0">
          <div className="text-ui-16 font-medium text-tea-text truncate">
            {sampleSet.name || 'Unnamed batch'}
          </div>
          {sampleSet.sourceName && (
            <div className="text-ui-12 text-tea-text-dim truncate mt-0.5">{sampleSet.sourceName}</div>
          )}
        </div>
        <span className="shrink-0 text-ui-12 text-tea-text-sec">
          {purposeLabel}
        </span>
      </div>
      <div className="text-ui-12 text-tea-text-sec mt-1.5">
        <span className="num">{tastedCount}</span> / <span className="num">{totalCount}</span> tasted
      </div>
      {(favoriteCount > 0 || graduatedCount > 0 || passedCount > 0) && (
        <div className="flex items-center gap-3 mt-1">
          {favoriteCount > 0 && (
            <span className="text-ui-12 text-tea-text-dim num">{favoriteCount} fav</span>
          )}
          {graduatedCount > 0 && (
            <span className="text-ui-12 text-tea-gold num">{graduatedCount} in stock</span>
          )}
          {passedCount > 0 && (
            <span className="text-ui-12 text-tea-text-dim num">{passedCount} {pair ? 'rejected' : 'passed'}</span>
          )}
        </div>
      )}
    </button>
  );
}

// ── Compass Import Modal ───────────────────────────────────────────────

interface CompassImportModalProps {
  setId: string;
  onClose: () => void;
  defaultVendorId?: string;
  defaultVendorName?: string;
}

function CompassImportModal({ setId, onClose, defaultVendorId, defaultVendorName }: CompassImportModalProps) {
  const compassEntries = useTeaCompassStore((s) => s.entries);
  const { importFromCompass, getSamplesForSet } = useSampleStore();
  const existingCompassIds = new Set(
    getSamplesForSet(setId).map(s => s.compassEntryId).filter(Boolean)
  );

  const [vendorOnly, setVendorOnly] = useState(!!defaultVendorId);

  const candidates = compassEntries.filter(
    e => e.category === 'tea' &&
         !existingCompassIds.has(e.id) &&
         (!vendorOnly || !defaultVendorId ||
          e.vendorId === defaultVendorId ||
          e.vendorName?.toLowerCase() === defaultVendorName?.toLowerCase())
  );

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');

  const filtered = candidates.filter(e =>
    !query.trim() || e.name.toLowerCase().includes(query.toLowerCase())
  );

  const handleImport = () => {
    const toImport = candidates.filter(e => selected.has(e.id));
    importFromCompass(toImport.map(e => ({
      id: e.id,
      name: e.name,
      chineseName: e.chineseName,
      type: e.type,
      year: e.year,
      originRegion: e.originRegion,
      grams: e.sampleGrams || 10,
      vendorId: e.vendorId,
      vendorName: e.vendorName,
      teaKey: e.teaKey,
    })), setId);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-modal flex items-end lg:items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="w-full max-w-lg bg-tea-surface rounded-t-xl lg:rounded-xl p-4"
        style={{ maxHeight: 'min(calc(100dvh - 60px), 90vh)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="tap-target nav-control nav-control-close" aria-label="Close"><X size={14} /></button>
            <h3 className="text-ui-16 font-semibold text-tea-text">Import from Library</h3>
          </div>
          {defaultVendorId && (
            <button
              onClick={() => setVendorOnly(!vendorOnly)}
              className={`pill text-ui-12 ${vendorOnly ? 'pill-active' : ''}`}
            >
              {vendorOnly ? 'From this vendor' : 'All entries'}
            </button>
          )}
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="search"
          className="min-h-tap w-full bg-tea-bg text-tea-text rounded-md px-3 py-1.5 text-ui-16 mb-3
                     placeholder:text-tea-text-dim focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
        />
        <div className="overflow-y-auto mb-3" style={{ maxHeight: '40vh' }}>
          {filtered.length === 0 ? (
            <p className="text-ui-16 text-tea-text-dim text-center py-4">No Library entries to import</p>
          ) : (
            filtered.map((e) => (
              <label key={e.id} className="flex min-h-tap items-center gap-3 px-2 py-2 rounded cursor-pointer hover:bg-tea-bg transition-colors">
                <input
                  type="checkbox"
                  checked={selected.has(e.id)}
                  onChange={() => setSelected(prev => {
                    const next = new Set(prev);
                    next.has(e.id) ? next.delete(e.id) : next.add(e.id);
                    return next;
                  })}
                  className="accent-[var(--tea-gold)]"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-ui-16 text-tea-text truncate">{e.name || 'Unnamed'}</div>
                  <div className="text-ui-12 text-tea-text-dim">
                    {[e.type, e.year, e.originRegion].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {e.isSample && <span className="text-ui-12 text-tea-gold shrink-0">Sample</span>}
              </label>
            ))
          )}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-ui-12 text-tea-text-dim">{selected.size} selected</span>
          <button
            onClick={handleImport}
            disabled={selected.size === 0}
            className="pill pill-active disabled:opacity-30"
          >
            Import {selected.size > 0 ? selected.size : ''} samples
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────

export default function SampleSetCreator({ embeddedMode, initialSetId, onNestedOverlayChange, onOpenBatch, onBackToList }: {
  embeddedMode?: 'list' | 'detail';
  initialSetId?: string;
  onNestedOverlayChange?: (open: boolean) => void;
  /** The batch row opens a step the caller keeps in the address (the Samples sheet's `&batch=`). */
  onOpenBatch?: (id: string) => void;
  /** Back from a batch is the caller's step back. */
  onBackToList?: () => void;
} = {}) {
  const redesign = useCurateRedesign();
  const statusLabel = useStatusLabel();
  const {
    sampleSets,
    samples,
    addSampleSet,
    updateSampleSet,
    removeSample,
    getSamplesForSet,
    removeSampleSet,
    updateSampleStatus,
    bulkUpdateStatus,
    archiveSampleSet,
    updateSample,
    importFromCompass,
  } = useSampleStore();

  const storeActiveSetId = useSampleStore((s) => s.activeSetId);
  const setStoreActiveSet = useSampleStore((s) => s.setActiveSet);

  const navigate = useNavigate();
  const { data: allCustomers = [] } = useCustomers();
  const compassEntries = useTeaCompassStore((s) => s.entries);
  const updateCompassEntry = useTeaCompassStore((s) => s.updateEntry);

  const notes = useNotesStore((s) => s.notes);
  const compassNoteCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    notes.filter(n => n.compassEntryId && !n.deleted).forEach(n => {
      map[n.compassEntryId!] = (map[n.compassEntryId!] || 0) + 1;
    });
    return map;
  }, [notes]);

  const [activeSetId, setActiveSetId] = useState<string | null>(
    initialSetId && sampleSets.some(set => set.id === initialSetId && !set.archived)
      ? initialSetId
      : sampleSets.filter(s => !s.archived).length > 0 ? sampleSets.filter(s => !s.archived)[0].id : null
  );
  const [editingSampleId, setEditingSampleId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(false);
  const [statusFilter, setStatusFilter] = useState<SampleStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [view, setView] = useState<'batches' | 'batch' | 'all'>(initialSetId ? 'batch' : 'batches');
  const [showCompassImport, setShowCompassImport] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [batchDetailsOpen, setBatchDetailsOpen] = useState(false);
  const [customerSearchOpen, setCustomerSearchOpen] = useState(false);
  const [customerQuery, setCustomerQuery] = useState('');
  const [ledgerPromptName, setLedgerPromptName] = useState<string | null>(null);
  const [creatingBatch, setCreatingBatch] = useState(false);
  const [newBatchName, setNewBatchName] = useState('');
  /* The one question a sample cannot answer for itself, asked at the moment it
     is needed and not a step earlier. Null when nothing is being graduated. */
  const [costPrompt, setCostPrompt] = useState<
    { sample: TeaSample; entry: TeaCompassEntry | null; amount: string; currency: string } | null
  >(null);
  const [costPromptError, setCostPromptError] = useState(false);
  const [costPromptSaving, setCostPromptSaving] = useState(false);

  // Persisted Zustand state may hydrate after a direct /admin/samples?set=…
  // route renders. Reconcile the requested historical set when it appears.
  useEffect(() => {
    if (!initialSetId || !sampleSets.some(set => set.id === initialSetId && !set.archived)) return;
    setActiveSetId(initialSetId);
    setView('batch');
  }, [initialSetId, sampleSets]);
  const nestedTriggerRef = React.useRef<HTMLElement | null>(null);
  const closeLabels = useCallback(() => {
    setShowLabels(false);
    window.requestAnimationFrame(() => nestedTriggerRef.current?.focus());
  }, []);
  const closeEdit = useCallback(() => {
    setEditingSampleId(null);
    window.requestAnimationFrame(() => nestedTriggerRef.current?.focus());
  }, []);
  const openEdit = useCallback((sampleId: string) => {
    nestedTriggerRef.current = document.activeElement as HTMLElement | null;
    setEditingSampleId(sampleId);
  }, []);
  useEffect(() => {
    onNestedOverlayChange?.(showLabels || editingSampleId != null);
    return () => onNestedOverlayChange?.(false);
  }, [showLabels, editingSampleId, onNestedOverlayChange]);

  const visibleSets = sampleSets.filter(s => !s.archived);
  const toList = () => { if (onBackToList) onBackToList(); else setView('batches'); };
  const activeSet = visibleSets.find((s) => s.id === activeSetId);
  const activeSamples = activeSetId ? getSamplesForSet(activeSetId) : [];

  useEffect(() => {
    setStatusFilter('all');
    setSearchQuery('');
  }, [activeSetId]);

  useEffect(() => {
    if (!activeSetId && visibleSets.length > 0) {
      setActiveSetId(visibleSets[0].id);
    }
  }, [visibleSets.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!showLabels) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeLabels(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showLabels, closeLabels]);

  // List mode: seed the store so the detail panel has an initial selection
  useEffect(() => {
    if (embeddedMode === 'list' && !storeActiveSetId && visibleSets.length > 0) {
      setStoreActiveSet(visibleSets[0].id);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Detail mode: follow the store's active set when it changes
  useEffect(() => {
    if (embeddedMode === 'detail' && storeActiveSetId !== activeSetId) {
      setActiveSetId(storeActiveSetId);
    }
  }, [storeActiveSetId, embeddedMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredSamples = (statusFilter === 'all' ? activeSamples : activeSamples.filter(s => s.status === statusFilter))
    .filter(s => !searchQuery.trim() || s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.originRegion?.toLowerCase().includes(searchQuery.toLowerCase()));

  const allSamples = samples;
  const allFilteredSamples = (statusFilter === 'all' ? allSamples : allSamples.filter(s => s.status === statusFilter))
    .filter(s => !searchQuery.trim() || s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.originRegion?.toLowerCase().includes(searchQuery.toLowerCase()));

  const batchComplete = useMemo(() =>
    activeSamples.length > 0 && activeSamples.every(s => !['requested', 'received', 'untasted'].includes(s.status)),
    [activeSamples]
  );

  const statusCounts = useMemo(() => ({
    requested: activeSamples.filter(s => s.status === 'requested').length,
    received: activeSamples.filter(s => s.status === 'received').length,
    untasted: activeSamples.filter(s => s.status === 'untasted').length,
    tasted: activeSamples.filter(s => s.status === 'tasted').length,
    favorite: activeSamples.filter(s => s.status === 'favorite').length,
    ordering: activeSamples.filter(s => s.status === 'ordering' || s.status === 'ordered').length,
    passed: activeSamples.filter(s => s.status === 'passed').length,
    graduated: activeSamples.filter(s => s.productId).length,
  }), [activeSamples]);

  const handleNewSet = useCallback(() => {
    const name = newBatchName.trim();
    if (!name) return;
    const newSet = createEmptySampleSet({ purpose: 'sourcing' });
    newSet.name = name;
    addSampleSet(newSet);
    setCreatingBatch(false);
    setNewBatchName('');
    setActiveSetId(newSet.id);
    // In the Samples sheet the new batch opens as its own step, as it opens here elsewhere.
    if (onOpenBatch) {
      onOpenBatch(newSet.id);
    } else if (embeddedMode) {
      setStoreActiveSet(newSet.id);
    } else {
      setView('batch');
    }
    setBatchDetailsOpen(true);
  }, [addSampleSet, embeddedMode, newBatchName, onOpenBatch, setStoreActiveSet]);

  const handleDeleteSet = useCallback(
    (id: string) => {
      removeSampleSet(id);
      if (activeSetId === id) {
        const next = visibleSets.length > 1 ? visibleSets.find((s) => s.id !== id)?.id ?? null : null;
        setActiveSetId(next);
        if (embeddedMode) setStoreActiveSet(next);
      }
    },
    [activeSetId, visibleSets, removeSampleSet, embeddedMode, setStoreActiveSet]
  );

  const handleDeleteSample = useCallback(
    (id: string) => {
      removeSample(id);
    },
    [removeSample]
  );

  const handleTaste = useCallback((compassEntryId: string) => {
    navigate(`/admin/compass?entry=${compassEntryId}`);
  }, [navigate]);

  /**
   * Send the graduation, with whatever cost the operator answered.
   *
   * `cost` is null only when the compass entry already recorded a price, which
   * is the case the prompt is skipped for.
   */
  const runGraduation = useCallback(async (
    sample: TeaSample,
    entry: TeaCompassEntry | null,
    cost: { amount: number | null; currency: string } | null,
  ) => {
    try {
      const result = await api.products.create(graduationPayload(sample, entry, cost));
      if (result?.id) {
        updateSample(sample.id, { productId: result.id, status: 'ordered' });
        if (sample.compassEntryId) {
          updateCompassEntry(sample.compassEntryId, {
            status: 'incoming' as any,
            draftProductId: result.id,
          });
        }
      }
      return true;
    } catch (err) {
      /* In the operator's words, not the server's. The refusal that reaches
         here names a column and which half of the cost was missing, which is
         the right contract between two pieces of code and the wrong sentence to
         read off a screen: it hands over the bug report instead of the thing to
         do next. `plainCostWords` reads the server's marker, because which half
         is missing is a fact only the server has, and says it the way the Add
         Product form says it. */
      const said = err instanceof Error && err.message ? err.message : '';
      const words = plainCostWords(said);
      alert(words
        ? `"${sample.name}" was not added to inventory. ${words}`
        : `"${sample.name}" was not added to inventory. Check the connection and try again.`);
      return false;
    }
  }, [updateSample, updateCompassEntry]);

  const handleGraduate = useCallback(async (sample: TeaSample) => {
    if (!window.confirm(`Graduate "${sample.name}" to inventory? This creates a draft product.`)) return;
    const compassEntry = (sample.compassEntryId
      ? compassEntries.find(e => e.id === sample.compassEntryId)
      : null) ?? null;

    /* A sample carries a name, a weight and a source, and nothing about what
       was paid, because nothing was: it arrived in an envelope. It used to send
       `cost_amount: 0, cost_currency: 'NT'`, two inventions at once, and the
       shelf sold it at zero times three. Sending nothing instead is honest and
       the server refuses it by name, which would make every graduation fail. So
       ask, here, once, and only when the capture card does not already hold the
       answer. */
    if (graduationNeedsCost(compassEntry)) {
      setCostPromptError(false);
      setCostPrompt({
        sample,
        entry: compassEntry,
        amount: '',
        currency: graduationCurrencyDefault(compassEntry),
      });
      return;
    }
    await runGraduation(sample, compassEntry, null);
  }, [compassEntries, runGraduation]);

  const submitCostPrompt = useCallback(async () => {
    if (!costPrompt) return;
    // A typed 0 is an answer, and `enteredNumber` is the rule that keeps it one.
    const amount = enteredNumber(costPrompt.amount);
    if (amount === null || amount < 0) {
      setCostPromptError(true);
      return;
    }
    setCostPromptSaving(true);
    const landed = await runGraduation(costPrompt.sample, costPrompt.entry, { amount, currency: costPrompt.currency });
    setCostPromptSaving(false);
    if (landed) setCostPrompt(null);
  }, [costPrompt, runGraduation]);

  const handleStatusChange = useCallback((sampleId: string, status: SampleStatus) => {
    updateSampleStatus(sampleId, status);
    const sample = samples.find(candidate => candidate.id === sampleId);
    if (status === 'ordered') {
      if (sample) setLedgerPromptName(sample.name);
    }
  }, [updateSampleStatus, samples]);

  const handleBatchVendorSelect = useCallback((vendorId: string | undefined, vendorName: string) => {
    if (!activeSetId) return;
    updateSampleSet(activeSetId, { sourceName: vendorName, sourceId: vendorId });
  }, [activeSetId, updateSampleSet]);

  const handleBatchVendorClear = useCallback(() => {
    if (!activeSetId) return;
    updateSampleSet(activeSetId, { sourceName: undefined, sourceId: undefined });
  }, [activeSetId, updateSampleSet]);

  const toggleBulkSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // ── Screen 1: Batch List ─────────────────────────────────────────────

  const renderBatchList = () => (
    <div className={embeddedMode === 'list' ? '' : 'min-h-screen bg-tea-bg text-tea-text'}>
      <div className={`flex flex-wrap items-center justify-between gap-2 pb-3 ${embeddedMode === 'list' ? 'pt-1' : 'px-4 pt-4'}`}
        style={embeddedMode === 'list' ? undefined : { borderBottom: '1px solid var(--tea-accent-sub)' }}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Package size={20} className="text-tea-gold" />
          <span className="text-ui-16 font-semibold text-tea-text">{redesign ? 'Sample batches' : 'Operational batches'}</span>
          <span className="text-ui-12 text-tea-text-dim num ml-1">{visibleSets.length} batch{visibleSets.length !== 1 ? 'es' : ''}</span>
          {/* Every sample across the batches; the Samples sheet's list keeps it too. */}
          {(!embeddedMode || onOpenBatch) && (
            <button
              onClick={() => { setView('all'); setStatusFilter('all'); setSearchQuery(''); }}
              className="tap-target min-h-tap text-ui-12 text-tea-gold hover:text-tea-gold-lt ml-0.5"
            >
              · All →
            </button>
          )}
        </div>
        <button onClick={() => setCreatingBatch(true)} className="tap-target min-h-tap rounded-md bg-tea-accent-sub px-3 text-ui-12 text-tea-gold hover:bg-tea-gold/10 inline-flex items-center gap-1">
          <Plus size={12} />
          New batch
        </button>
      </div>

      {creatingBatch && (
        <form
          className={`border-b border-tea-border pb-4 ${embeddedMode === 'list' ? 'pt-2' : 'px-4 pt-3'}`}
          onSubmit={(event) => { event.preventDefault(); handleNewSet(); }}
        >
          <label htmlFor="new-sample-batch-name" className="mb-1 block text-ui-12 text-tea-text-sec">Batch name</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="new-sample-batch-name"
              autoFocus
              value={newBatchName}
              onChange={(event) => setNewBatchName(event.target.value)}
              placeholder="e.g. July Wuyi samples"
              className="min-h-tap min-w-0 flex-1 rounded-md border border-tea-border bg-tea-surface px-3 text-ui-16 text-tea-text outline-none placeholder:text-tea-text-dim focus:border-tea-gold"
            />
            <button type="button" onClick={() => { setCreatingBatch(false); setNewBatchName(''); }} className="tap-target min-h-tap px-3 text-ui-12 text-tea-text-sec hover:text-tea-text">Cancel</button>
            <button type="submit" disabled={!newBatchName.trim()} className="tap-target min-h-tap rounded-md bg-tea-accent-sub px-3 text-ui-12 text-tea-gold hover:bg-tea-gold/10 disabled:opacity-40">Create batch</button>
          </div>
        </form>
      )}

      {ledgerPromptName && !embeddedMode && (
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-ui-16"
             style={{ background: 'color-mix(in srgb, var(--tea-gold) 6%, var(--tea-bg))', borderBottom: '1px solid var(--tea-accent-sub)' }}>
          <span className="flex-1 text-ui-12 text-tea-text-sec truncate">
            <span className="text-tea-text font-medium">{ledgerPromptName}</span> marked as ordered
          </span>
          <button
            onClick={() => { navigate('/admin/compass?tab=buying'); setLedgerPromptName(null); }}
            className="pill pill-active text-ui-12 shrink-0"
          >
            Open ledger
          </button>
          <button onClick={() => setLedgerPromptName(null)} className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      <div className={embeddedMode === 'list' ? 'pt-1 pb-4' : 'px-4 pt-4 pb-24'}>
        {visibleSets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-tea-text-dim">
            <Leaf size={32} className="mb-3 opacity-30" />
            <p className="text-ui-16 text-tea-text-sec">No Sample batches yet.</p>
            <p className="mt-1 text-ui-12">Create a named batch when samples are requested or received.</p>
          </div>
        ) : (
          <div className={`grid gap-3 ${embeddedMode === 'list' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
            {visibleSets.map((ss) => {
              const setsamples = getSamplesForSet(ss.id);
              const total = setsamples.length;
              const tasted = setsamples.filter(s => s.status !== 'untasted').length;
              const fav = setsamples.filter(s => s.status === 'favorite').length;
              const graduated = setsamples.filter(s => s.productId).length;
              const passed = setsamples.filter(s => s.status === 'passed').length;
              return (
                <BatchCard
                  key={ss.id}
                  sampleSet={ss}
                  tastedCount={tasted}
                  totalCount={total}
                  favoriteCount={fav}
                  graduatedCount={graduated}
                  passedCount={passed}
                  isActive={embeddedMode === 'list' && ss.id === storeActiveSetId}
                  onClick={() => {
                    if (onOpenBatch) { onOpenBatch(ss.id); return; }
                    setActiveSetId(ss.id);
                    if (embeddedMode === 'list') {
                      setStoreActiveSet(ss.id);
                    } else {
                      setView('batch');
                    }
                  }}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  // ── Screen 2: Batch Detail ───────────────────────────────────────────

  const renderBatchDetail = () => {
    if (!activeSet) {
      return (
        <div className="flex flex-col items-center justify-center py-16 text-tea-text-dim">
          <Leaf size={32} className="mb-3 opacity-30" />
          <p className="text-ui-16">{embeddedMode === 'detail' ? 'Select a batch from the list' : 'Select or create a batch'}</p>
        </div>
      );
    }

    return (
      <div className={embeddedMode === 'detail' ? '' : 'min-h-screen bg-tea-bg text-tea-text'}>
        {/* Top bar */}
        <div className="flex flex-wrap items-center gap-2 px-3 pt-3 pb-2 shrink-0"
          style={{ borderBottom: '1px solid var(--tea-accent-sub)' }}>
          {embeddedMode !== 'detail' && (
            <button
              onClick={toList}
              className="tap-target p-1 -ml-1 text-tea-text-sec hover:text-tea-text transition-colors"
              aria-label="Back to batches"
            >
              <ArrowLeft size={20} />
            </button>
          )}

          {/* Inline-editable batch name */}
          <input
            type="text"
            value={activeSet.name}
            onChange={(e) => updateSampleSet(activeSet.id, { name: e.target.value })}
            placeholder="Batch name..."
            aria-label="Batch name"
            className="min-h-tap flex-1 basis-40 min-w-0 bg-transparent text-tea-text text-ui-16 font-medium
                       placeholder:text-tea-text-dim focus:outline-none"
          />

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              onClick={(event) => {
                if (activeSamples.length === 0) return;
                nestedTriggerRef.current = event.currentTarget;
                setShowLabels(true);
              }}
              disabled={activeSamples.length === 0}
              aria-label="Print labels"
              className={`tap-target nav-control nav-control-sm ${activeSamples.length === 0 ? 'opacity-30 cursor-not-allowed' : ''}`}
              title={activeSamples.length === 0 ? 'Add samples to print labels' : 'Print labels'}
            >
              <Printer size={15} />
            </button>
            <button onClick={() => setShowCompassImport(true)} className="tap-target nav-control nav-control-sm" title="Import from Library" aria-label="Import from Library">
              <Download size={15} />
            </button>
            <div className="w-px h-4 bg-tea-border mx-0.5" />
            <button
              onClick={() => { setBulkMode(!bulkMode); setSelectedIds(new Set()); }}
              className={`pill text-ui-12 ${bulkMode ? 'pill-active' : ''}`}
            >
              {bulkMode ? 'Cancel' : 'Select'}
            </button>
            <button onClick={() => setShowQuickAdd(true)} className="pill pill-active flex items-center gap-1 text-ui-12">
              <Plus size={11} />
              Add
            </button>
          </div>
        </div>

        {ledgerPromptName && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-ui-16"
               style={{ background: 'color-mix(in srgb, var(--tea-gold) 6%, var(--tea-bg))', borderBottom: '1px solid var(--tea-accent-sub)' }}>
            <span className="flex-1 text-ui-12 text-tea-text-sec truncate">
              <span className="text-tea-text font-medium">{ledgerPromptName}</span> marked as ordered
            </span>
            <button
              onClick={() => { navigate('/admin/compass?tab=buying'); setLedgerPromptName(null); }}
              className="pill pill-active text-ui-12 shrink-0"
            >
              Open ledger
            </button>
            <button onClick={() => setLedgerPromptName(null)} className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Source vendor — always visible, above collapsible so dropdown isn't clipped */}
        <div className="px-4 py-2" style={{ borderBottom: '1px solid var(--tea-accent-sub)' }}>
          <VendorStrip
            vendorName={activeSet.sourceName}
            vendorId={activeSet.sourceId}
            vendorDetails={undefined}
            onVendorSelect={handleBatchVendorSelect}
            onClear={handleBatchVendorClear}
            onDetailsChange={() => {}}
            showContactMenu={false}
          />
        </div>

        {/* Batch details collapsible */}
        <div style={{ borderBottom: '1px solid var(--tea-accent-sub)' }}>
          <button
            onClick={() => setBatchDetailsOpen(!batchDetailsOpen)}
            className="tap-target min-h-tap w-full flex items-center justify-between px-4 py-2 text-ui-12 text-tea-text-sec hover:text-tea-text transition-colors"
          >
            <span>Batch details</span>
            {batchDetailsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          <AnimatePresence>
            {batchDetailsOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-3 space-y-3">
                  {/* Purpose pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-ui-12 text-tea-text-sec">Purpose</span>
                    {PURPOSE_OPTIONS.map((p) => (
                      <button
                        key={p.value}
                        className={`pill ${activeSet.purpose === p.value ? 'pill-active' : ''}`}
                        onClick={() => updateSampleSet(activeSet.id, { purpose: p.value })}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* Customer picker — customer-gifted only */}
                  {activeSet.purpose === 'customer-gifted' && (
                    <div className="flex items-center gap-2 relative">
                      <span className="text-ui-12 text-tea-text-sec shrink-0">Customer</span>
                      <div className="flex-1 relative">
                        <input
                          type="text"
                          value={activeSet.customerName || ''}
                          onChange={(e) => {
                            updateSampleSet(activeSet.id, { customerName: e.target.value, customerId: undefined });
                            setCustomerQuery(e.target.value);
                            setCustomerSearchOpen(true);
                          }}
                          onFocus={() => setCustomerSearchOpen(true)}
                          onBlur={() => setTimeout(() => setCustomerSearchOpen(false), 150)}
                          placeholder="Select customer..."
                          className="min-h-tap w-full bg-tea-surface text-tea-text rounded-md px-2 py-1.5 text-ui-16
                                     placeholder:text-tea-text-dim focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
                        />
                        {activeSet.customerId && (
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-ui-12 text-tea-gold">✓ linked</span>
                        )}
                        {customerSearchOpen && (
                          <div className="absolute top-full left-0 right-0 z-50 bg-tea-elevated rounded shadow-lg mt-0.5 max-h-40 overflow-y-auto"
                               style={{ border: '1px solid var(--tea-border)' }}>
                            {allCustomers
                              .filter(c => !c.tags?.includes('vendor'))
                              .filter(c => !customerQuery.trim() || c.name.toLowerCase().includes(customerQuery.toLowerCase()))
                              .slice(0, 8)
                              .map(c => (
                                <button
                                  key={c.id}
                                  className="tap-target min-h-tap w-full text-left px-3 py-2 text-ui-16 text-tea-text hover:bg-tea-surface transition-colors"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    updateSampleSet(activeSet.id, { customerName: c.name, customerId: c.id });
                                    setCustomerSearchOpen(false);
                                    setCustomerQuery('');
                                  }}
                                >
                                  <div>{c.name}</div>
                                  {c.company && <div className="text-ui-12 text-tea-text-dim">{c.company}</div>}
                                </button>
                              ))
                            }
                            {customerQuery && !allCustomers.find(c => c.name.toLowerCase() === customerQuery.toLowerCase()) && (
                              <div className="px-3 py-2 text-ui-12 text-tea-text-dim italic">Type to search or enter a name</div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Notes */}
                  <textarea
                    value={activeSet.notes || ''}
                    onChange={(e) => updateSampleSet(activeSet.id, { notes: e.target.value })}
                    placeholder="notes"
                    rows={2}
                    aria-label="Batch notes"
                    className="w-full bg-tea-surface text-tea-text rounded-md px-2 py-2 text-ui-16
                               placeholder:text-tea-text-dim focus:outline-none focus:ring-1 focus:ring-tea-gold/30 resize-none"
                  />

                  {/* Batch actions */}
                  <div className="flex items-center gap-4 pt-1 border-t border-tea-border">
                    <button
                      onClick={() => {
                        if (window.confirm('Archive this batch? It will be hidden from the active list.')) {
                          archiveSampleSet(activeSet.id);
                          const next = visibleSets.find(s => s.id !== activeSet.id && !s.archived);
                          setActiveSetId(next?.id ?? null);
                          if (embeddedMode) { setStoreActiveSet(next?.id ?? null); } else { toList(); }
                        }
                      }}
                      className="tap-target min-h-tap flex items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text transition-colors"
                    >
                      <Archive size={12} />
                      Archive batch
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Delete "${activeSet.name || 'this batch'}"? This will permanently delete all ${activeSamples.length} sample${activeSamples.length !== 1 ? 's' : ''} and their tasting records.`)) {
                          handleDeleteSet(activeSet.id);
                          if (!embeddedMode) toList();
                        }
                      }}
                      className="tap-target min-h-tap flex items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text transition-colors"
                    >
                      <Trash2 size={12} />
                      Delete batch
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Completion stats bar */}
        {activeSamples.length > 0 && (
          <div
            className={`px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1`}
            style={batchComplete ? { background: 'color-mix(in srgb, var(--tea-gold) 8%, var(--tea-surface))' } : { borderBottom: '1px solid var(--tea-accent-sub)' }}
          >
            {batchComplete && (
              <span className="text-ui-12 text-tea-gold font-medium w-full">Batch complete</span>
            )}
            {[
              { label: 'requested', count: statusCounts.requested },
              { label: 'received', count: statusCounts.received },
              { label: 'untasted', count: statusCounts.untasted },
              { label: 'tasted', count: statusCounts.tasted },
              { label: 'favorite', count: statusCounts.favorite },
              { label: redesign?.pair ? 'want' : 'to order', count: statusCounts.ordering },
              { label: redesign?.pair ? 'rejected' : 'passed', count: statusCounts.passed },
              { label: redesign ? 'in Stock' : 'graduated', count: statusCounts.graduated },
            ].map(({ label, count }) => (
              <span
                key={label}
                className={`text-ui-12 num ${count > 0 ? 'text-tea-gold' : 'text-tea-text-dim'}`}
              >
                {count} {label}
              </span>
            ))}
          </div>
        )}

        {/* Scrollable content */}
        <div className="px-4 pt-3 pb-nav-gap">
          {/* Search */}
          <div className="mb-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="search samples"
              className="min-h-tap w-full bg-tea-surface text-tea-text rounded-md px-3 py-1.5 text-ui-16
                         placeholder:text-tea-text-dim focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
            />
          </div>

          {/* Status filter pills */}
          <div className="flex flex-wrap gap-1 mb-3">
            {(['all', 'requested', 'received', 'untasted', 'tasted', 'favorite', 'ordering', 'ordered', 'passed'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`pill text-ui-12 ${statusFilter === s ? 'pill-active' : ''}`}
              >
                {s === 'all' ? 'All' : statusLabel(s)}
              </button>
            ))}
          </div>

          {/* Sample list */}
          <div className="inset-panel p-2 min-h-[120px]">
            {filteredSamples.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-tea-text-dim">
                <Leaf size={24} className="mb-2 opacity-40" />
                <p className="text-ui-16">{activeSamples.length === 0 ? 'No samples on record.' : 'Nothing matched. Try different words.'}</p>
                {activeSamples.length === 0 && <p className="text-ui-12 mt-1">Use Add above to log your first sample.</p>}
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                {filteredSamples.map((sample) => (
                  <SampleCard
                    key={sample.id}
                    sample={sample}
                    onEdit={openEdit}
                    onDelete={handleDeleteSample}
                    onStatusChange={handleStatusChange}
                    onTaste={handleTaste}
                    onGraduate={handleGraduate}
                    bulkMode={bulkMode}
                    isSelected={selectedIds.has(sample.id)}
                    onToggleSelect={toggleBulkSelect}
                    noteCount={sample.compassEntryId ? (compassNoteCountMap[sample.compassEntryId] || 0) : 0}
                  />
                ))}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ── Screen 3: All Samples ────────────────────────────────────────────

  const renderAllSamples = () => (
    <div className="page-bleed min-h-screen bg-tea-bg text-tea-text">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2"
        style={{ borderBottom: '1px solid var(--tea-accent-sub)' }}>
        <button
          onClick={toList}
          className="tap-target p-1 -ml-1 text-tea-text-sec hover:text-tea-text transition-colors"
          aria-label="Back to batches"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-ui-16 font-semibold text-tea-text">
          All Samples <span className="text-tea-text-dim num">· {allSamples.length}</span>
        </h1>
      </div>

      <div className="px-4 pt-3 pb-nav-gap">
        {/* Search */}
        <div className="mb-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="search samples"
            aria-label="Search all samples"
            className="min-h-tap w-full bg-tea-surface text-tea-text rounded-md px-3 py-1.5 text-ui-16
                       placeholder:text-tea-text-dim focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
          />
        </div>

        {/* Status filter */}
        <div className="flex flex-wrap gap-1 mb-3">
          {(['all', 'requested', 'received', 'untasted', 'tasted', 'favorite', 'ordering', 'ordered', 'passed'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`pill text-ui-12 ${statusFilter === s ? 'pill-active' : ''}`}
            >
              {s === 'all' ? 'All' : statusLabel(s)}
            </button>
          ))}
        </div>

        <div className="inset-panel p-2 min-h-[120px]">
          {allFilteredSamples.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-tea-text-dim">
              <Leaf size={24} className="mb-2 opacity-40" />
              <p className="text-ui-16">Nothing matched. Try different words.</p>
            </div>
          ) : (
            <AnimatePresence mode="popLayout">
              {allFilteredSamples.map((sample) => (
                <SampleCard
                  key={sample.id}
                  sample={sample}
                  onEdit={openEdit}
                  onDelete={handleDeleteSample}
                  onStatusChange={handleStatusChange}
                  onTaste={handleTaste}
                  onGraduate={handleGraduate}
                  bulkMode={bulkMode}
                  isSelected={selectedIds.has(sample.id)}
                  onToggleSelect={toggleBulkSelect}
                  noteCount={sample.compassEntryId ? (compassNoteCountMap[sample.compassEntryId] || 0) : 0}
                />
              ))}
            </AnimatePresence>
          )}
        </div>
      </div>
    </div>
  );

  // ── Root render ──────────────────────────────────────────────────────

  return (
    <>
      {embeddedMode === 'list'
        ? (view === 'all' ? renderAllSamples() : renderBatchList())
        : embeddedMode === 'detail'
          ? renderBatchDetail()
          : (
            <>
              {view === 'batches' && renderBatchList()}
              {view === 'batch' && renderBatchDetail()}
              {view === 'all' && renderAllSamples()}
            </>
          )
      }

      {/* Bulk action bar — hidden in embedded split layout (fixed bar bleeds across columns) */}
      {!embeddedMode && bulkMode && selectedIds.size > 0 && (
        <div className="fixed bottom-nav left-0 right-0 z-modal bg-tea-elevated px-4 py-3 flex flex-wrap items-center gap-3"
          style={{ borderTop: '1px solid var(--tea-accent-sub)' }}>
          <span className="text-ui-16 text-tea-text flex-1">{selectedIds.size} selected</span>
          {(['tasted', 'favorite', 'ordering', 'passed'] as SampleStatus[]).map(s => (
            <button
              key={s}
              onClick={() => {
                bulkUpdateStatus(Array.from(selectedIds), s);
                setSelectedIds(new Set());
                setBulkMode(false);
              }}
              className="pill text-ui-12"
            >
              → {statusLabel(s)}
            </button>
          ))}
        </div>
      )}

      {/* Quick-Add Sheet */}
      <AnimatePresence>
        {showQuickAdd && activeSet && (
          <QuickAddSheet
            setId={activeSet.id}
            sourceName={activeSet.sourceName}
            sourceId={activeSet.sourceId}
            onClose={() => setShowQuickAdd(false)}
          />
        )}
      </AnimatePresence>

      {/* Inline Edit Modal */}
      <AnimatePresence>
        {editingSampleId && (
          <SampleEditModal
            sampleId={editingSampleId}
            onClose={closeEdit}
          />
        )}
      </AnimatePresence>

      {/* Compass Import Modal */}
      <AnimatePresence>
        {showCompassImport && activeSet && (
          <CompassImportModal
            setId={activeSet.id}
            onClose={() => setShowCompassImport(false)}
            defaultVendorId={activeSet.sourceId}
            defaultVendorName={activeSet.sourceName}
          />
        )}
      </AnimatePresence>

      {/* Label Sheet */}
      {showLabels && activeSet && (
        <div className="fixed inset-0 z-modal bg-tea-bg flex flex-col">
          <div className="flex-shrink-0 bg-tea-bg/95 backdrop-blur-sm px-4 py-3 flex items-center gap-3 border-b border-tea-border">
            <button
              onClick={closeLabels}
              className="tap-target min-h-tap flex items-center gap-1.5 text-tea-text-sec hover:text-tea-text transition-colors"
              aria-label="Back to sample set"
            >
              <ArrowLeft size={18} />
              <span className="text-ui-12">Back</span>
            </button>
            <span className="text-ui-16 font-medium text-tea-text ml-1">Print labels</span>
          </div>
          <div className="flex-1 overflow-auto pb-nav-gap">
            <SampleLabelSheet samples={activeSamples} showSetName={activeSet.name} />
          </div>
        </div>
      )}

      {/* What did this cost? Asked once, at the moment the tea goes on the
          shelf, and only when the capture card does not already hold it. */}
      <AnimatePresence>
        {costPrompt && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-modal flex items-end lg:items-center justify-center bg-black/60"
            onClick={() => { if (!costPromptSaving) setCostPrompt(null); }}
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              onClick={(event) => event.stopPropagation()}
              className="w-full lg:max-w-sm rounded-t-xl lg:rounded-xl border border-tea-border bg-tea-elevated p-4 pb-nav-gap lg:pb-4"
            >
              <p className="text-ui-16 text-tea-text">What did this cost?</p>
              <p className="mt-1 text-ui-12 text-tea-text-sec">
                {costPrompt.sample.name} goes on the shelf at three times what it cost, so this is the one
                thing a sample cannot say for itself. Enter 0 if it was a gift.
              </p>

              <div className="mt-4 flex items-center gap-2">
                <select
                  value={costPrompt.currency}
                  onChange={(event) => setCostPrompt(current => current && { ...current, currency: event.target.value })}
                  aria-label="Currency"
                  className="min-h-tap shrink-0 cursor-pointer rounded-md border border-tea-border bg-tea-surface px-2 text-ui-16 text-tea-text outline-none focus:border-tea-gold"
                >
                  {Object.entries(CURRENCY_LABELS).filter(([code]) => code !== 'UNK').map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
                <input
                  autoFocus
                  type="number"
                  inputMode="decimal"
                  value={costPrompt.amount}
                  onChange={(event) => {
                    setCostPromptError(false);
                    setCostPrompt(current => current && { ...current, amount: event.target.value });
                  }}
                  onKeyDown={(event) => { if (event.key === 'Enter') submitCostPrompt(); }}
                  placeholder="Price paid"
                  aria-label="Price paid"
                  aria-invalid={costPromptError}
                  className={`min-h-tap w-full min-w-0 rounded-md border bg-tea-surface px-3 text-ui-16 text-tea-text outline-none placeholder:text-tea-text-dim focus:border-tea-gold ${costPromptError ? 'border-tea-gold' : 'border-tea-border'}`}
                />
              </div>
              {costPromptError && (
                <p className="mt-2 text-ui-12 text-tea-text-sec">
                  Enter what it cost, or 0 if it was a gift. Leaving it empty is not an answer.
                </p>
              )}

              <div className="mt-5 flex items-center justify-between">
                <button
                  type="button"
                  disabled={costPromptSaving}
                  onClick={() => setCostPrompt(null)}
                  className="tap-target min-h-tap px-1 text-ui-12 text-tea-text-sec hover:text-tea-text disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={costPromptSaving}
                  onClick={submitCostPrompt}
                  className="tap-target min-h-tap rounded-md bg-tea-accent-sub px-3 text-ui-12 text-tea-gold hover:bg-tea-gold/10 disabled:opacity-40"
                >
                  {costPromptSaving ? 'Adding' : 'Add to inventory'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ── Inline Edit Modal ──────────────────────────────────────────────────

function SampleEditModal({ sampleId, onClose }: { sampleId: string; onClose: () => void }) {
  const { getSample, updateSample } = useSampleStore();
  const sample = getSample(sampleId);
  const { data: products = [] } = useProducts();
  const [holdingProductId, setHoldingProductId] = useState(sample?.inventoryHoldingProductId || '');
  const [holdingMessage, setHoldingMessage] = useState('');
  const [confirmingUse, setConfirmingUse] = useState(false);
  const [usingHolding, setUsingHolding] = useState(false);
  const holdingRequestInFlightRef = useRef(false);
  const useHoldingButtonRef = useRef<HTMLButtonElement>(null);
  const cancelHoldingUseRef = useRef<HTMLButtonElement>(null);
  const confirmHoldingUseRef = useRef<HTMLButtonElement>(null);
  const linkedHolding = products.find((product) => product.id === sample?.inventoryHoldingProductId);

  const editTeaType = sample?.type && sample.type !== 'Teaware'
    ? sample.type as Exclude<TeaType, 'Teaware'>
    : undefined;
  const editVarietySuggestions = useMemo(() => getTeaVarietySuggestions(editTeaType), [editTeaType]);
  const editVarietyNameMap = useMemo(() => buildVarietyDataMap(editTeaType), [editTeaType]);
  const editHintSuggestions = useMemo(() => getTeaVarietyNames(editTeaType).slice(0, 8), [editTeaType]);

  const handleEditVarietySelect = useCallback(
    (data: { type?: string; originRegion?: string; chineseName?: string }) => {
      if (!sample) return;
      const updates: Partial<typeof sample> = {};
      if (data.type && !sample.type) updates.type = data.type as TeaType;
      if (data.originRegion && !sample.originRegion) updates.originRegion = data.originRegion;
      if (data.chineseName && !sample.chineseName) updates.chineseName = data.chineseName;
      if (Object.keys(updates).length > 0) updateSample(sampleId, updates);
    },
    [sample, sampleId, updateSample]
  );

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || confirmingUse) return;
      onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose, confirmingUse]);

  useEffect(() => {
    if (confirmingUse) window.requestAnimationFrame(() => cancelHoldingUseRef.current?.focus());
  }, [confirmingUse]);

  if (!sample) return null;

  const saveHoldingLink = () => {
    const changed = sample.inventoryHoldingProductId !== (holdingProductId || undefined);
    updateSample(sampleId, {
      inventoryHoldingProductId: holdingProductId || undefined,
      ...(changed ? {
        holdingUsePendingIdempotencyKey: undefined,
        holdingUsePendingQuantity: undefined,
        holdingUsePendingExpectedBalance: undefined,
        holdingUsePendingProductId: undefined,
        completedHoldingMovement: undefined,
        lastHoldingUseAt: undefined,
      } : {}),
    });
    setHoldingMessage(holdingProductId ? 'Linked without changing stock' : 'Holding link removed');
  };

  const confirmHoldingUse = async () => {
    if (!linkedHolding || usingHolding || holdingRequestInFlightRef.current || sample.completedHoldingMovement) return;
    holdingRequestInFlightRef.current = true;
    setUsingHolding(true);
    setHoldingMessage('');
    const idempotencyKey = sample.holdingUsePendingIdempotencyKey || `sample:${sample.id}:${crypto.randomUUID()}`;
    const quantity = sample.holdingUsePendingQuantity ?? sample.grams;
    const expectedBalance = sample.holdingUsePendingExpectedBalance ?? linkedHolding.stockGrams;
    const productId = sample.holdingUsePendingProductId ?? linkedHolding.id;
    updateSample(sampleId, {
      holdingUsePendingIdempotencyKey: idempotencyKey,
      holdingUsePendingQuantity: quantity,
      holdingUsePendingExpectedBalance: expectedBalance,
      holdingUsePendingProductId: productId,
    });
    try {
      const result = await api.stockMovements.create(productId, {
        movement_type: 'sample_use',
        quantity,
        unit: 'g',
        expected_balance: expectedBalance,
        idempotency_key: idempotencyKey,
        note: `Sample portion: ${sample.name || sample.id}`,
        source_compass_entry_id: sample.compassEntryId,
      });
      const recordedAt = new Date().toISOString();
      updateSample(sampleId, {
        lastHoldingUseAt: recordedAt,
        holdingUsePendingIdempotencyKey: undefined,
        holdingUsePendingQuantity: undefined,
        holdingUsePendingExpectedBalance: undefined,
        holdingUsePendingProductId: undefined,
        completedHoldingMovement: {
          id: result?.id || idempotencyKey,
          idempotencyKey,
          productId,
          quantity,
          afterBalance: typeof result?.after_balance === 'number' ? result.after_balance : undefined,
          recordedAt,
        },
      });
      setHoldingMessage(`${quantity}g recorded in Inventory history`);
      setConfirmingUse(false);
    } catch (error) {
      setHoldingMessage(error instanceof Error ? error.message : 'Could not record sample use');
      setConfirmingUse(false);
      window.requestAnimationFrame(() => useHoldingButtonRef.current?.focus());
    } finally {
      holdingRequestInFlightRef.current = false;
      setUsingHolding(false);
    }
  };

  const closeHoldingUseConfirmation = () => {
    setConfirmingUse(false);
    window.requestAnimationFrame(() => useHoldingButtonRef.current?.focus());
  };

  const handleHoldingUseDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeHoldingUseConfirmation();
      return;
    }
    if (event.key !== 'Tab') return;
    const first = cancelHoldingUseRef.current;
    const last = confirmHoldingUseRef.current;
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const prepareAnotherHoldingUse = () => {
    updateSample(sampleId, {
      holdingUsePendingIdempotencyKey: undefined,
      holdingUsePendingQuantity: undefined,
      holdingUsePendingExpectedBalance: undefined,
      holdingUsePendingProductId: undefined,
      completedHoldingMovement: undefined,
    });
    setHoldingMessage('Ready to record a separate sample use');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-modal flex items-end lg:items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="w-full max-w-lg bg-tea-surface rounded-t-xl lg:rounded-xl p-4 pb-nav-gap"
        style={{ maxHeight: 'min(calc(100dvh - 44px - env(safe-area-inset-bottom, 0px) - 60px), 90vh)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-4">
          <button onClick={onClose} className="tap-target nav-control nav-control-close" aria-label="Close">
            <X size={14} />
          </button>
          <h3 className="text-ui-16 font-semibold text-tea-text">Edit sample</h3>
        </div>

        <div className="space-y-3 overflow-y-auto" style={{ maxHeight: '60vh' }}>
          <div>
            <label className="text-ui-12 text-tea-text-sec block mb-1">Name</label>
            <AutocompleteInput
              value={sample.name}
              onChange={(val) => updateSample(sampleId, { name: val })}
              suggestions={editVarietySuggestions}
              itemData={editVarietyNameMap}
              hintSuggestions={editHintSuggestions}
              onSelect={handleEditVarietySelect}
              className="min-h-tap w-full bg-tea-bg text-tea-text rounded-md px-2 py-1.5 text-ui-16
                         focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
            />
          </div>

          <div>
            <label className="text-ui-12 text-tea-text-sec block mb-1">Chinese name</label>
            <input
              type="text"
              value={sample.chineseName || ''}
              onChange={(e) => updateSample(sampleId, { chineseName: e.target.value || undefined })}
              className="min-h-tap w-full bg-tea-bg text-tea-text rounded-md px-2 py-1.5 text-ui-16
                         focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
            />
          </div>

          <div>
            <label className="text-ui-12 text-tea-text-sec block mb-1">Type</label>
            <div className="flex flex-wrap gap-1">
              {TEA_TYPES.map((t) => (
                <button
                  key={t}
                  className={`pill text-ui-12 ${sample.type === t ? 'pill-active' : ''}`}
                  onClick={() => updateSample(sampleId, { type: sample.type === t ? undefined : t })}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-ui-12 text-tea-text-sec block mb-1">Year</label>
              <input
                type="number"
                value={sample.year || ''}
                onChange={(e) => updateSample(sampleId, { year: e.target.value ? parseInt(e.target.value, 10) : undefined })}
                className="min-h-tap w-full bg-tea-bg text-tea-text rounded-md px-2 py-1.5 text-ui-16 num
                           focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
              />
            </div>
            <div className="flex-1">
              <label className="text-ui-12 text-tea-text-sec block mb-1">Grams</label>
              <div className="flex flex-wrap gap-1">
                {SAMPLE_GRAM_PRESETS.map((g) => (
                  <button
                    key={g}
                    className={`pill text-ui-12 num ${sample.grams === g ? 'pill-active' : ''}`}
                    onClick={() => updateSample(sampleId, { grams: g })}
                  >
                    {g}
                  </button>
                ))}
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={SAMPLE_GRAM_PRESETS.includes(sample.grams) ? '' : sample.grams}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v) && v > 0) updateSample(sampleId, { grams: v });
                  }}
                  placeholder="custom g"
                  className="min-h-tap w-24 bg-tea-bg text-tea-text rounded-md px-2 py-1 text-ui-16 num
                             placeholder:text-tea-text-dim focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="text-ui-12 text-tea-text-sec block mb-1">Region</label>
            <input
              type="text"
              value={sample.originRegion || ''}
              onChange={(e) => updateSample(sampleId, { originRegion: e.target.value || undefined })}
              className="min-h-tap w-full bg-tea-bg text-tea-text rounded-md px-2 py-1.5 text-ui-16
                         focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
            />
          </div>

          <div>
            <div className="flex items-center gap-1 mb-1">
              <label className="text-ui-12 text-tea-text-sec">Status</label>
              <div className="group relative">
                <Info size={11} className="text-tea-text-dim cursor-help" />
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-52 bg-tea-elevated text-tea-text-sec text-ui-12 rounded p-2 opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 leading-relaxed">
                  Untasted → Tasted → Favorite / To Order → Ordered → Passed
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {(Object.keys(SAMPLE_STATUS_CONFIG) as Array<keyof typeof SAMPLE_STATUS_CONFIG>).map((status) => {
                const cfg = SAMPLE_STATUS_CONFIG[status];
                return (
                  <button
                    key={status}
                    className={`pill text-ui-12 ${sample.status === status ? 'pill-active' : ''}`}
                    onClick={() => updateSample(sampleId, { status })}
                  >
                    {cfg.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-ui-12 text-tea-text-sec block mb-1">Notes</label>
            <textarea
              value={sample.notes || ''}
              onChange={(e) => updateSample(sampleId, { notes: e.target.value || undefined })}
              rows={3}
              className="w-full bg-tea-bg text-tea-text rounded-md px-2 py-2 text-ui-16 resize-none
                         focus:outline-none focus:ring-1 focus:ring-tea-gold/30"
            />
          </div>

          <div className="border-t border-tea-border pt-3">
            <label htmlFor={`sample-holding-${sampleId}`} className="text-ui-12 text-tea-text-sec block mb-1">Inventory holding</label>
            <p className="text-ui-12 text-tea-text-sec mb-2">Optional physical stock source. Linking never changes stock.</p>
            <div className="flex flex-wrap gap-2">
              <select
                id={`sample-holding-${sampleId}`}
                value={holdingProductId}
                onChange={(event) => { setHoldingProductId(event.target.value); setHoldingMessage(''); }}
                className="min-h-tap min-w-0 flex-1 bg-tea-bg text-tea-text rounded px-2 py-2 text-ui-16 border border-tea-border focus:border-tea-gold outline-none"
              >
                <option value="">No physical holding</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>{product.givenName || product.productName} · {product.stockGrams}g</option>
                ))}
              </select>
              <button type="button" onClick={saveHoldingLink} className="tap-target px-3 py-2 rounded bg-tea-elevated text-ui-12 text-tea-text hover:text-tea-gold">
                Save holding link
              </button>
            </div>
            {holdingMessage && <p role="status" className="mt-2 text-ui-12 text-tea-text-sec">{holdingMessage}</p>}
            {linkedHolding && !sample.completedHoldingMovement && (
              <button ref={useHoldingButtonRef} type="button" onClick={() => setConfirmingUse(true)} className="tap-target mt-2 text-ui-12 text-tea-gold hover:text-tea-gold-lt">
                {sample.holdingUsePendingIdempotencyKey ? `Retry ${sample.holdingUsePendingQuantity ?? sample.grams}g sample use` : `Use ${sample.grams}g from holding`}
              </button>
            )}
            {linkedHolding && sample.completedHoldingMovement && (
              <div className="mt-2">
                <p className="text-ui-12 text-tea-text-sec">This portion’s {sample.completedHoldingMovement.quantity}g use is recorded.</p>
                <button type="button" onClick={prepareAnotherHoldingUse} className="tap-target mt-1 text-ui-12 text-tea-gold hover:text-tea-gold-lt">
                  Record another sample use
                </button>
              </div>
            )}
          </div>
        </div>

        {confirmingUse && linkedHolding && (
          <div role="dialog" aria-modal="true" aria-label="Confirm sample use" onKeyDown={handleHoldingUseDialogKeyDown} className="fixed inset-x-4 top-4 bottom-nav-gap z-10 flex items-end justify-center rounded bg-black/50 p-3">
            <div className="w-full rounded bg-tea-elevated p-3">
              <p className="text-ui-16 text-tea-text">Record {sample.grams}g used from {linkedHolding.givenName || linkedHolding.productName}?</p>
              <p className="mt-1 text-ui-12 text-tea-text-sec">This is the only action here that changes Inventory stock.</p>
              <div className="mt-3 flex justify-between gap-3">
                <button ref={cancelHoldingUseRef} type="button" onClick={closeHoldingUseConfirmation} className="tap-target text-ui-12 text-tea-text-sec hover:text-tea-text" aria-label="Cancel sample use">Cancel</button>
                <button ref={confirmHoldingUseRef} type="button" disabled={usingHolding} onClick={confirmHoldingUse} className="tap-target rounded bg-tea-gold px-3 py-2 text-ui-12 text-tea-bg disabled:opacity-50">
                  {usingHolding ? 'Recording…' : `Confirm ${sample.grams}g sample use`}
                </button>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

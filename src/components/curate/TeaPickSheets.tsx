import React, { useEffect, useState } from 'react';
import { BottomSheet, SheetOption, SheetRow } from '../shared/BottomSheet';
import { useStepParam } from '../../hooks/useStepParam';
import { TEA_FORMS, TEA_TYPES } from '../../wisdom';
import { getTeaVividColor } from '../../designTokens';
import type { TeaCompassEntry, TeaForm, TeaType } from '../TeaCompass/types';
import { PLANT_KINDS, PLANT_KIND_WORDS, type FactSource } from '../../lib/curateStructuredFields';
// Fills the Wisdom data before this screen draws (wisdomData.ts).
import '../../wisdom/reference/wisdomDataEager';

/**
 * The fixed lists a tea's sorting words are picked from, one tap each: Type,
 * Form and Grade (Adrian, 2026-12-15: "I should click it and it should be easy
 * to select ... not places that I can just type a random thing that won't match
 * and cannot be sorted"). Type and Form come from the controlled words
 * (src/wisdom/vocabulary.ts); Grade from the Wisdom Base's grade pages for the
 * tea's type, so a new grade is a Wisdom page first. The plant (mother tree,
 * old tree, its age) and the place (a Wisdom area or region page) are picked
 * the same way, each marked the seller's word until checked (Adrian,
 * 2026-12-15: they "make the teas cost much more"). Every sheet is a step in
 * the address (`?pick=`), so Back closes it.
 */
export type TeaPick = 'type' | 'form' | 'grade' | 'plant' | 'place';

export function useTeaPick() {
  const [pick, setPick] = useStepParam('pick');
  return {
    pick: (pick ?? null) as TeaPick | null,
    open: (which: TeaPick) => setPick(which),
    close: () => setPick(null, { refine: true }), // history: refine
  };
}

export const TeaTypeDot: React.FC<{ type: string }> = ({ type }) =>
  <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: getTeaVividColor(type) }} />;

type GradePage = { id: string; label: string; nativeName?: string };
type PlacePage = { id: string; label: string; nativeName?: string; parentLabel?: string };

/** The places a tea can come from: the Wisdom Base's area and region pages. */
function usePlaceChoices(enabled: boolean) {
  const [choices, setChoices] = useState<PlacePage[] | null>(null);
  useEffect(() => {
    if (!enabled || choices) return;
    let current = true;
    void import('../../wisdom/reference/generatedPages').then(({ GENERATED_TEA_REFERENCE_PAGES }) => {
      if (!current) return;
      const pages = GENERATED_TEA_REFERENCE_PAGES as readonly { id: string; kind: string; label: string; nativeName?: string; parentId?: string }[];
      const label = new Map(pages.map(page => [page.id, page.label]));
      setChoices(pages.filter(page => page.kind === 'tea_area' || page.kind === 'major_region')
        .map(page => ({ id: page.id, label: page.label, nativeName: page.nativeName, parentLabel: page.parentId ? label.get(page.parentId) : undefined }))
        .sort((a, b) => a.label.localeCompare(b.label)));
    }).catch(() => { if (current) setChoices([]); });
    return () => { current = false; };
  }, [enabled, choices]);
  return choices;
}

/** The place's words, for a page id (loaded with the pages). */
export function usePlaceLabel(id: string | null | undefined) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    if (!id) { setLabel(null); return; }
    let current = true;
    void import('../../wisdom/reference/generatedPages').then(({ GENERATED_TEA_REFERENCE_PAGES: pages }) => {
      if (current) setLabel(pages.find(page => page.id === id)?.label ?? id);
    }).catch(() => { if (current) setLabel(id); });
    return () => { current = false; };
  }, [id]);
  return label;
}

/** The plant in words: "Mother tree · about 300 years". */
export function plantWords(entry: Pick<TeaCompassEntry, 'plantKind' | 'plantAgeYears'>): string {
  return [entry.plantKind ? PLANT_KIND_WORDS[entry.plantKind] : null, entry.plantAgeYears ? `about ${entry.plantAgeYears.toLocaleString()} years` : null]
    .filter(Boolean).join(' · ');
}

/** One switch: a fact is the seller's word unless checked, which goes without saying (Adrian, 2026-12-15). */
const SourceToggle: React.FC<{ value: FactSource | null | undefined; label: string; onChange: (value: FactSource) => void }> = ({ value, label, onChange }) => {
  const checked = value === 'checked';
  return <button type="button" role="switch" aria-checked={checked} title={label} className="btn-quiet btn-sm tap-target"
    onClick={() => onChange(checked ? 'seller' : 'checked')}>{checked ? 'Checked ✓' : 'Mark as checked'}</button>;
};

/** The grade pages for a type, loaded when the sheet first opens (the pages are large). */
function useGradeChoices(type: string | undefined, enabled: boolean) {
  const [choices, setChoices] = useState<GradePage[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    void import('../../wisdom/reference/teaPlacement').then(({ gradeChoices }) =>
      import('../../wisdom/reference/generatedPages').then(({ GENERATED_TEA_REFERENCE_PAGES }) => {
        if (current) setChoices(gradeChoices(type, GENERATED_TEA_REFERENCE_PAGES));
      })).catch(() => { if (current) setChoices([]); });
    return () => { current = false; };
  }, [type, enabled]);
  return choices;
}

export const TeaPickSheets: React.FC<{
  entry: TeaCompassEntry;
  savePatch: (patch: Partial<TeaCompassEntry>) => Promise<void>;
  /** The written Wisdom page for a place id: the place sheet opens it. */
  pageHref?: (id: string) => string | undefined;
}> = ({ entry, savePatch, pageHref }) => {
  const { pick, close } = useTeaPick();
  const placeLabel = usePlaceLabel(entry.placeMountain);
  const placeHref = entry.placeMountain ? pageHref?.(entry.placeMountain) : undefined;
  const grades = useGradeChoices(entry.type, pick === 'grade');
  const places = usePlaceChoices(pick === 'place');
  const save = (patch: Partial<TeaCompassEntry>) => { void savePatch(patch).catch(() => {}); };
  const choose = (patch: Partial<TeaCompassEntry>) => { close(); void savePatch(patch).catch(() => {}); };
  const grade = entry.grade?.trim() || '';
  const gradeListed = !grade || !!grades?.some(page => page.label === grade);
  return <>
    <BottomSheet open={pick === 'type'} onOpenChange={open => { if (!open) close(); }} title="Type">
      <div className="px-2 pb-2">
        {TEA_TYPES.map(type => <SheetOption key={type} label={type} leading={<TeaTypeDot type={type} />} selected={entry.type === type}
          onSelect={() => choose({ type: type as TeaType })} />)}
      </div>
    </BottomSheet>
    <BottomSheet open={pick === 'form'} onOpenChange={open => { if (!open) close(); }} title="Form">
      <div className="px-2 pb-2">
        {TEA_FORMS.map(form => <SheetOption key={form} label={form} selected={entry.form === form}
          onSelect={() => choose({ form: entry.form === form ? undefined : form as TeaForm })} />)}
      </div>
    </BottomSheet>
    <BottomSheet open={pick === 'grade'} onOpenChange={open => { if (!open) close(); }} title="Grade">
      <div className="px-2 pb-2">
        {!grades && <p className="px-3 py-3 text-ui-14 text-tea-text-sec" role="status">Loading…</p>}
        {grades && !gradeListed && <SheetOption label={grade} hint="Not a grade in the Wisdom Base" selected onSelect={close} />}
        {grades?.map(page => <SheetOption key={page.id} label={page.label} hint={page.nativeName} selected={grade === page.label}
          onSelect={() => choose({ grade: grade === page.label ? null : page.label })} />)}
        {grades && grade && <SheetOption label="No grade" onSelect={() => choose({ grade: null })} />}
      </div>
    </BottomSheet>
    <BottomSheet open={pick === 'plant'} onOpenChange={open => { if (!open) close(); }} title="Plant">
      <div className="space-y-3 px-2 pb-2">
        <div>
          {PLANT_KINDS.map(kind => <SheetOption key={kind} label={PLANT_KIND_WORDS[kind]} selected={entry.plantKind === kind}
            onSelect={() => save(entry.plantKind === kind ? { plantKind: null, plantKindSource: null } : { plantKind: kind, plantKindSource: entry.plantKindSource ?? 'seller' })} />)}
        </div>
        <label className="flex items-center justify-between gap-3 px-3">
          <span className="text-ui-14 text-tea-text">Age of the plant, years</span>
          <span className="w-24 shrink-0"><input key={`${entry.id}:${entry.plantAgeYears ?? ''}`} type="number" inputMode="numeric" min={1} step={1} defaultValue={entry.plantAgeYears ?? ''}
            className="input-field w-full px-3 py-2 text-right text-ui-16" aria-label="Age of the plant in years"
            onBlur={event => {
              const raw = event.target.value.trim();
              const years = raw ? Math.round(Number(raw)) : null;
              if (years !== null && (!Number.isFinite(years) || years <= 0)) return;
              if (years !== (entry.plantAgeYears ?? null)) save({ plantAgeYears: years, plantAgeSource: years ? entry.plantAgeSource ?? 'seller' : null });
            }} /></span>
        </label>
        {(entry.plantKind || entry.plantAgeYears) && <div className="px-3">
          <SourceToggle label="Checked" value={entry.plantKindSource ?? entry.plantAgeSource}
            onChange={source => save({ ...(entry.plantKind ? { plantKindSource: source } : {}), ...(entry.plantAgeYears ? { plantAgeSource: source } : {}) })} />
        </div>}
      </div>
    </BottomSheet>
    <BottomSheet open={pick === 'place'} onOpenChange={open => { if (!open) close(); }} title="Mountain or area">
      <div className="space-y-1 px-2 pb-2">
        {placeHref && <div className="px-1"><SheetRow label={`Read about ${placeLabel ?? 'this place'}`} to={placeHref} /></div>}
        {entry.placeMountain && <div className="px-3 pb-2">
          <SourceToggle label="Checked" value={entry.placeMountainSource} onChange={source => save({ placeMountainSource: source })} />
        </div>}
        {!places && <p className="px-3 py-3 text-ui-14 text-tea-text-sec" role="status">Loading…</p>}
        {places?.map(page => <SheetOption key={page.id} label={page.label} hint={[page.nativeName, page.parentLabel].filter(Boolean).join(' · ') || undefined}
          selected={entry.placeMountain === page.id}
          onSelect={() => choose(entry.placeMountain === page.id ? { placeMountain: null, placeMountainSource: null } : { placeMountain: page.id, placeMountainSource: entry.placeMountainSource ?? 'seller' })} />)}
      </div>
    </BottomSheet>
  </>;
};

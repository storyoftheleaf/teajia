import React, { useEffect, useState } from 'react';
import { BottomSheet, SheetOption } from '../shared/BottomSheet';
import { useStepParam } from '../../hooks/useStepParam';
import { TEA_FORMS, TEA_TYPES } from '../../wisdom';
import { getTeaVividColor } from '../../designTokens';
import type { TeaCompassEntry, TeaForm, TeaType } from '../TeaCompass/types';

/**
 * The fixed lists a tea's sorting words are picked from, one tap each: Type,
 * Form and Grade (Adrian, 2026-12-15: "I should click it and it should be easy
 * to select ... not places that I can just type a random thing that won't match
 * and cannot be sorted"). Type and Form come from the controlled words
 * (src/wisdom/vocabulary.ts); Grade from the Wisdom Base's grade pages for the
 * tea's type, so a new grade is a Wisdom page first. Every sheet is a step in
 * the address (`?pick=`), so Back closes it.
 */
export type TeaPick = 'type' | 'form' | 'grade';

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
}> = ({ entry, savePatch }) => {
  const { pick, close } = useTeaPick();
  const grades = useGradeChoices(entry.type, pick === 'grade');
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
  </>;
};

import React from 'react';
import { ChevronDown, Pencil } from 'lucide-react';
import { BottomSheet, SheetOption } from '../shared/BottomSheet';
import { Button } from '../shared/Button';
import { LabelStockFilter } from '../shop/alcove/AlcoveIdentityHeader';
import { WhoseTeaButton } from './WhoseTeaButton';
import { useStepParam } from '../../hooks/useStepParam';
import { TEA_TYPES } from '../../wisdom';
import { getTeaVividColor } from '../../designTokens';
import { LibraryGivenName } from '../TeaCompass/LibraryGivenName';
import { LibraryInlineValue } from '../TeaCompass/LibraryInlineValue';
import { libraryIdentity, libraryInlinePatch, type LibraryInlineField } from '../TeaCompass/libraryCardWorkflow';
import type { TeaCompassEntry, TeaType } from '../TeaCompass/types';

const cue = <Pencil size={11} strokeWidth={1.5} aria-hidden="true" className="tea-record-plate__cue" />;
const Dot: React.FC<{ type: string }> = ({ type }) =>
  <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: getTeaVividColor(type) }} />;

/**
 * The top of Tea details (Adrian, 2026-12-15: "I like the boxes of B, but I
 * like the frame and nameplate of C for the words ... The words don't have to
 * be as big"). The shop's label plate carries the three names, each one tap to
 * change: the English title, the pinyin as the label reads, and the
 * characters. Under it, boxes for what is chosen or typed: the vendor by face,
 * the type from the list, the year and the grade. Every one saves to the tea.
 */
export const TeaRecordTop: React.FC<{
  entry: TeaCompassEntry;
  savePatch: (patch: Partial<TeaCompassEntry>) => Promise<void>;
  saveGivenName: (value: string) => Promise<void>;
  vendor?: { id?: string | null; name: string } | null;
  code?: string | null;
  /** The tag and share buttons, beside the plate. */
  aside?: React.ReactNode;
}> = ({ entry, savePatch, saveGivenName, vendor, code, aside }) => {
  const [pick, setPick] = useStepParam('pick');
  const identity = libraryIdentity(entry);
  const saveField = (field: LibraryInlineField) => (value: string) => savePatch(libraryInlinePatch(entry, field, value));
  const isTeaware = entry.category === 'teaware';
  return (
    <div className="tea-record-top" data-testid="tea-record-top">
      <div className="flex items-start gap-2">
        <div className="label-plate tea-record-plate min-w-0 flex-1" data-testid="tea-record-plate">
          <LabelStockFilter />
          <span aria-hidden="true" className="label-plate__stock" />
          <span aria-hidden="true" className="label-plate__veil" />
          <LibraryGivenName entry={entry} emptyLabel="Add a name" onSave={saveGivenName} cue={cue}
            className="tea-record-plate__title plate-ink font-display" />
          <LibraryInlineValue value={identity.name} display={identity.name || 'Add the pinyin'} label="Pinyin name" cue={cue}
            className="tea-record-plate__pinyin plate-ink-body font-display italic" onSave={saveField('name')} />
          <LibraryInlineValue value={entry.chineseName ?? ''} display={entry.chineseName?.trim() || 'Add 中文'} label="Chinese name" cue={cue}
            className="tea-record-plate__han plate-ink-han font-calligraphy" onSave={value => savePatch({ chineseName: value.trim() })} />
        </div>
        {aside && <div className="flex shrink-0 flex-col">{aside}</div>}
      </div>
      <div className="tea-record-fields">
        <WhoseTeaButton look="field" current={vendor} code={code}
          onPick={picked => savePatch({ vendorId: picked.id, vendorName: picked.name })} />
        <div className="tea-record-fields__row">
          {!isTeaware && (
            <Button type="button" variant="field" className="tea-record-field" onClick={() => setPick('type')}
              aria-haspopup="dialog" aria-label={entry.type ? `Type: ${entry.type}. Change` : 'Choose the type'} data-testid="tea-record-type">
              <span className="min-w-0 flex-1 text-left">
                <span className="tea-record-field__label">Type</span>
                <span className="tea-record-field__value">
                  {entry.type ? <span className="inline-flex items-center gap-1.5"><Dot type={entry.type} />{entry.type}</span> : <span className="text-tea-gold-lt">Choose</span>}
                </span>
              </span>
              <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-tea-text-sec" />
            </Button>
          )}
          <div className="tea-record-field tea-record-field--typed">
            <span className="tea-record-field__label">Year</span>
            <LibraryInlineValue value={identity.year} display={identity.year || 'Add'} label="Year" numeric cue={cue}
              className="tea-record-field__value" onSave={saveField('year')} />
          </div>
          {!isTeaware && (
            <div className="tea-record-field tea-record-field--typed">
              <span className="tea-record-field__label">Grade</span>
              <LibraryInlineValue value={entry.grade ?? ''} display={entry.grade?.trim() || 'Add'} label="Grade" cue={cue}
                className="tea-record-field__value" onSave={value => savePatch({ grade: value.trim() || null })} />
            </div>
          )}
        </div>
      </div>
      <BottomSheet open={pick === 'type'} onOpenChange={open => { if (!open) setPick(null); }} title="Type">
        <div className="px-2 pb-2">
          {TEA_TYPES.map(type => (
            <SheetOption key={type} label={type} leading={<Dot type={type} />} selected={entry.type === type}
              onSelect={() => {
                setPick(null, { refine: true }); // history: refine
                void savePatch({ type: type as TeaType }).catch(() => {});
              }} />
          ))}
        </div>
      </BottomSheet>
    </div>
  );
};

import React from 'react';
import { ChevronDown, Pencil } from 'lucide-react';
import { Button } from '../shared/Button';
import { LabelStockFilter } from '../shared/LabelStockFilter';
import { WhoseTeaButton } from './WhoseTeaButton';
import { TeaPickSheets, TeaTypeDot as Dot, plantWords, usePlaceLabel, useTeaPick } from './TeaPickSheets';
import { LibraryGivenName } from '../TeaCompass/LibraryGivenName';
import { LibraryInlineValue } from '../TeaCompass/LibraryInlineValue';
import { libraryIdentity, libraryInlinePatch, type LibraryInlineField } from '../TeaCompass/libraryCardWorkflow';
import { Figures, TeaSheetWord } from './TeaSheetCard';
import type { TeaCompassEntry } from '../TeaCompass/types';

const cue = <Pencil size={11} strokeWidth={1.5} aria-hidden="true" className="tea-record-plate__cue" />;

/**
 * The top of Tea details (Adrian, 2026-12-15: "I like the boxes of B, but I
 * like the frame and nameplate of C for the words ... The words don't have to
 * be as big"). The shop's label plate carries the three names, each one tap to
 * change: the English title, the pinyin as the label reads, and the
 * characters. Under it, boxes: the vendor by face, the type and the grade picked
 * from fixed lists (TeaPickSheets), and the tea's year. Every one saves to the tea.
 *
 * `look="card"` is the first card of the Tea details sheet (Adrian,
 * 2026-12-15, look 2 with the feeling of 3): no plate, the tea's name, the
 * name he gives it and the Chinese name, and Type, Year and Grade as one line of tappable words.
 * The vendor, plant and mountain then read as sentences further down.
 */
export const TeaRecordTop: React.FC<{
  entry: TeaCompassEntry;
  savePatch: (patch: Partial<TeaCompassEntry>) => Promise<void>;
  saveGivenName: (value: string) => Promise<void>;
  vendor?: { id?: string | null; name: string } | null;
  code?: string | null;
  /** The tag and share buttons, beside the plate. */
  aside?: React.ReactNode;
  look?: 'boxes' | 'card';
  /** The written Wisdom page for a place id, offered in the place sheet. */
  pageHref?: (id: string) => string | undefined;
  /** `card` only: the type · year · grade line under the names (off where the sheet's Tea leaf carries them). */
  meta?: boolean;
}> = ({ entry, savePatch, saveGivenName, vendor, code, aside, look = 'boxes', pageHref, meta = true }) => {
  const pick = useTeaPick();
  const identity = libraryIdentity(entry);
  const saveField = (field: LibraryInlineField) => (value: string) => savePatch(libraryInlinePatch(entry, field, value));
  const isTeaware = entry.category === 'teaware';
  const placeLabel = usePlaceLabel(entry.placeMountain);
  const plant = plantWords(entry);
  // A fact is the seller's word unless marked checked (Adrian, 2026-12-15: "it's assumed that it's coming from the seller").
  const said = (source: string | null | undefined, has: boolean) => has && source === 'checked'
    ? <span className="tea-record-field__said"> · checked</span> : null;
  if (look === 'card') return (
    <div className="tea-record-top tea-record-top--card" data-testid="tea-record-top">
      <div className="tea-sheet-names">
        {/* Three names and nothing more (Adrian, 2026-12-15): the tea's name, the
            name he gives it, the Chinese name; the two names at one size. */}
        <LibraryInlineValue value={identity.name} display={identity.name || 'Add the name'} label="Name"
          className="tea-sheet-names__title" onSave={saveField('name')} />
        <LibraryGivenName entry={entry} emptyLabel="Give it a name" onSave={saveGivenName} className="tea-sheet-names__given" />
        <LibraryInlineValue value={entry.chineseName ?? ''} display={entry.chineseName?.trim() || 'Add 中文'} label="Chinese name"
          className="tea-sheet-names__han" onSave={value => savePatch({ chineseName: value.trim() })} />
      </div>
      {meta && <p className="tea-sheet-meta">
        {!isTeaware && <>
          {entry.type && <Dot type={entry.type} />}
          <TeaSheetWord empty="Add type" onSelect={() => pick.open('type')} testId="tea-record-type"
            ariaLabel={entry.type ? `Type: ${entry.type}. Change` : 'Choose the type'}>{entry.type}</TeaSheetWord>
          <span className="tea-sheet-meta__sep" aria-hidden="true">·</span>
        </>}
        <LibraryInlineValue value={identity.year} display={identity.year ? <Figures>{identity.year}</Figures> : 'Add year'} label="Year" numeric
          className={`tea-sheet-meta__year${identity.year ? '' : ' tea-sheet-meta__year--add'}`} onSave={saveField('year')} />
        {!isTeaware && <>
          <span className="tea-sheet-meta__sep" aria-hidden="true">·</span>
          <TeaSheetWord empty="Add grade" onSelect={() => pick.open('grade')} testId="tea-record-grade"
            ariaLabel={entry.grade?.trim() ? `Grade: ${entry.grade.trim()}. Change` : 'Choose the grade'}>{entry.grade?.trim()}</TeaSheetWord>
        </>}
      </p>}
      <TeaPickSheets entry={entry} savePatch={savePatch} pageHref={pageHref} />
    </div>
  );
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
        <WhoseTeaButton look="field" current={vendor} code={code} list={isTeaware ? 'teaware' : 'tea'}
          onPick={picked => savePatch({ vendorId: picked.id, vendorName: picked.name })} />
        <div className="tea-record-fields__row">
          {!isTeaware && (
            <Button type="button" variant="field" className="tea-record-field" onClick={() => pick.open('type')}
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
            <Button type="button" variant="field" className="tea-record-field" onClick={() => pick.open('grade')}
              aria-haspopup="dialog" aria-label={entry.grade?.trim() ? `Grade: ${entry.grade.trim()}. Change` : 'Choose the grade'} data-testid="tea-record-grade">
              <span className="min-w-0 flex-1 text-left">
                <span className="tea-record-field__label">Grade</span>
                <span className="tea-record-field__value">{entry.grade?.trim() || <span className="text-tea-gold-lt">Choose</span>}</span>
              </span>
              <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-tea-text-sec" />
            </Button>
          )}
        </div>
        {!isTeaware && <div className="tea-record-fields__row tea-record-fields__row--two">
          <Button type="button" variant="field" className="tea-record-field" onClick={() => pick.open('plant')}
            aria-haspopup="dialog" aria-label={plant ? `Plant: ${plant}. Change` : 'Choose the plant'} data-testid="tea-record-plant">
            <span className="min-w-0 flex-1 text-left">
              <span className="tea-record-field__label">Plant{said(entry.plantKindSource ?? entry.plantAgeSource, !!plant)}</span>
              <span className="tea-record-field__value">{plant || <span className="text-tea-gold-lt">Choose</span>}</span>
            </span>
            <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-tea-text-sec" />
          </Button>
          <Button type="button" variant="field" className="tea-record-field" onClick={() => pick.open('place')}
            aria-haspopup="dialog" aria-label={placeLabel ? `Mountain: ${placeLabel}. Change` : 'Choose the mountain or area'} data-testid="tea-record-place">
            <span className="min-w-0 flex-1 text-left">
              <span className="tea-record-field__label">Mountain{said(entry.placeMountainSource, !!entry.placeMountain)}</span>
              <span className="tea-record-field__value">{placeLabel || <span className="text-tea-gold-lt">Choose</span>}</span>
            </span>
            <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-tea-text-sec" />
          </Button>
        </div>}
      </div>
      <TeaPickSheets entry={entry} savePatch={savePatch} />
    </div>
  );
};

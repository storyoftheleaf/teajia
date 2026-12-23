import { useEffect, useMemo } from 'react';
import { Camera } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { onRecordRequest, recordRequested } from '../../../../components/curate/recordOnOpen';
import { Button } from '../../../../components/shared/Button';
import { TeaCup } from '../../../../components/TeaCupIcon';
import { TeaNotes } from '../../../../components/tea/TeaNotes';
import { tastingRecap } from '../../../../components/tasting/tastingRecap';
import { tastingNoteText } from '../../../../components/tasting/tastingNoteText';
import { useJournalHydration } from '../../../../hooks/useJournalHydration';
import { useAppStore } from '../../../../lib/store';
import { noteDay } from '../../../../lib/teaNotes';
import type { TastingData } from '../../../../types';
import type { Product } from '../../../types';
import { useTeaSource } from './StockTeaSource';

/** A mic tapped on a tea's card or menu opens that tea on this side, where its recorder is. */
export function useTalkOpensYours(teaId: string, setSide: (side: string, options: { refine: boolean }) => void) {
  useEffect(() => {
    // history: refine (the tap that opened the tea is the step)
    const show = () => { if (recordRequested(teaId)) setSide('yours', { refine: true }); };
    show();
    return onRecordRequest(show);
  }, [teaId, setSide]);
}

const SIDE_WORDS = { quick: 'Quick', deep: 'Deep', yours: 'Yours' } as const;

/** The sides of an opened tea, one switch for the side bar and the phone sheet. Quick is the address with no side. */
export function TeaSideSwitch({ sides, side, onSide, label, className }: {
  sides: ReadonlyArray<keyof typeof SIDE_WORDS>;
  side: string;
  onSide: (side: string | null) => void;
  label: string;
  className: string;
}) {
  const open = sides.find(item => item === side) ?? 'quick';
  return <div role="group" aria-label={label} className={className}>
    {sides.map(item => <Button key={item} variant="plain" type="button" className="tap-target" aria-pressed={open === item} onClick={() => onSide(item === 'quick' ? null : item)}>{SIDE_WORDS[item]}</Button>)}
  </div>;
}

type Tasted = { id: string; at: string; undated?: boolean; data: TastingData; words?: string; open?: () => void };

/** What a person puts into a tea by hand: talk, type, taste, a photo, then all
 *  of it as one list by day, notes and tastings together. */
export function StockTeaYours({ tea, onTaste, onPhoto }: {
  tea: Product;
  onTaste?: (tea: Product) => void;
  onPhoto?: (tea: Product) => void;
}) {
  const navigate = useNavigate();
  useJournalHydration(); // your tastings may have been made on another device
  const journal = useAppStore(state => state.tastingJournal.find(entry => !entry.archived && entry.productId === tea.id && (entry.accountId == null || entry.accountId === state.activeAccountId)));
  const { entry } = useTeaSource(tea);
  const tastings = useMemo(() => {
    const open = () => navigate(`/account/journal?tea=${encodeURIComponent(tea.id)}`);
    const all: Tasted[] = [
      ...(journal?.tastings ?? []).map((sitting, index, list) => ({ id: sitting.id, at: sitting.createdAt, data: sitting.tasting, words: index === list.length - 1 ? journal?.note.personalNote : undefined, open })),
      ...(entry?.tastingHistory ?? []).map((sitting, index) => ({ id: sitting.id ?? `earlier-${index}`, at: sitting.date, data: sitting.data, words: sitting.note })),
    ];
    // An old record can hold a tasting with no day of its own.
    if (entry?.tasting && !entry.tastingHistory?.length && !journal) all.push({ id: 'undated', at: entry.createdAt, undated: true, data: entry.tasting });
    return all.map(({ id, at, undated, data, words, open }) => {
      const score = data.quality ?? data.rating;
      const terms = tastingRecap(data).flatMap(group => group.words.map(word => word.label)).slice(0, 6).join(', ');
      const said = words || tastingNoteText(data);
      return { id, at, row: <>
        <span className="tea-said__meta"><span>{undated ? '' : noteDay(at)}</span><span className="tea-said__tasted"><TeaCup size={13} aria-hidden="true" />{score == null ? 'Tasted' : `Tasted, ${score}/10`}</span></span>
        {said ? <p className="tea-said__words">{said}</p> : null}
        {terms ? <p className="tea-said__terms">{terms}</p> : null}
        {open ? <Button variant="plain" type="button" className="tea-said__open tap-target" onClick={open}>Open the tasting</Button> : null}
      </> };
    });
  }, [journal, entry, navigate, tea.id]);
  return <TeaNotes productId={tea.id} shown={6} tastings={tastings} tools={<div className="stock-tea-rail-acts">
    {onTaste && tea.type !== 'Teaware' ? <Button variant="plain" type="button" className="stock-tea-rail-act" onClick={() => onTaste(tea)}><TeaCup size={18} aria-hidden="true" /><span>Taste</span></Button> : null}
    {onPhoto ? <Button variant="plain" type="button" className="stock-tea-rail-act" onClick={() => onPhoto(tea)}><Camera size={18} aria-hidden="true" /><span>Photo</span></Button> : null}
  </div>} />;
}

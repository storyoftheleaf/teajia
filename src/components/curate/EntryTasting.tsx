import type { ComponentProps } from 'react';
import { saveCurateTasting } from '../../lib/curateTastingSave';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { TastingSession } from '../tasting/TastingSession';
import { pairAnswerOf, pairPatch } from './DecisionControl';
import { saveCompassEntry } from './saveCompassEntry';
import { TastingEndQuestion } from './TastingEndQuestion';

type Session = ComponentProps<typeof TastingSession>;

/** The tasting of one Library tea: it saves to the tea's own record and, with
 *  `pairLook`, ends by asking "Do you want it?". One tap answers, then on to the
 *  next tea of the run or back. Used by the Library and Stock's "Needs you". */
export function EntryTasting({ entry, onClose, sequence, closeRequest, pairLook }: {
  entry: TeaCompassEntry;
  onClose: () => void;
  sequence?: Session['sequence'];
  closeRequest?: number;
  pairLook?: 1 | 2 | 3;
}) {
  const leave = () => {
    if (sequence && sequence.index < sequence.count - 1) sequence.onSelect(sequence.index + 1); else onClose();
  };
  return <TastingSession
    item={{ id: entry.id, name: entry.name, type: entry.type, image: entry.photos?.[0], sourceType: 'compass', compassEntryId: entry.id }}
    initialData={entry.tasting ?? entry.tastingHistory?.at(-1)?.data}
    onClose={onClose}
    sequence={sequence}
    onAfterSave={(data, verdict, _wouldBuy, record) => saveCurateTasting(entry.id, data, verdict, { record })}
    closeRequest={closeRequest}
    endQuestion={pairLook ? ({ wantToPurchase }) => <TastingEndQuestion look={pairLook} wantToPurchase={wantToPurchase} current={pairAnswerOf(entry)} onNotYet={leave}
      onAnswer={async answer => { await saveCompassEntry(entry.id, pairPatch(useTeaCompassStore.getState().getEntry(entry.id) ?? entry, answer)); leave(); }} /> : undefined}
  />;
}

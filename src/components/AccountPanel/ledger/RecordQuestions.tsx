// Small questions about the shop's records that only its owner can answer,
// each answered in place (Adrian, 2026-12-24: "There should be a spot inside
// of the your table that has me handle these rather than here"). An agent asks
// them (worker/src/mcpTools/recordQuestionTools.ts) and acts on the answer.
import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useStepParam } from '../../../hooks/useStepParam';
import { MY_NEEDS_YOU_KEY } from '../../../lib/myNeedsYouTypes';
import { answerRecordQuestion } from '../../../lib/myNeedsYouApi';
import type { RecordQuestion } from '../../../lib/recordQuestionTypes';
import { LedgerAsk, LedgerTile } from './ledgerParts';

function AnswerForm({ asked, onSaved }: { asked: RecordQuestion; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [own, setOwn] = React.useState('');
  const save = useMutation({
    mutationFn: (answer: string) => answerRecordQuestion(asked.id, answer),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: MY_NEEDS_YOU_KEY }); onSaved(); },
  });
  const written = own.trim();
  return (
    <form className="mt-2.5 border-t border-tea-border pt-3" onSubmit={event => { event.preventDefault(); if (written) save.mutate(written); }}>
      <p className="m-0 font-body text-ui-16 leading-snug text-tea-text">{asked.question}</p>
      {asked.why && <p className="m-0 mt-1 font-body text-ui-14 leading-snug text-tea-text-sec">{asked.why}</p>}
      {asked.options.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {asked.options.map(option => (
            <button key={option} type="button" disabled={save.isPending} onClick={() => save.mutate(option)}
              aria-pressed={option === asked.answer} className="btn-secondary btn-words">{option}</button>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2">
        <input value={own} onChange={event => setOwn(event.target.value)} maxLength={500}
          aria-label={`Your own answer: ${asked.about}`} placeholder={asked.options.length > 0 ? 'Or say it your way' : 'Your answer'}
          className="input-field h-9 min-w-0 flex-1 px-2.5 font-body text-ui-16" />
        <button type="submit" disabled={!written || save.isPending} className="btn-primary shrink-0">Save</button>
      </div>
      {save.isError && <p role="alert" className="m-0 mt-2 font-sans text-ui-12 text-tea-text">That did not save. Try again.</p>}
    </form>
  );
}

/** One question: what it is about, the question under it, and Answer opening its answers below. */
export function RecordQuestionAsk({ asked }: { asked: RecordQuestion }) {
  // Which question is open is a step, so Back closes it.
  const [openId, setOpenId] = useStepParam('question');
  const open = openId === asked.id;
  const label = open ? 'Close' : asked.answer ? 'Change' : 'Answer';
  return (
    <LedgerAsk
      testId="ledger-ask-question"
      tile={<LedgerTile photo={asked.photo} mark={['?']} />}
      title={asked.about}
      meta={asked.answer ? `You said: ${asked.answer}` : open ? null : asked.question}
      actions={[{ label, onClick: () => setOpenId(open ? null : asked.id), primary: label === 'Answer' }]}
      below={open ? <AnswerForm asked={asked} onSaved={() => setOpenId(null)} /> : null}
    />
  );
}

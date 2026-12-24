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

const revealAnswer = (form: HTMLFormElement | null) => form?.scrollIntoView({ block: 'nearest' });

function AnswerForm({ asked, open, onSaved }: { asked: RecordQuestion; open: boolean; onSaved: () => void }) {
  const queryClient = useQueryClient();
  // An untouched custom answer follows the saved words. An explicit empty
  // draft stays empty, even if the question refreshes while it is being edited.
  const [draft, setDraft] = React.useState<string | null>(null);
  const save = useMutation({
    mutationFn: ({ answer }: { answer: string; draft: string | null }) => answerRecordQuestion(asked.id, answer),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_NEEDS_YOU_KEY }),
  });
  // A late response must not close another question or erase a newer edit.
  React.useEffect(() => {
    if (!save.isSuccess) return;
    save.reset();
    if (draft !== save.variables.draft) return;
    setDraft(null);
    if (open) onSaved();
  }, [save, draft, open, onSaved]);

  // Keep this question's draft and any retry available across Back and switching rows.
  if (!open) return null;
  const submit = (answer: string) => {
    if (answer && !save.isPending) save.mutate({ answer, draft });
  };
  const own = draft ?? (asked.answer && !asked.options.includes(asked.answer) ? asked.answer : '');
  const written = own.trim() === asked.answer ? '' : own.trim();
  return (
    <form ref={revealAnswer} className="break-words pb-4 pt-1" onSubmit={event => { event.preventDefault(); submit(written); }}>
      <p className="m-0 font-body text-ui-16 leading-snug text-tea-text">{asked.question}</p>
      {asked.why && <p className="m-0 mt-1 font-body text-ui-14 leading-snug text-tea-text-sec">{asked.why}</p>}
      {asked.options.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {asked.options.map(option => (
            <button key={option} type="button" disabled={save.isPending} onClick={() => submit(option)}
              aria-pressed={option === asked.answer} className="btn-secondary btn-words h-auto max-w-full whitespace-normal text-balance leading-tight [overflow-wrap:anywhere]">{option}</button>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2">
        <textarea rows={1} value={own} onChange={event => setDraft(event.target.value)} maxLength={500}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
          aria-label={`Your own answer: ${asked.about}`} placeholder={asked.options.length > 0 ? 'Or say it your way' : 'Your answer'}
          className="input-field min-h-9 max-h-32 min-w-0 flex-1 resize-none px-2.5 py-2 font-body text-ui-16 leading-snug [field-sizing:content]" />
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
      wrapTitle={open}
      meta={asked.answer ? `You said: ${asked.answer}` : open ? null : asked.question}
      onOpen={() => setOpenId(open ? null : asked.id)}
      open={open}
      actions={[{ label, onClick: () => setOpenId(open ? null : asked.id), primary: label === 'Answer' }]}
      below={<AnswerForm asked={asked} open={open} onSaved={() => setOpenId(null)} />}
    />
  );
}

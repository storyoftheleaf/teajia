import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { Button } from '../../../components/shared/Button';
import { yourWordsApi } from '../../../lib/yourWordsApi';
import { noteDay } from '../../../lib/teaNotes';
import type { TeaWords, WordsAnswer, WordsAsk } from '../../../lib/yourWords';

const line = (name: string, at: string | null) => [name, at && noteDay(at)].filter(Boolean).join(' · ');

/** Ask your words: the answer comes with your exact lines, each leading to its tea. */
export function AskWords({ tea, onOpen, focus }: { tea: TeaWords | undefined; onOpen: (tea: string, pieceId: string) => void; focus?: boolean }) {
  const [text, setText] = useState('');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState<(WordsAnswer & { draft: boolean }) | null>(null);
  const [state, setState] = useState<'' | 'reading' | 'failed'>('');
  const [copied, setCopied] = useState(false);
  const turn = useRef(0);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (focus) field.current?.focus(); }, [focus]);

  const ask = async (words: string, request: WordsAsk) => {
    const mine = ++turn.current;
    setAsked(words); setAnswer(null); setState('reading'); setCopied(false);
    try {
      const found = await yourWordsApi.ask(request);
      if (mine === turn.current) { setAnswer({ ...found, draft: request.kind === 'write' }); setState(''); }
    } catch { if (mine === turn.current) setState('failed'); }
  };
  const send = () => { const question = text.trim(); if (!tea || !question || state === 'reading') return; setText(''); void ask(question, { kind: 'ask', question, tea: tea.id }); };
  const copy = async () => { try { await navigator.clipboard.writeText(answer?.say ?? ''); setCopied(true); } catch { /* the words can still be selected */ } };

  return <section className="words-ask" aria-label="Ask your words">
    {!focus && <h2>Ask your words</h2>}
    <p className="your-words__count">{tea ? `Ask about ${tea.name}. Sends your prompt and eligible excerpts to Anthropic.` : 'Select a tea to ask about.'}</p>
    <div className="words-ask__talk" aria-live="polite">
      {asked && <p className="words-ask__asked">{asked}</p>}
      {state === 'reading' && <p className="words-ask__say">Reading your words…</p>}
      {state === 'failed' && <p className="words-ask__say">That did not come back. Ask again.</p>}
      {answer && <p className={answer.draft && answer.lines.length ? 'words-ask__draft' : 'words-ask__say'}>{answer.say}</p>}
      {answer?.draft && answer.lines.length > 0 && <Button variant="quiet" size="sm" type="button" className="tap-target self-start" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</Button>}
      {answer?.lines.map(found => <button type="button" key={JSON.stringify([found.pieceId, found.quote])} className="words-ask__line" onClick={() => onOpen(found.tea, found.pieceId)}>
        <q className="whitespace-pre-wrap">{found.quote}</q><span>{line(found.name, found.at)}</span>
      </button>)}
    </div>
    {tea && <div className="words-ask__chips">
      <button type="button" disabled={state === 'reading'} onClick={() => void ask(`Find the best lines about ${tea.name}`, { kind: 'best', tea: tea.id })}>Find the best lines</button>
      <button type="button" disabled={state === 'reading'} onClick={() => void ask(`Write ${tea.name} up`, { kind: 'write', tea: tea.id })}>Write this tea up</button>
    </div>}
    <form className="words-ask__box" onSubmit={event => { event.preventDefault(); send(); }}>
      <textarea ref={field} rows={1} aria-label="Ask about this tea" placeholder="Ask about this tea" disabled={!tea} value={text} onChange={event => setText(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); } }} />
      <button type="submit" className="tap-target" aria-label="Ask" disabled={!tea || !text.trim() || state === 'reading'}><ArrowUp size={18} aria-hidden="true" /></button>
    </form>
  </section>;
}

import { useState } from 'react';
import { NOTE_TOPICS } from '../../types/advise';
import { GOLD_TEXT_STYLE } from '../people/immersive';
import { PhoneNumberInput } from '../shared/PhoneNumberInput';
import type { InquiryNoteProps } from './InquiryForm';

// The note on the contact page, set as a letter in the page itself (Adrian,
// 2026-12-15: "Make it the multiple selections, but also make it look classy"):
// "Dear Teajia," then what it is about as words in a sentence, the chosen ones
// underlined in gold, the note on ruled lines, and who it is from.
// InquiryForm owns the draft and the sending.

const CAPS = 'font-sans text-ui-10 font-medium uppercase tracking-[0.24em]';
const LINE = 'block w-full min-h-tap rounded-none border-0 border-b border-tea-border bg-transparent px-0 py-2 font-body text-ui-17 text-tea-text outline-none transition-colors placeholder:italic placeholder:text-tea-text-dim focus:border-tea-gold';
const RULE_STEP = 36;
const RULED: React.CSSProperties = {
  lineHeight: `${RULE_STEP}px`,
  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${RULE_STEP - 1}px, var(--tea-border) ${RULE_STEP - 1}px, var(--tea-border) ${RULE_STEP}px)`,
  backgroundAttachment: 'local',
};

const inSentence = (topic: string) => topic.charAt(0).toLowerCase() + topic.slice(1);

export function InquiryNote({ data, set, toggleTopic, errors, submitting, failure }: InquiryNoteProps) {
  const [more, setMore] = useState(() => Boolean(data.whatsapp || data.location));
  const wrong = (text?: string) => text && <p role="alert" className="mt-1.5 font-body text-ui-13 italic text-tea-gold-lt">{text}</p>;
  return (
    <div>
      <p className="font-display text-ui-28 italic leading-none text-tea-text">Dear Teajia,</p>

      <div role="group" aria-label="What it is about" className="mt-4 flex flex-wrap items-center gap-x-2.5">
        <span className="font-body text-ui-17 italic text-tea-text-dim">I am writing about</span>
        {NOTE_TOPICS.map((topic, index) => {
          const on = data.interests.includes(topic);
          return (
            <button key={topic} type="button" data-note-topic aria-pressed={on} onClick={() => toggleTopic(topic)} className="inline-flex min-h-tap items-center font-display text-ui-22 leading-none">
              <span className={`border-b pb-1 transition-colors ${on ? 'border-tea-gold italic text-tea-text' : 'border-tea-border text-tea-text-dim'}`}>{inSentence(topic)}</span>
              {index < NOTE_TOPICS.length - 1 && <span aria-hidden="true" className="text-tea-text-dim">,</span>}
            </button>
          );
        })}
      </div>

      <textarea
        rows={5}
        aria-label="Your note"
        aria-invalid={Boolean(errors.vision)}
        value={data.vision}
        onChange={event => set({ vision: event.target.value })}
        className="mt-4 block w-full resize-none rounded-none border-0 bg-transparent p-0 font-body text-ui-17 text-tea-text outline-none"
        style={RULED}
      />
      {wrong(errors.vision)}

      <div className="mt-6 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        <div>
          <input aria-label="Your name" placeholder="Your name" type="text" autoComplete="name" aria-invalid={Boolean(errors.name)} value={data.name} onChange={event => set({ name: event.target.value })} className={LINE} />
          {wrong(errors.name)}
        </div>
        <div>
          <input aria-label="Email" placeholder="Email" type="email" inputMode="email" autoComplete="email" aria-invalid={Boolean(errors.email)} value={data.email} onChange={event => set({ email: event.target.value })} className={LINE} />
          {wrong(errors.email)}
        </div>
        {more && (
          <>
            <div className="pt-2">
              <PhoneNumberInput value={data.whatsapp} label="WhatsApp number" onChange={whole => set({ whatsapp: whole })} />
            </div>
            <input aria-label="City or country" placeholder="City or country" type="text" autoComplete="address-level2" value={data.location} onChange={event => set({ location: event.target.value })} className={LINE} />
          </>
        )}
      </div>

      {failure && <div className="mt-6">{failure}</div>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6">
        {more ? <span /> : (
          <button type="button" onClick={() => setMore(true)} className={`${CAPS} flex min-h-tap items-center text-tea-text-dim transition-colors hover:text-tea-gold-lt`}>
            Add WhatsApp or city
          </button>
        )}
        <button type="submit" disabled={submitting} className="ml-auto inline-flex min-h-tap items-center py-2 font-display text-ui-28 leading-none text-tea-readgold transition-colors hover:text-tea-gold-lt disabled:opacity-60">
          <span className="border-b pb-1.5" style={GOLD_TEXT_STYLE}>{submitting ? 'Sending' : failure ? 'Retry' : 'Send'}</span>
        </button>
      </div>
    </div>
  );
}

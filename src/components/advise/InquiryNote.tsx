import { useState } from 'react';
import { NOTE_TOPICS } from '../../types/advise';
import { GOLD_TEXT_STYLE, GroupHead } from '../people/immersive';
import { PhoneNumberInput } from '../shared/PhoneNumberInput';
import type { InquiryNoteProps } from './InquiryForm';

// The note on the contact page, drawn in the site's index manner (Adrian,
// 2026-12-15: "Make it the multiple selections, but also make it look classy"):
// what it is about as ruled Cormorant rows with a gold mark on the chosen ones,
// then the words, then who it is from. InquiryForm owns the draft and the sending.

const CAPS = 'font-sans text-ui-10 font-medium uppercase tracking-[0.24em]';
const LINE = 'block w-full min-h-tap rounded-none border-0 border-b border-tea-border bg-transparent px-0 py-2 font-body text-ui-17 text-tea-text outline-none transition-colors placeholder:text-tea-text-dim focus:border-tea-gold';

function Line({ label, error, ...input }: { label: string; error?: string } & React.ComponentPropsWithoutRef<'input'>) {
  return (
    <label className="mt-5 block">
      <span className={`${CAPS} text-tea-text-dim`}>{label}</span>
      <input className={LINE} aria-invalid={Boolean(error)} {...input} />
      {error && <span role="alert" className="mt-1.5 block font-body text-ui-13 italic text-tea-gold-lt">{error}</span>}
    </label>
  );
}

export function InquiryNote({ data, set, toggleTopic, errors, submitting, failure }: InquiryNoteProps) {
  const [more, setMore] = useState(() => Boolean(data.whatsapp || data.location));
  return (
    <>
      <header className="pt-2 md:pt-9">
        <p className={`${CAPS} text-tea-gold`}>A note</p>
        <h2 className="mt-3 font-display text-4xl font-light leading-none text-tea-text">Write to Teajia</h2>
      </header>

      <GroupHead label="What it is about" />
      <div role="group" aria-label="What it is about" className="grid gap-x-8 sm:grid-cols-2">
        {NOTE_TOPICS.map(topic => {
          const on = data.interests.includes(topic);
          return (
            <button
              key={topic}
              type="button"
              data-note-topic
              aria-pressed={on}
              onClick={() => toggleTopic(topic)}
              className="flex min-h-tap w-full items-center justify-between gap-4 border-b py-2.5 border-tea-border text-left"
            >
              <span className={`font-display text-ui-22 leading-tight transition-colors ${on ? 'italic text-tea-text' : 'text-tea-text-sec'}`}>{topic}</span>
              <span aria-hidden="true" className={`mr-1 h-2 w-2 shrink-0 rotate-45 border transition-colors ${on ? 'border-tea-gold bg-tea-gold' : 'border-tea-text-dim'}`} />
            </button>
          );
        })}
      </div>

      <GroupHead label="Your note" />
      <textarea
        rows={3}
        aria-label="Your note"
        aria-invalid={Boolean(errors.vision)}
        value={data.vision}
        onChange={event => set({ vision: event.target.value })}
        className={`${LINE} resize-none leading-[1.7]`}
      />
      {errors.vision && <p role="alert" className="mt-1.5 font-body text-ui-13 italic text-tea-gold-lt">{errors.vision}</p>}

      <GroupHead label="From" />
      <div className="grid gap-x-8 sm:grid-cols-2">
        <Line label="Name" type="text" autoComplete="name" value={data.name} onChange={event => set({ name: event.target.value })} error={errors.name} />
        <Line label="Email" type="email" autoComplete="email" inputMode="email" value={data.email} onChange={event => set({ email: event.target.value })} error={errors.email} />
      </div>
      {more ? (
        <div className="grid gap-x-8 sm:grid-cols-2">
          <div className="mt-5">
            <span className={`${CAPS} mb-2 block text-tea-text-dim`}>WhatsApp</span>
            <PhoneNumberInput value={data.whatsapp} label="WhatsApp number" onChange={whole => set({ whatsapp: whole })} />
          </div>
          <Line label="City or country" type="text" autoComplete="address-level2" value={data.location} onChange={event => set({ location: event.target.value })} />
        </div>
      ) : (
        <button type="button" onClick={() => setMore(true)} className={`${CAPS} mt-3 flex min-h-tap items-center text-tea-text-dim transition-colors hover:text-tea-gold-lt`}>
          Add WhatsApp or city
        </button>
      )}

      <div className="mt-8">
        {failure}
        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-tap w-full items-center justify-center border py-4 font-sans text-ui-11 font-medium uppercase tracking-[0.3em] text-tea-gold-lt transition-colors hover:bg-tea-accent-sub disabled:opacity-60"
          style={GOLD_TEXT_STYLE}
        >
          {submitting ? 'Sending' : failure ? 'Retry' : 'Send'}
        </button>
      </div>
    </>
  );
}

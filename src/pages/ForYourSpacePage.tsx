import { OFFERINGS_PATH } from '../lib/routes';
import React, { useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import { Icons } from '../components/Icons';
import { useTeajiaWhatsApp } from '../hooks/useTeajiaWhatsApp';
import { isEmailAddress } from '../lib/checkoutDetails';
import { sendConsultInquiry } from '../lib/consultInquiry';
import { resolveContactChannels } from '../lib/contact';
import { inquiryPhone } from '../lib/whatsappContact';
import {
  ActionBand, BandDrawing, BandLine, BandList, BandPhoto, BandRun, CoverBand, SplitBand, TeaSpaceRoot,
} from '../components/teaSpace/TeaSpaceBands';
import { TeajiaWorkBands } from '../components/teaSpace/TeaSpaceRooms';
import { KettleDrawing, TeaTableDrawing } from '../components/teaSpace/drawings';

/* ── What we bring (Tea for your business, Adrian 2026-12-02): any one on its own ── */
const USE_CASES = [
  {
    id: 'supply',
    label: 'A tea menu, kept in stock',
    desc: 'A selection chosen for your guests, each tea with a reason to be there, reordered by message and changed with the seasons.',
  },
  {
    id: 'team',
    label: 'Your team, trained',
    desc: 'How to brew each tea gongfu style, how to serve it and how to talk about it. Then training your team to train the new people who join.',
  },
  {
    id: 'events',
    label: 'Tables at your place',
    desc: 'A ceremony for a retreat, tea alongside a dinner, a slower afternoon for a team day.',
  },
] as const;

/* Each way's picture, photograph and drawing in turn (the tea space bands). */
const USE_CASE_MEDIA: Record<typeof USE_CASES[number]['id'], React.ReactNode> = {
  supply: <BandPhoto src="/start/discover-cover.webp" position="50% 55%" />,
  team: <BandDrawing wide><TeaTableDrawing /></BandDrawing>,
  events: <BandPhoto src="/start/new-to-tea-row-1.webp" position="50% 45%" />,
};

/* ── How it starts ─────────────────────────── */
const PROCESS_STEPS = [
  'A conversation: your guests, how many a day, how tea is served now.',
  'A tasting with you and your team, so the menu is chosen by the people who will pour it.',
  'The first order and the first training.',
  'Reorders by message whenever you need them, and a visit when the menu changes.',
];

/* ── Kind of place ───────────────────────────────────── */
const INQUIRY_TYPES = [
  { value: 'Hotel or resort', label: 'Hotel or resort' },
  { value: 'Retreat', label: 'Retreat' },
  { value: 'Studio', label: 'Studio' },
  { value: 'Restaurant or cafe', label: 'Restaurant or cafe' },
  { value: 'Office or team', label: 'Office or team' },
  { value: 'Other', label: 'Other' },
] as const;

type InquiryType = typeof INQUIRY_TYPES[number]['value'];
type ContactMethod = 'email' | 'whatsapp';

interface FormState {
  name: string;
  organization: string;
  inquiryType: InquiryType | '';
  description: string;
  contactMethod: ContactMethod;
  contactValue: string;
}

/* ── Floating label input ────────────────────────────── */
interface FloatingFieldProps {
  label: string;
  type?: 'text' | 'email' | 'tel' | 'textarea';
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  autoComplete?: string;
  error?: string;
}

const FloatingField: React.FC<FloatingFieldProps> = ({
  label,
  type = 'text',
  value,
  onChange,
  required,
  autoComplete,
  error,
}) => {
  const [focused, setFocused] = useState(false);
  const isActive = focused || value.length > 0;

  const baseClass = `
    w-full bg-transparent border-0 border-b font-sans text-base pt-5 pb-2 px-0
    outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1
    focus-visible:ring-offset-tea-bg transition-colors duration-200 text-tea-text
    ${focused ? 'border-tea-gold' : 'border-tea-border'}
  `;

  return (
    <div className="relative mb-7">
      <label
        className={`absolute left-0 font-sans pointer-events-none transition-all duration-200 ${
          isActive ? 'top-0 text-ui-11 tracking-wide text-tea-gold' : 'top-5 text-base text-tea-text-dim'
        }`}
      >
        {label}
        {required && <span className="ml-0.5 text-tea-gold">*</span>}
      </label>
      {type === 'textarea' ? (
        <textarea
          rows={4}
          className={baseClass}
          style={{ resize: 'vertical', minHeight: '6rem' }}
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          required={required}
          aria-label={label}
          autoComplete={autoComplete}
        />
      ) : (
        <input
          type={type}
          className={baseClass}
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          required={required}
          aria-label={label}
          autoComplete={autoComplete}
        />
      )}
      {error && <p className="text-tea-error text-xs mt-1">{error}</p>}
    </div>
  );
};

/** The note as it opens in WhatsApp or an email. */
function businessNote(form: FormState): string {
  const lines = [
    `*Tea for your business · Teajia*`,
    ``,
    `*Name:* ${form.name}`,
    `*Place:* ${form.organization}`,
    `*Kind of place:* ${form.inquiryType}`,
  ];
  if (form.description.trim()) lines.push(`*Note:* ${form.description.trim()}`);
  lines.push(form.contactMethod === 'email' ? `*Contact email:* ${form.contactValue}` : `*WhatsApp:* ${form.contactValue}`);
  return lines.join('\n');
}

/* ── Main page component ─────────────────────────────── */
export const ForYourSpacePage: React.FC = () => {
  const navigate = useNavigate();

  const [form, setForm] = useState<FormState>({
    name: '',
    organization: '',
    inquiryType: '',
    description: '',
    contactMethod: 'email',
    contactValue: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [submitted, setSubmitted] = useState(false);
  // The note is kept in Manage as well as opened in WhatsApp, so a message
  // that is never sent there still reaches Teajia.
  const [saving, setSaving] = useState<'sending' | 'saved' | 'failed'>('sending');
  const savedNote = useRef('');
  const whatsappNumber = useTeajiaWhatsApp();

  const set = (field: keyof FormState) => (v: string) =>
    setForm(prev => ({ ...prev, [field]: v }));

  const validate = () => {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (!form.organization.trim()) e.organization = 'The name of the place is required';
    if (!form.inquiryType) e.inquiryType = 'Choose the kind of place';
    const contact = form.contactValue.trim();
    if (!contact) e.contactValue = form.contactMethod === 'email' ? 'Email is required' : 'WhatsApp number is required';
    else if (form.contactMethod === 'email' && !isEmailAddress(contact)) e.contactValue = 'Check your email address';
    else if (form.contactMethod === 'whatsapp' && !inquiryPhone(contact)) e.contactValue = 'Check your WhatsApp number';
    return e;
  };

  const channels = resolveContactChannels({
    whatsappNumber,
    email: 'hello@teajia.com',
    subject: 'Tea for your business',
    message: businessNote(form),
  });

  const save = async () => {
    const note = businessNote(form);
    if (savedNote.current === note) {
      setSaving('saved');
      return;
    }
    setSaving('sending');
    try {
      const contact = form.contactValue.trim();
      await sendConsultInquiry({
        name: form.name.trim(),
        email: contact,
        whatsapp: form.contactMethod === 'whatsapp' ? contact : undefined,
        vision: [`${form.organization.trim()} (${form.inquiryType})`, form.description.trim()].filter(Boolean).join('\n\n'),
        interests: ['Tea for a business'],
      });
      savedNote.current = note;
      setSaving('saved');
    } catch (error) {
      console.warn('[ForYourSpacePage] The note was not saved:', error);
      setSaving('failed');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    if (channels.whatsapp) window.open(channels.whatsapp.href, '_blank');
    void save();
    setSubmitted(true);
  };

  return (
    <TeaSpaceRoot>
      <Helmet>
        <title>Tea for your business · Teajia</title>
        <meta
          name="description"
          content="Good tea for your hotel, retreat, studio, restaurant or office, kept in stock, and a team that knows how to serve it."
        />
      </Helmet>

      <CoverBand
        src="/start/business-cover.webp"
        position="50% 60%"
        back={
          <button
            onClick={() => navigate(`${OFFERINGS_PATH}?way=open-a-space`)}
            className="tap-target flex items-center gap-2 px-3 text-tea-text-sec hover:text-tea-text transition-colors duration-200"
            style={{ fontFamily: 'var(--font-sans)' }}
          >
            <Icons.ChevronLeft className="w-4 h-4" />
            <span className="text-ui-13">Your tea space</span>
          </button>
        }
        title="Tea for your"
        italic="business"
        lede="Good tea, kept in stock, and a team that knows how to serve it. For hotels, retreats, studios, restaurants and offices. Take any one of these on its own."
      />

      <BandRun>
        {USE_CASES.map((uc) => (
          <SplitBand key={uc.id} level={2} title={uc.label} media={USE_CASE_MEDIA[uc.id]}>
            <BandLine>{uc.desc}</BandLine>
          </SplitBand>
        ))}
        <TeajiaWorkBands bare />
        <SplitBand title="How it starts" level={2} media={<BandDrawing small><KettleDrawing /></BandDrawing>}>
          <BandList items={PROCESS_STEPS} numbered />
        </SplitBand>
      </BandRun>

      <ActionBand
        src="/read/porcelain-and-tea/pouring.jpg"
        position="50% 64%"
        title="Ask for a"
        italic="tasting"
        headingId="inquiry"
      >
        <section className="max-w-[480px]">
        {submitted ? (
          <div className="animate-[fadeIn_0.5s_ease-out]">
            <p
              className="font-serif text-xl text-tea-text mb-3"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {channels.whatsapp ? 'Opening WhatsApp…' : saving === 'saved' ? 'Teajia has your note' : saving === 'sending' ? 'Sending…' : 'Your note did not arrive'}
            </p>
            <p
              className="text-ui-13 text-tea-text-sec leading-[1.8] mb-8"
              style={{ fontFamily: 'var(--font-body)' }}
            >
              {channels.whatsapp && 'Your message has been composed. Send it to start the conversation. '}
              {saving === 'saved' && `Teajia has a copy, with ${form.contactValue.trim()} to answer you. `}
              {channels.whatsapp ? "If WhatsApp didn't open, you can reach us at" : 'You can also reach us at'}{' '}
              <a
                href={channels.email?.href}
                className="text-tea-gold hover:text-tea-gold/70 transition-colors"
              >
                hello@teajia.com
              </a>
              .
            </p>
            <button
              onClick={() => setSubmitted(false)}
              className="text-ui-11 uppercase tracking-[0.1em] text-tea-text-sec hover:text-tea-text transition-colors duration-200 min-h-tap"
              style={{ fontFamily: 'var(--font-sans)' }}
            >
              Edit inquiry
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} noValidate>
              <FloatingField
                label="Your name"
                value={form.name}
                onChange={set('name')}
                required
                autoComplete="name"
                error={errors.name}
              />
              <FloatingField
                label="Name of the place"
                value={form.organization}
                onChange={set('organization')}
                required
                autoComplete="organization"
                error={errors.organization}
              />

              {/* Type of inquiry, select */}
              <div className="relative mb-7">
                <label
                  className={`block font-sans text-ui-11 uppercase tracking-[0.12em] mb-2 ${
                    form.inquiryType ? 'text-tea-gold' : 'text-tea-text-sec'
                  }`}
                >
                  Kind of place<span className="ml-0.5 text-tea-gold">*</span>
                </label>
                <select
                  value={form.inquiryType}
                  onChange={e => set('inquiryType')(e.target.value)}
                  className="w-full bg-transparent border-0 border-b border-tea-border font-sans text-base pb-2 px-0
                             outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1
                             focus-visible:ring-offset-tea-bg transition-colors duration-200 text-tea-text
                             appearance-none cursor-pointer"
                  aria-label="Kind of place"
                  required
                >
                  <option value="" disabled className="bg-tea-bg text-tea-text-sec">
                    Choose one…
                  </option>
                  {INQUIRY_TYPES.map(t => (
                    <option key={t.value} value={t.value} className="bg-tea-bg text-tea-text">
                      {t.label}
                    </option>
                  ))}
                </select>
                <Icons.ChevronDown className="absolute right-0 bottom-3 w-4 h-4 text-tea-text-sec pointer-events-none" />
                {errors.inquiryType && (
                  <p className="text-tea-error text-xs mt-1">{errors.inquiryType}</p>
                )}
              </div>

              <FloatingField
                label="Anything else (optional)"
                value={form.description}
                onChange={set('description')}
              />

              {/* Contact method */}
              <div className="mb-7">
                <p
                  className="font-sans text-ui-11 uppercase tracking-[0.12em] text-tea-text-sec mb-4"
                >
                  How should we reach you?
                </p>
                <div className="flex gap-3 mb-5">
                  {(['email', 'whatsapp'] as ContactMethod[]).map(method => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        set('contactMethod')(method);
                        set('contactValue')('');
                      }}
                      className={`btn-chip flex-1${form.contactMethod === method ? ' is-active' : ''}`}
                      style={{ fontFamily: 'var(--font-sans)' }}
                    >
                      {method === 'email' ? 'Email' : 'WhatsApp'}
                    </button>
                  ))}
                </div>
                <FloatingField
                  label={form.contactMethod === 'email' ? 'your@email.com' : 'WhatsApp number'}
                  type={form.contactMethod === 'email' ? 'email' : 'tel'}
                  value={form.contactValue}
                  onChange={set('contactValue')}
                  required
                  autoComplete={form.contactMethod === 'email' ? 'email' : 'tel'}
                  error={errors.contactValue}
                />
              </div>

              <div className="mt-8">
                <button
                  type="submit"
                  className="btn-primary btn-primary-lg w-full active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  {channels.whatsapp ? 'Send via WhatsApp' : 'Send'} <span className="ml-1">&rarr;</span>
                </button>
              </div>

            </form>
          </>
        )}
        </section>
      </ActionBand>
    </TeaSpaceRoot>
  );
};

export default ForYourSpacePage;

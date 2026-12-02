import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Icons } from '../components/Icons';
import { buildWhatsAppUrl } from '../lib/whatsapp';

const WHATSAPP_NUMBER = import.meta.env.VITE_WHATSAPP_NUMBER || '';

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
    label: 'Sessions at your place',
    desc: 'A ceremony for a retreat, tea alongside a dinner, a slower afternoon for a team day.',
  },
] as const;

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
          isActive ? 'top-0 text-ui-11 tracking-wide text-tea-gold' : 'top-5 text-base text-tea-text/40'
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

  const set = (field: keyof FormState) => (v: string) =>
    setForm(prev => ({ ...prev, [field]: v }));

  const validate = () => {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (!form.organization.trim()) e.organization = 'The name of the place is required';
    if (!form.inquiryType) e.inquiryType = 'Choose the kind of place';
    if (!form.contactValue.trim()) e.contactValue = form.contactMethod === 'email' ? 'Email is required' : 'WhatsApp number is required';
    return e;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});

    // Build a pre-filled WhatsApp message
    const lines = [
      `*Tea for your business · Teajia*`,
      ``,
      `*Name:* ${form.name}`,
      `*Place:* ${form.organization}`,
      `*Kind of place:* ${form.inquiryType}`,
    ];
    if (form.description.trim()) lines.push(`*Note:* ${form.description.trim()}`);
    if (form.contactMethod === 'email') {
      lines.push(`*Contact email:* ${form.contactValue}`);
    } else {
      lines.push(`*WhatsApp:* ${form.contactValue}`);
    }
    const message = lines.join('\n');
    const url = buildWhatsAppUrl(WHATSAPP_NUMBER, message);
    window.open(url, '_blank');
    setSubmitted(true);
  };

  return (
    <div className="w-full animate-[fadeIn_0.6s_ease-out]">
      <Helmet>
        <title>Tea for your business · Teajia</title>
        <meta
          name="description"
          content="Good tea for your hotel, retreat, studio, restaurant or office, kept in stock, and a team that knows how to serve it."
        />
      </Helmet>

      {/* Back nav */}
      <div className="pt-6 pb-2">
        <button
          onClick={() => navigate('/start?way=open-a-space')}
          className="flex items-center gap-2 text-tea-text-sec hover:text-tea-text transition-colors duration-200 min-h-tap"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          <Icons.ChevronLeft className="w-4 h-4" />
          <span className="text-ui-13">Your tea space</span>
        </button>
      </div>

      <div className="max-w-[1400px] mx-auto">

        {/* ── Hero ── */}
        <div className="pt-10 md:pt-14 pb-14 md:pb-20 max-w-[640px]">
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="text-[2.2rem] md:text-ui-48 lg:text-[3.5rem] font-normal text-tea-text leading-[1.1] tracking-[-0.02em] mb-6"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Tea for your business
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="text-ui-15 text-tea-text-sec leading-[1.9]"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            Good tea, kept in stock, and a team that knows how to serve it. For hotels, retreats, studios, restaurants and offices. Take any one of these on its own.
          </motion.p>
        </div>

        {/* ── Use cases ── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="pb-20 md:pb-28"
        >
          <div className="flex flex-col gap-0 max-w-[560px]">
            {USE_CASES.map((uc, i) => (
              <React.Fragment key={uc.id}>
                {i > 0 && <div className="h-px bg-tea-border/20" />}
                <div className="py-10">
                  <h3
                    className="text-[1.15rem] md:text-[1.3rem] font-normal text-tea-text mb-3 tracking-[-0.01em]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {uc.label}
                  </h3>
                  <p
                    className="text-ui-14 text-tea-text/75 leading-[1.85]"
                    style={{ fontFamily: 'var(--font-body)' }}
                  >
                    {uc.desc}
                  </p>
                </div>
              </React.Fragment>
            ))}
          </div>
        </motion.section>

        {/* ── Divider ── */}
        <div className="divider-warm my-4 md:my-8" />

        {/* ── What to expect ── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="py-20 md:py-28 max-w-[560px]"
        >
          <p
            className="text-ui-11 uppercase tracking-[0.14em] text-tea-text-sec mb-8"
            style={{ fontFamily: 'var(--font-sans)' }}
          >
            How it starts
          </p>
          <ul className="space-y-5">
            {PROCESS_STEPS.map((step, i) => (
              <li key={i} className="flex gap-4 items-start">
                <span
                  className="shrink-0 text-ui-10 uppercase tracking-[0.12em] text-tea-gold/60 pt-[3px]"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span
                  className="text-ui-14 text-tea-text-sec leading-[1.85]"
                  style={{ fontFamily: 'var(--font-body)' }}
                >
                  {step}
                </span>
              </li>
            ))}
          </ul>
        </motion.section>

        {/* ── Divider ── */}
        <div className="divider-warm my-4 md:my-8" />

        {/* ── Inquiry form ── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="py-20 md:py-28 max-w-[480px]"
          id="inquiry"
        >
          {submitted ? (
            <div className="animate-[fadeIn_0.5s_ease-out]">
              <p
                className="font-serif text-xl text-tea-text mb-3"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Opening WhatsApp…
              </p>
              <p
                className="text-ui-13 text-tea-text-sec leading-[1.8] mb-8"
                style={{ fontFamily: 'var(--font-body)' }}
              >
                Your message has been composed. Send it to start the conversation. If WhatsApp didn't open, you can reach us at{' '}
                <a
                  href="mailto:hello@teajia.com"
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
              <p
                className="font-serif text-lg text-tea-text mb-10"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Ask for a tasting
              </p>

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
                      form.inquiryType ? 'text-tea-gold' : 'text-tea-text/40'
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
                    className="font-sans text-ui-11 uppercase tracking-[0.12em] text-tea-text/40 mb-4"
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
                        className={`flex-1 py-2.5 px-4 text-ui-11 uppercase tracking-[0.1em] border transition-all duration-200 min-h-tap
                          ${form.contactMethod === method
                            ? 'border-tea-gold bg-tea-gold/8 text-tea-gold'
                            : 'border-tea-border text-tea-text-sec hover:border-tea-gold/40'
                          }`}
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
                    Send via WhatsApp <span className="ml-1">&rarr;</span>
                  </button>
                </div>

              </form>
            </>
          )}
        </motion.section>

      </div>

      {/* Mobile bottom nav clearance */}
      <div className="h-[calc(1rem+64px+env(safe-area-inset-bottom,0px))] lg:h-8" />
    </div>
  );
};

export default ForYourSpacePage;

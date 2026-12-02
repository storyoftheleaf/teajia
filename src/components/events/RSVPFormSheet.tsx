import React, { useState, useRef, useCallback, useEffect } from 'react';
import { X, LogIn } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DIAL_COUNTRIES, dialCountryFor, guessDialCountry } from '../../lib/dialCodes';
import { api } from '../../lib/api';
import { useLocation, useNavigate } from 'react-router-dom';
import { authPagePath } from '../../lib/authNavigation';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useAuth } from '../../hooks/useAuth';
import type { RSVPFormData, ContactMethod, RSVPResponse, SessionDoor } from '../../types/events';
import { seatKeyFor } from '../../lib/seatKey';
import { Button } from '../shared/Button';
import { ShareLinkRow } from '../shared/ShareLinkRow';
import { anyoneHostsOpen } from '../../lib/anyoneHosts';

interface RSVPFormSheetProps {
  slug: string;
  onClose: () => void;
  accountLocationCountry?: string;
  requiresApproval?: boolean;
  /** A hosted table's door. At 'link' a name is enough and the seat is the guest's at once. */
  door?: SessionDoor;
  /** The session's name, for the invitation a guest sends on. */
  title?: string;
  /**
   * The invitation pass (Adrian, 2026-12-02, the ticket look): the form sits on
   * the pass itself, with no sheet, and the pass shows the answer. The fields,
   * sign-in draft and by-link door are the same as the sheet's.
   */
  inline?: {
    onAsked: (answer: RSVPResponse & { magic_token?: string; full_name?: string }) => void;
    /** Asking for a waiting-list place on a full table. */
    waitlist?: boolean;
    /** Who the opt-in names: "Let Adrian tell me about future sits". */
    hostName?: string | null;
  };
}

const RSVPFormSheet: React.FC<RSVPFormSheetProps> = ({ slug, onClose, accountLocationCountry, requiresApproval = true, door = null, title, inline }) => {
  const byLink = door === 'link';
  const [seatKey] = useState(() => seatKeyFor(slug));
  const [copied, setCopied] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const draftKey = `teajia_rsvp_draft_${slug}`;
  const [draft] = useState<{
    formData: RSVPFormData; countryCode: string; localPhone: string;
  } | null>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null');
      return saved && typeof saved.formData?.fullName === 'string' &&
        ['whatsapp', 'email'].includes(saved.formData.contactMethod) &&
        typeof saved.countryCode === 'string' && typeof saved.localPhone === 'string'
        ? saved : null;
    } catch { return null; }
  });
  // This draft only bridges the trip through sign-in in the current tab.
  useEffect(() => {
    try { sessionStorage.removeItem(draftKey); } catch { /* private mode */ }
  }, [draftKey]);
  const queryClient = useQueryClient();
  useScrollLock(!inline);

  // Parse saved phone into dial code + local number
  const parseSavedPhone = (phone?: string | null) => {
    if (!phone) return { dialCode: '', local: '' };
    const match = phone.match(/^(\+\d{1,4})\s*(.*)$/);
    if (match) return { dialCode: match[1], local: match[2] };
    return { dialCode: '', local: phone };
  };

  const savedPhone = parseSavedPhone(user?.phone);
  const defaultContact = (user?.phone) ? 'whatsapp' : user ? 'email' : 'whatsapp';

  const [countryCode, setCountryCode] = useState(() => draft?.countryCode || savedPhone.dialCode || guessDialCountry()?.dial || '');
  // The country picked in the selector: a listed country, 'other' for a typed code, or '' for none yet.
  const [dialRegion, setDialRegion] = useState(() => {
    if (!countryCode) return '';
    return dialCountryFor(countryCode, guessDialCountry()?.region)?.region ?? 'other';
  });
  const [localPhone, setLocalPhone] = useState(draft?.localPhone || savedPhone.local);

  const [formData, setFormData] = useState<RSVPFormData>(() => draft?.formData ?? ({
    fullName: user?.name ?? '',
    phoneNumber: '',
    email: user?.email ?? '',
    contactMethod: defaultContact,
    guests: [],
    notes: '',
    // A guest at the table is seen by the others at it: their first name, to confirmed guests.
    show_in_guest_list: true,
  }));
  // "Let this host tell me about future sits", asked on the pass only. Unticked sends no.
  const [futureSits, setFutureSits] = useState(false);

  // Pre-fill when auth resolves after mount
  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        fullName: prev.fullName || user.name || '',
        email: prev.email || user.email || '',
        contactMethod: prev.contactMethod === 'whatsapp' && !prev.phoneNumber && !user.phone ? 'email' : prev.contactMethod,
      }));
      const phone = parseSavedPhone(user.phone);
      setCountryCode(prev => prev || phone.dialCode);
      if (phone.dialCode) setDialRegion(prev => prev || (dialCountryFor(phone.dialCode, guessDialCountry()?.region)?.region ?? 'other'));
      setLocalPhone(prev => prev || phone.local);
    }
  }, [user?.email, user?.phone]);

  // Sync combined phone number whenever parts change
  useEffect(() => {
    if (formData.contactMethod === 'whatsapp') {
      setFormData(prev => ({ ...prev, phoneNumber: localPhone ? `${countryCode}${localPhone}` : '' }));
    }
  }, [countryCode, localPhone, formData.contactMethod]);

  // Whether the signed-in user wants to override their saved contact
  const [overrideContact, setOverrideContact] = useState(false);

  const [submitted, setSubmitted] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartY = useRef(0);
  const sheetRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Focus trap on the dialog/sheet container. Merged with sheetRef via callback ref.
  const focusTrapRef = useFocusTrap<HTMLDivElement>(!inline);
  const setSheetRef = useCallback((node: HTMLDivElement | null) => {
    sheetRef.current = node;
    (focusTrapRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
  }, [focusTrapRef]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !inline) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleDragStart = useCallback((clientY: number) => {
    setIsDragging(true);
    dragStartY.current = clientY;
  }, []);

  const handleDragMove = useCallback((clientY: number) => {
    if (!isDragging) return;
    const delta = clientY - dragStartY.current;
    if (delta > 0) setDragY(delta);
  }, [isDragging]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
    if (dragY > 150) {
      onClose();
    } else {
      setDragY(0);
    }
  }, [dragY, onClose]);

  const handleTouchStart = (e: React.TouchEvent) => handleDragStart(e.touches[0].clientY);
  const handleTouchMove = (e: React.TouchEvent) => handleDragMove(e.touches[0].clientY);
  const handleTouchEnd = () => handleDragEnd();

  const submitMutation = useMutation<RSVPResponse, Error, RSVPFormData>({
    mutationFn: (data) => api.rsvp.submit(slug, data),
    onSuccess: (response) => {
      // Persist magic token so returning visitors are detected on EventLanding
      // without having to re-enter their contact details.
      const token = response?.magicToken ?? (response as { magic_token?: string })?.magic_token;
      if (token) {
        try { localStorage.setItem(`teajia_rsvp_${slug}`, token); } catch { /* ignore quota / private mode */ }
      }
      if (inline) {
        queryClient.invalidateQueries({ queryKey: ['event-public', slug] });
        inline.onAsked({ ...(response as RSVPResponse & { magic_token?: string }), full_name: formData.fullName.trim() });
        return;
      }
      setSubmitted(true);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) {
      // Focus the first invalid required field so the failure is discoverable.
      const invalid = formRef.current?.querySelector<HTMLElement>(
        'input[aria-required="true"][aria-invalid="true"]'
      );
      invalid?.focus();
      return;
    }
    const asked = inline ? { ...formData, future_sits: futureSits } : formData;
    submitMutation.mutate(byLink ? { ...asked, seatKey } : asked);
  };

  // At a by-link door the answer carries the guest's own page, to keep.
  const answer = submitMutation.data as (RSVPResponse & { magic_token?: string }) | undefined;
  const ownLink = answer?.link
    ?? (byLink && (answer?.magicToken ?? answer?.magic_token)
      ? `${window.location.origin}/m/${answer?.magicToken ?? answer?.magic_token}`
      : undefined);
  const copyOwnLink = async () => {
    if (!ownLink) return;
    try {
      await navigator.clipboard.writeText(ownLink);
      setCopied(true);
    } catch { /* the link stays on screen to copy by hand */ }
  };

  const updateField = <K extends keyof RSVPFormData>(field: K, value: RSVPFormData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const setContactMethod = (method: ContactMethod) => {
    setFormData((prev) => ({
      ...prev,
      contactMethod: method,
      phoneNumber: method === 'email' ? '' : prev.phoneNumber,
      email: method === 'whatsapp' ? '' : prev.email,
    }));
  };

  const handleSignIn = () => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ formData, countryCode, localPhone }));
    } catch { /* Sign-in remains available when storage is unavailable. */ }
    const params = new URLSearchParams(location.search);
    params.set('rsvp', '1');
    navigate(authPagePath('signin', `${location.pathname}?${params}${location.hash}`));
  };

  const contactValue =
    formData.contactMethod === 'whatsapp'
      ? formData.phoneNumber ?? ''
      : formData.email ?? '';

  // At a by-link door a name is enough; everywhere else the host needs a way to answer.
  const contactRequired = !byLink;
  const isValid =
    formData.fullName.trim().length > 0 && (!contactRequired || contactValue.trim().length > 0);

  const sheetTitle = requiresApproval === false ? 'Reserve your seat' : 'Request your seat';
  const inputClass =
    'w-full px-3 py-2.5 bg-tea-bg border border-tea-border rounded-md text-tea-text text-ui-14 placeholder:text-tea-text-dim focus:outline-none focus:border-tea-gold/50 transition-colors';

  const fields = (
    <>
              {/* Full Name */}
              <div>
                <label htmlFor="rsvp-name" className="label-caps block mb-2">
                  Your name
                  <span aria-hidden="true" className="text-tea-gold"> *</span>
                  <span className="sr-only"> (required)</span>
                </label>
                <input
                  id="rsvp-name"
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="Your full name"
                  autoComplete="name"
                  required
                  aria-required="true"
                  aria-invalid={formData.fullName.trim().length === 0}
                  className={inputClass}
                />
              </div>

              {/* Contact Method, hidden if signed-in user already has contact saved */}
              {isAuthenticated && (user?.phone || user?.email) && !overrideContact ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-tea-bg border border-tea-border rounded-md">
                  <span className="text-ui-12 text-tea-text-sec truncate">
                    {user?.phone
                      ? <>We'll reach you on <span className="text-tea-text">WhatsApp</span> at <span className="text-tea-text">{user.phone}</span></>
                      : <>We'll reach you at <span className="text-tea-text">{user?.email}</span></>
                    }
                  </span>
                  <button
                    type="button"
                    onClick={() => setOverrideContact(true)}
                    className="label-caps text-tea-text-sec hover:text-tea-text transition-colors shrink-0"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div>
                  {contactRequired ? (
                    <label className="label-caps block mb-2">
                      How should we reach you?
                      <span aria-hidden="true" className="text-tea-gold"> *</span>
                      <span className="sr-only"> (required)</span>
                    </label>
                  ) : (
                    <label className="label-caps block mb-2">
                      A way for the host to reach you{' '}
                      <span className="normal-case tracking-normal text-tea-text-dim">(optional)</span>
                    </label>
                  )}
                  {/* Method toggle, underline tabs */}
                  <div className="flex gap-6 border-b border-tea-border mb-3">
                    {(['whatsapp', 'email'] as ContactMethod[]).map((m) => {
                      const isActive = formData.contactMethod === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setContactMethod(m)}
                          className={`relative -mb-px pb-2 pt-1 transition-colors ${
                            isActive ? 'text-tea-text' : 'text-tea-text-sec hover:text-tea-text'
                          }`}
                        >
                          <span className="text-ui-12 font-semibold">
                            {m === 'whatsapp' ? 'WhatsApp' : 'Email'}
                          </span>
                          <span
                            className={`absolute left-0 right-0 -bottom-px h-px transition-colors ${
                              isActive ? 'bg-tea-gold' : 'bg-transparent'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {formData.contactMethod === 'whatsapp' ? (
                    <div>
                      <div className="flex gap-0 border border-tea-border rounded-md overflow-hidden focus-within:border-tea-gold/50 transition-colors">
                        <select
                          value={dialRegion}
                          onChange={(e) => {
                            const region = e.target.value;
                            setDialRegion(region);
                            const country = DIAL_COUNTRIES.find(item => item.region === region);
                            setCountryCode(country ? country.dial : region === 'other' ? '+' : '');
                          }}
                          aria-label="Country"
                          className="bg-tea-bg text-tea-text text-ui-14 pl-3 pr-1 py-2.5 border-r border-tea-border focus:outline-none shrink-0 w-[96px]"
                        >
                          <option value="">Country</option>
                          {DIAL_COUNTRIES.map(country => (
                            <option key={country.region} value={country.region}>{country.dial} {country.name}</option>
                          ))}
                          <option value="other">Another code</option>
                        </select>
                        {dialRegion === 'other' && (
                          <input
                            type="tel"
                            value={countryCode}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/[^\d+]/g, '');
                              setCountryCode(cleaned.startsWith('+') ? cleaned : `+${cleaned}`);
                            }}
                            placeholder="+"
                            autoComplete="tel-country-code"
                            aria-label="Country code"
                            className="bg-tea-bg text-tea-text text-ui-14 px-3 py-2.5 border-r border-tea-border focus:outline-none shrink-0 w-[72px]"
                          />
                        )}
                        <input
                          id="rsvp-phone"
                          type="tel"
                          value={localPhone}
                          onChange={(e) => setLocalPhone(e.target.value.replace(/\D/g, ''))}
                          placeholder="912 345 678"
                          autoComplete="tel-national"
                          required={contactRequired}
                          aria-required={contactRequired}
                          aria-invalid={contactRequired && contactValue.trim().length === 0}
                          aria-label="WhatsApp number"
                          className="flex-1 min-w-0 px-3 py-2.5 bg-tea-bg text-tea-text text-ui-14 placeholder:text-tea-text-dim focus:outline-none"
                        />
                      </div>
                      <p className="mt-1.5 text-ui-12 text-tea-text-sec">{countryCode && countryCode !== '+' ? `Your number after ${countryCode}` : 'Pick your country, then your number'}</p>
                      <button
                        type="button"
                        onClick={() => setContactMethod('email')}
                        className="mt-2 text-ui-12 text-tea-text-sec hover:text-tea-text transition-colors"
                      >
                        Don't have WhatsApp? Use email instead
                      </button>
                    </div>
                  ) : (
                    <input
                      id="rsvp-email"
                      type="email"
                      value={formData.email ?? ''}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="your@email.com"
                      autoComplete="email"
                      required={contactRequired}
                      aria-required={contactRequired}
                      aria-invalid={contactRequired && contactValue.trim().length === 0}
                      aria-label="Email address"
                      className={inputClass}
                    />
                  )}
                </div>
              )}

    </>
  );

  const errorBox = (
    <>
              {/* Error */}
              {submitMutation.isError && (
                <div role="alert" className="p-3 bg-tea-error/10 border border-tea-error/20 rounded-md">
                  <p className="text-ui-12 text-tea-error">
                    {submitMutation.error?.message || 'Something went wrong. Please try again.'}
                  </p>
                </div>
              )}

    </>
  );

  if (inline) {
    const host = inline.hostName?.trim();
    return (
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-5" noValidate data-testid="pass-ask">
        {isAuthenticated && user && (
          <p className="flex flex-wrap items-center gap-x-2 text-ui-14 text-tea-text-sec" data-testid="pass-signed-in">
            <span>Signed in as <span className="text-tea-text">{user.name}</span>.</span>
            <button type="button" onClick={() => logout()} className="tap-target text-tea-gold underline underline-offset-4 hover:text-tea-gold-lt">
              Not you? Log out
            </button>
          </p>
        )}
        {fields}
        <label className="flex items-start gap-3 text-ui-14 text-tea-text-sec cursor-pointer">
          <input type="checkbox" checked={futureSits} onChange={e => setFutureSits(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-tea-gold" />
          <span>Let {host || 'the host'} tell me about future sits</span>
        </label>
        {errorBox}
        <Button type="submit" size="lg" fullWidth loading={submitMutation.isPending} disabled={!isValid}>
          {inline.waitlist ? 'Join the waitlist' : requiresApproval === false || byLink ? 'Reserve my seat' : 'Request my seat'}
        </Button>
        {!isAuthenticated && (
          <p className="text-center text-ui-14 text-tea-text-sec">
            or{' '}
            <button type="button" onClick={handleSignIn} className="tap-target text-tea-gold underline underline-offset-4 hover:text-tea-gold-lt">
              sign in
            </button>
            {' '}and keep it after the sit
          </p>
        )}
      </form>
    );
  }

  return (
    <div
      className="fixed inset-0 z-modal animate-[fadeIn_0.2s_ease-out] md:flex md:items-center md:justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={sheetTitle}
    >
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

      <div
        ref={setSheetRef}
        className="absolute bottom-0 left-0 right-0 md:relative md:bottom-auto md:left-auto md:right-auto md:w-full md:max-w-lg bg-tea-surface border-t border-tea-border md:border md:border-tea-border rounded-t-xl md:rounded-xl shadow-2xl h-[calc(100dvh-44px-env(safe-area-inset-bottom,0px))] md:h-auto md:max-h-[85vh] overflow-hidden animate-[slideUp_0.3s_ease-out] flex flex-col"
        style={{ transform: `translateY(${dragY}px)` }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div
          className="flex justify-center pt-3 pb-2 cursor-grab md:hidden"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          aria-hidden="true"
        >
          <div className="w-10 h-1 bg-tea-border rounded-full" />
        </div>

        {/* Header, close X top-LEFT for sheet/drawer (§15) */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-tea-border shrink-0">
          <button
            onClick={onClose}
            className="tap-target shrink-0 p-1.5 -ml-1.5 text-tea-text-sec hover:text-tea-text transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
          <h2 className="h3 flex-1 truncate">{sheetTitle}</h2>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 pb-[calc(1.25rem+64px+env(safe-area-inset-bottom,0px)+env(keyboard-inset-height,0px))] lg:pb-6">
          {submitted ? (
            <div className="flex flex-col items-center justify-center py-12 animate-[fadeIn_0.5s_ease-out]">
              <div className="w-14 h-14 rounded-full bg-tea-gold/10 flex items-center justify-center mb-6">
                <span
                  className="text-ui-26 text-tea-gold"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  茶
                </span>
              </div>
              {byLink ? (
                <div className="w-full max-w-xs flex flex-col items-center" data-testid="seat-by-link-done">
                  <h3 className="h2 mb-3 text-center">
                    {answer?.repeat ? 'You already have a seat.' : 'You have a seat.'}
                  </h3>
                  <p className="body-light text-center mb-4">
                    Keep this link. It is your own page for this table, and the way back to your seat.
                  </p>
                  {ownLink && (
                    <>
                      <p className="w-full text-ui-12 text-tea-text break-all text-center px-3 py-2.5 bg-tea-bg border border-tea-border rounded-md mb-3">
                        {ownLink}
                      </p>
                      <Button type="button" variant="primary" fullWidth onClick={copyOwnLink} className="mb-2">
                        {copied ? 'Copied' : 'Copy my link'}
                      </Button>
                    </>
                  )}
                </div>
              ) : answer?.status === 'waitlist' && anyoneHostsOpen() ? (
                // A full table where the host says yes to each guest (J13 finding 1).
                <div className="w-full max-w-xs flex flex-col items-center" data-testid="seat-request-waiting">
                  <h3 className="h2 mb-3 text-center">You're on the waiting list.</h3>
                  <p className="body-light text-center max-w-xs mb-6">
                    The table is full. If a seat opens, the host will answer you.
                  </p>
                </div>
              ) : requiresApproval === false ? (
                <>
                  <h3 className="h2 mb-3 text-center">You're confirmed.</h3>
                  <p className="body-light text-center max-w-xs mb-2">
                    We've reserved your seat.
                  </p>
                </>
              ) : (
                <>
                  <h3 className="h2 mb-3 text-center">Request received.</h3>
                  <p className="body-light text-center max-w-xs mb-2">
                    {formData.contactMethod === 'whatsapp'
                      ? "We'll send you a WhatsApp message once your seat is confirmed."
                      : formData.contactMethod === 'email'
                      ? "We'll email you once your seat is confirmed."
                      : "We'll be in touch shortly to confirm your seat."}
                  </p>
                </>
              )}
              {answer?.status === 'waitlist' && anyoneHostsOpen() ? null : byLink ? (
                <p className="text-ui-12 text-tea-text-dim text-center max-w-xs leading-relaxed mb-8 px-2">
                  If your plans change, open your link and give up the seat, so someone else can have it.
                </p>
              ) : (
                <>
                  <p className="body-light text-center mb-6">See you at this event.</p>
                  <p className="text-ui-12 text-tea-text-dim text-center max-w-xs leading-relaxed mb-8 px-2">
                    If your plans change, please let us know in advance. You can manage or cancel your RSVP at any time using the link in your confirmation message.
                  </p>
                </>
              )}
              <button
                onClick={() => {
                  queryClient.invalidateQueries({ queryKey: ['event-public', slug] });
                  onClose();
                }}
                className="btn-primary btn-primary-lg w-full max-w-xs"
              >
                Done
              </button>
            </div>
          ) : (
            <form ref={formRef} onSubmit={handleSubmit} className="space-y-6" noValidate>

              {/* Member banner / sign-in prompt */}
              {isAuthenticated && user ? (
                <div className="flex items-center gap-2.5 px-3 py-2.5 bg-tea-gold/8 border border-tea-gold/20 rounded-md">
                  <div className="w-1.5 h-1.5 rounded-full bg-tea-gold shrink-0" />
                  <p className="text-ui-12 text-tea-text-sec">
                    Signed in as <span className="text-tea-text">{user.name}</span>
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-2 text-ui-12 text-tea-text-sec hover:text-tea-text transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Already a member? Sign in to pre-fill
                </button>
              )}

              {fields}

              {/* Bringing someone: they get the invitation itself, from the guest's own WhatsApp. */}
              <ShareLinkRow
                url={`${window.location.origin}/event/${encodeURIComponent(slug)}`}
                message={title ? `Come to ${title} with me:` : 'Come to this tea session with me:'}
                label="Bringing someone? Seats are limited, so have them claim their own seat here."
                className="text-center"
              />

              {/* Notes */}
              <div>
                <label htmlFor="rsvp-notes" className="label-caps block mb-2">
                  Anything we should know?{' '}
                  <span className="normal-case tracking-normal text-tea-text-dim">(optional)</span>
                </label>
                <textarea
                  id="rsvp-notes"
                  value={formData.notes ?? ''}
                  onChange={(e) => updateField('notes', e.target.value)}
                  placeholder="Questions, anything…"
                  rows={3}
                  className={inputClass + ' resize-none'}
                />
              </div>

              {errorBox}

              {/* Footer: Cancel-left, primary-right */}
              <div className="flex justify-between items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-xs font-semibold text-tea-text-sec hover:text-tea-text transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!isValid || submitMutation.isPending}
                  className="btn-primary btn-primary-lg min-w-[180px]"
                >
                  {submitMutation.isPending ? (
                    <span className="inline-block w-4 h-4 border-2 border-tea-bg/40 border-t-tea-bg rounded-full animate-spin" />
                  ) : requiresApproval === false ? (
                    'Reserve my seat'
                  ) : (
                    'Request my seat'
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <style>{`
        @keyframes slideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default RSVPFormSheet;

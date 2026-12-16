import React, { useState, useRef, useCallback, useEffect, useId } from 'react';
import { X, Search } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useAuth } from '../../hooks/useAuth';
import type { DialCountry } from '../../lib/dialCodes';
import { PhoneNumberInput } from '../shared/PhoneNumberInput';

interface FindRSVPSheetProps {
  slug: string;
  /** The table's country, so the phone field opens on it as the seat form does. */
  openOn?: DialCountry | null;
  onClose: () => void;
}

type LookupMethod = 'phone' | 'email' | 'account';

const FindRSVPSheet: React.FC<FindRSVPSheetProps> = ({ slug, onClose, openOn }) => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  useScrollLock(true);

  const [method, setMethod] = useState<LookupMethod>(isAuthenticated ? 'account' : 'phone');
  const [contact, setContact] = useState('');
  const contactId = useId();
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartY = useRef(0);

  // Focus trap on the sheet container.
  const sheetRef = useFocusTrap<HTMLDivElement>(true);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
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

  const findMutation = useMutation({
    mutationFn: async (): Promise<string | null> => {
      if (method === 'account') {
        const result = await api.rsvp.findByAccount(slug);
        const token = result?.magic_token;
        // The account has no seat here: said as not found, never as a fault.
        if (result && result.magic_token === null) throw new Error('RSVP not found');
        if (typeof token !== 'string' || !token.trim()) throw new Error('Missing reservation token');
        return token;
      }

      // The contact lookup sends any access link by email. Its response
      // cannot establish that a reservation exists or open a reservation.
      if (method === 'email') await api.rsvp.findByEmail(slug, contact.trim());
      else await api.rsvp.findByPhone(slug, contact.trim());
      return null;
    },
    onSuccess: (token) => {
      if (token) navigate(`/m/${encodeURIComponent(token)}`);
    },
  });

  const canSubmit =
    method === 'account' ? isAuthenticated : contact.trim().length > 3;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || findMutation.isPending) return;
    findMutation.mutate();
  };

  const methods: { id: LookupMethod; label: string }[] = [
    ...(isAuthenticated ? [{ id: 'account' as LookupMethod, label: 'My account' }] : []),
    { id: 'phone', label: 'Phone' },
    { id: 'email', label: 'Email' },
  ];

  const inputClass =
    'w-full px-3 py-2.5 bg-tea-bg border border-tea-border rounded-md text-tea-text text-ui-14 placeholder:text-tea-text-dim focus:outline-none focus:border-tea-gold/50 transition-colors';

  return (
    <div
      className="fixed inset-0 z-modal animate-[fadeIn_0.2s_ease-out] md:flex md:items-center md:justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Find my seat"
    >
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

      <div
        ref={sheetRef}
        className="absolute bottom-0 left-0 right-0 md:relative md:bottom-auto md:left-auto md:right-auto md:w-full md:max-w-md bg-tea-surface border-t border-tea-border md:border md:border-tea-border rounded-t-xl md:rounded-xl shadow-2xl animate-[slideUp_0.3s_ease-out]"
        style={{ transform: `translateY(${dragY}px)` }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div
          className="flex justify-center pt-3 pb-2 cursor-grab md:hidden"
          onTouchStart={(e) => handleDragStart(e.touches[0].clientY)}
          onTouchMove={(e) => handleDragMove(e.touches[0].clientY)}
          onTouchEnd={() => handleDragEnd()}
          aria-hidden="true"
        >
          <div className="w-10 h-1 bg-tea-border rounded-full" />
        </div>

        {/* Header, close X top-LEFT (§15) */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-tea-border">
          <button
            onClick={onClose}
            className="tap-target shrink-0 p-1.5 -ml-1.5 text-tea-text-sec hover:text-tea-text transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
          <h2 className="h3 flex-1 truncate">Find my seat</h2>
        </div>

        {/* Content */}
        <div className="px-5 py-5">
          {/* Method tabs, underline style */}
          {methods.length > 1 && (
            <div className="flex gap-6 border-b border-tea-border mb-5">
              {methods.map(({ id, label }) => {
                const isActive = method === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={findMutation.isPending}
                    onClick={() => { setMethod(id); setContact(''); findMutation.reset(); }}
                    className={`relative -mb-px pb-2 pt-1 transition-colors ${
                      isActive ? 'text-tea-text' : 'text-tea-text-sec hover:text-tea-text'
                    }`}
                  >
                    <span className="text-ui-12 font-semibold">{label}</span>
                    <span
                      className={`absolute left-0 right-0 -bottom-px h-px transition-colors ${
                        isActive ? 'bg-tea-gold' : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {method === 'account' ? (
              <p className="body-light">
                Looking up your seat for{' '}
                <span className="text-tea-text">{user?.name || user?.email}</span>.
              </p>
            ) : (
              <div>
                <label htmlFor={contactId} className="label-caps block mb-2">
                  {method === 'phone' ? 'Phone number' : 'Email address'}
                </label>
                {method === 'phone' ? (
                  <PhoneNumberInput id={contactId} value={contact} disabled={findMutation.isPending} autoFocus openOn={openOn}
                    onChange={whole => { setContact(whole); findMutation.reset(); }} />
                ) : (
                  <input
                    id={contactId}
                    type="email"
                    value={contact}
                    disabled={findMutation.isPending}
                    onChange={(e) => {
                      setContact(e.target.value);
                      findMutation.reset();
                    }}
                    placeholder="your@email.com"
                    autoFocus
                    className={inputClass}
                  />
                )}
              </div>
            )}

            {findMutation.isSuccess && findMutation.data === null && (
              <p role="status" className="rounded-md border border-tea-border p-3 text-ui-13 text-tea-text-sec">
                If your details match a seat, check the email address on file for its private link.
              </p>
            )}

            {findMutation.isError && (() => {
              const raw = findMutation.error?.message ?? '';
              const isNotFound = /not found|404/i.test(raw);
              const friendly = method === 'account' && isNotFound
                ? "We couldn't find your reservation. Try searching by your other contact method, or message the host directly."
                : 'Something went wrong. Please try again.';
              return (
                <div role="alert" className="p-3 bg-tea-gold/8 border border-tea-gold/20 rounded-md">
                  <p className="text-ui-12 text-tea-text-sec leading-relaxed">{friendly}</p>
                </div>
              );
            })()}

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
                disabled={!canSubmit || findMutation.isPending}
                className="btn-primary btn-primary-lg"
              >
                {findMutation.isPending ? (
                  <span className="inline-block w-4 h-4 border-2 border-tea-bg/40 border-t-tea-bg rounded-full animate-spin" />
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" />
                    Find my seat
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        <div className="pb-nav" />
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

export default FindRSVPSheet;

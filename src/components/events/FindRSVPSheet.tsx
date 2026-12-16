import React, { useState, useId } from 'react';
import { Search } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { DialCountry } from '../../lib/dialCodes';
import { PhoneNumberInput } from '../shared/PhoneNumberInput';
import { BottomSheet } from '../shared/BottomSheet';

interface FindRSVPSheetProps {
  slug: string;
  /** The table's country, so the phone field opens on it as the seat form does. */
  openOn?: DialCountry | null;
  /** A signed-in person's account was asked first and holds no seat here: who it was asked for. */
  accountTried?: string | null;
  onClose: () => void;
}

type LookupMethod = 'phone' | 'email';

/** What the sheet says when the account was asked first and holds no seat at this table. */
export function noSeatUnderAccountLine(account: string): string {
  return `No seat here under ${account}. Try the number or email you asked with.`;
}

// Finding a seat by the number or email it was asked with. A signed-in person
// never starts here: the invitation asks their account first, in one tap
// (EventLanding findMySeat), and opens this only when the account holds none.
const FindRSVPSheet: React.FC<FindRSVPSheetProps> = ({ slug, onClose, openOn, accountTried }) => {
  const [method, setMethod] = useState<LookupMethod>('phone');
  const [contact, setContact] = useState('');
  const contactId = useId();

  const findMutation = useMutation({
    mutationFn: async (): Promise<null> => {
      // The contact lookup sends any access link by email. Its response
      // cannot establish that a reservation exists or open a reservation.
      if (method === 'email') await api.rsvp.findByEmail(slug, contact.trim());
      else await api.rsvp.findByPhone(slug, contact.trim());
      return null;
    },
  });

  const canSubmit = contact.trim().length > 3;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || findMutation.isPending) return;
    findMutation.mutate();
  };

  const methods: { id: LookupMethod; label: string }[] = [
    { id: 'phone', label: 'Phone' },
    { id: 'email', label: 'Email' },
  ];

  const inputClass =
    'w-full px-3 py-2.5 bg-tea-bg border border-tea-border rounded-md text-tea-text text-ui-14 placeholder:text-tea-text-dim focus:outline-none focus:border-tea-gold/50 transition-colors';

  return (
    <BottomSheet open onOpenChange={open => { if (!open) onClose(); }} title="Find my seat">
        <div className="px-3 pb-2 pt-1" data-testid="find-seat-sheet">
          {accountTried && (
            <p className="mb-4 text-ui-13 text-tea-text-sec" role="status" data-testid="find-seat-no-account-seat">{noSeatUnderAccountLine(accountTried)}</p>
          )}
          {/* Method tabs, underline style */}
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

          <form onSubmit={handleSubmit} className="space-y-5">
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

            {findMutation.isSuccess && findMutation.data === null && (
              <p role="status" className="rounded-md border border-tea-border p-3 text-ui-13 text-tea-text-sec">
                If your details match a seat, check the email address on file for its private link.
              </p>
            )}

            {findMutation.isError && (
              <div role="alert" className="p-3 bg-tea-gold/8 border border-tea-gold/20 rounded-md">
                <p className="text-ui-12 text-tea-text-sec leading-relaxed">Something went wrong. Please try again.</p>
              </div>
            )}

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
    </BottomSheet>
  );
};

export default FindRSVPSheet;

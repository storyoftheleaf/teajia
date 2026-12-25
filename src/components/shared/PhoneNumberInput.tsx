// The one phone number field: a country picker and the number after it, so a
// person from anywhere picks their country instead of typing a code (Adrian,
// 2026-12-02: "phone can be anywhere to have selector"). The value in and out
// is the whole number, "+62811222333", or the bare digits when no country is
// picked. Countries: src/lib/dialCodes.ts.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { DIAL_COUNTRIES, dialCountryFor, guessDialCountry, type DialCountry } from '../../lib/dialCodes';

type Parts = { region: string; code: string; local: string };

/** Split a whole number into a listed country (longest code first), a typed code, or bare digits. */
export function splitPhone(value: string, preferRegion?: string | null): Parts {
  const raw = value.replace(/[^\d+]/g, '');
  if (!raw.startsWith('+')) return { region: '', code: '', local: raw };
  const codes = [...new Set(DIAL_COUNTRIES.map(country => country.dial))].sort((a, b) => b.length - a.length);
  const code = codes.find(dial => raw.startsWith(dial));
  if (code) return { region: dialCountryFor(code, preferRegion)?.region ?? 'other', code, local: raw.slice(code.length) };
  return { region: 'other', code: raw.slice(0, 4), local: raw.slice(4) };
}

/**
 * The whole number from its parts. With a country picked, the "0" people write
 * in front of a number at home ("0812…") is not part of it abroad: left in, a
 * WhatsApp link to the number does not open. Italy alone keeps its zero.
 */
export function joinPhone(parts: Parts): string {
  if (!parts.local) return '';
  const local = parts.code && parts.code !== '+' && parts.code !== '+39' ? parts.local.replace(/^0+(?=\d)/, '') : parts.local;
  return `${parts.code}${local}`;
}

/** What the short country button reads: the region's two letters and its code, "ID +62"; "Country" before one is picked. */
export function countryButtonWords(parts: Pick<Parts, 'region' | 'code'>): { region: string; code: string } {
  if (parts.region === 'other') return { region: '', code: 'Other' };
  if (!parts.region) return { region: '', code: 'Country' };
  return { region: parts.region, code: parts.code };
}

export function PhoneNumberInput({
  id, value, onChange, label = 'Phone number', required, disabled, autoFocus, placeholder = '812 345 678', className = '', describedBy, invalid, openOn,
}: {
  id?: string;
  value: string;
  onChange: (whole: string) => void;
  /** The accessible name of the number box. */
  label?: string;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
  describedBy?: string;
  invalid?: boolean;
  /** The country the field opens on when it is known (a table's own country on its seat form); otherwise the browser's region. */
  openOn?: DialCountry | null;
}) {
  const guess = openOn ?? guessDialCountry();
  const [parts, setParts] = useState<Parts>(() => {
    const split = splitPhone(value, guess?.region);
    if (!value && guess) return { region: guess.region, code: guess.dial, local: '' };
    return split;
  });
  const emitted = useRef(joinPhone(parts));
  // A value set from outside (an account's saved number arriving) replaces the parts.
  useEffect(() => {
    if (value === emitted.current) return;
    const split = splitPhone(value, guess?.region);
    emitted.current = value;
    setParts(prev => (value ? split : { ...prev, local: '' }));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (next: Parts) => {
    setParts(next);
    const whole = joinPhone(next);
    emitted.current = whole;
    onChange(whole);
  };

  return (
    <div className={`flex border border-tea-border rounded-[var(--radius-control)] overflow-hidden bg-tea-bg focus-within:border-tea-gold transition-colors ${className}`}>
      {/* The country as a short button, "ID +62", so the number keeps the width on a phone.
          The picker itself lies over it unseen and opens with the whole names. */}
      <div className="relative flex shrink-0 items-center gap-1.5 border-r border-tea-border pl-3 pr-2 text-ui-14 text-tea-text" data-phone-country>
        <span aria-hidden="true" className="flex items-baseline gap-1.5 whitespace-nowrap">
          {countryButtonWords(parts).region && <span className="text-ui-11 font-semibold uppercase tracking-[0.08em] text-tea-text-sec">{countryButtonWords(parts).region}</span>}
          <span className="tabular-nums lining-nums">{countryButtonWords(parts).code}</span>
        </span>
        <ChevronDown aria-hidden="true" size={14} strokeWidth={1.75} className="text-tea-text-sec" />
        <select
          value={parts.region}
          disabled={disabled}
          onChange={(event) => {
            const region = event.target.value;
            const country = DIAL_COUNTRIES.find(item => item.region === region);
            change({ ...parts, region, code: country ? country.dial : region === 'other' ? '+' : '' });
          }}
          aria-label="Country"
          className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0 disabled:cursor-default"
        >
          <option value="">Country</option>
          {DIAL_COUNTRIES.map(country => (
            <option key={country.region} value={country.region}>{country.name} {country.dial}</option>
          ))}
          <option value="other">Another code</option>
        </select>
      </div>
      {parts.region === 'other' && (
        <input
          type="tel"
          value={parts.code}
          disabled={disabled}
          onChange={(event) => {
            const cleaned = event.target.value.replace(/[^\d+]/g, '');
            change({ ...parts, code: cleaned.startsWith('+') ? cleaned : `+${cleaned}` });
          }}
          placeholder="+"
          autoComplete="tel-country-code"
          aria-label="Country code"
          className="bg-tea-bg text-tea-text text-ui-14 px-3 py-2.5 border-r border-tea-border focus:outline-none shrink-0 w-[72px]"
        />
      )}
      <input
        id={id}
        type="tel"
        inputMode="tel"
        value={parts.local}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(event) => {
          // A whole number typed or pasted with its "+" picks its own country.
          const typed = event.target.value.trim();
          if (typed.startsWith('+')) change(splitPhone(typed, guess?.region));
          else change({ ...parts, local: typed.replace(/\D/g, '') });
        }}
        placeholder={placeholder}
        autoComplete="tel-national"
        required={required}
        aria-required={required}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        aria-label={label}
        className="flex-1 min-w-0 px-3 py-2.5 bg-tea-bg text-tea-text text-ui-14 placeholder:text-tea-text-dim focus:outline-none"
      />
    </div>
  );
}

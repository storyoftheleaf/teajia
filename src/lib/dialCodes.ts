// Country calling codes for a phone number typed on the site, so a guest from
// anywhere picks their country instead of typing a code (Adrian, 2026-12-02:
// "phone can be anywhere to have selector"). One list for every phone field.

export type DialCountry = { region: string; name: string; dial: string };

export const DIAL_COUNTRIES: DialCountry[] = [
  { region: 'ID', name: 'Indonesia', dial: '+62' },
  { region: 'AU', name: 'Australia', dial: '+61' },
  { region: 'AT', name: 'Austria', dial: '+43' },
  { region: 'BE', name: 'Belgium', dial: '+32' },
  { region: 'BR', name: 'Brazil', dial: '+55' },
  { region: 'CA', name: 'Canada', dial: '+1' },
  { region: 'CN', name: 'China', dial: '+86' },
  { region: 'CZ', name: 'Czechia', dial: '+420' },
  { region: 'DK', name: 'Denmark', dial: '+45' },
  { region: 'FI', name: 'Finland', dial: '+358' },
  { region: 'FR', name: 'France', dial: '+33' },
  { region: 'DE', name: 'Germany', dial: '+49' },
  { region: 'GR', name: 'Greece', dial: '+30' },
  { region: 'HK', name: 'Hong Kong', dial: '+852' },
  { region: 'IN', name: 'India', dial: '+91' },
  { region: 'IE', name: 'Ireland', dial: '+353' },
  { region: 'IL', name: 'Israel', dial: '+972' },
  { region: 'IT', name: 'Italy', dial: '+39' },
  { region: 'JP', name: 'Japan', dial: '+81' },
  { region: 'KR', name: 'South Korea', dial: '+82' },
  { region: 'MY', name: 'Malaysia', dial: '+60' },
  { region: 'MX', name: 'Mexico', dial: '+52' },
  { region: 'NL', name: 'Netherlands', dial: '+31' },
  { region: 'NZ', name: 'New Zealand', dial: '+64' },
  { region: 'NO', name: 'Norway', dial: '+47' },
  { region: 'PH', name: 'Philippines', dial: '+63' },
  { region: 'PL', name: 'Poland', dial: '+48' },
  { region: 'PT', name: 'Portugal', dial: '+351' },
  { region: 'RU', name: 'Russia', dial: '+7' },
  { region: 'SG', name: 'Singapore', dial: '+65' },
  { region: 'ZA', name: 'South Africa', dial: '+27' },
  { region: 'ES', name: 'Spain', dial: '+34' },
  { region: 'SE', name: 'Sweden', dial: '+46' },
  { region: 'CH', name: 'Switzerland', dial: '+41' },
  { region: 'TW', name: 'Taiwan', dial: '+886' },
  { region: 'TH', name: 'Thailand', dial: '+66' },
  { region: 'TR', name: 'Türkiye', dial: '+90' },
  { region: 'UA', name: 'Ukraine', dial: '+380' },
  { region: 'AE', name: 'United Arab Emirates', dial: '+971' },
  { region: 'GB', name: 'United Kingdom', dial: '+44' },
  { region: 'US', name: 'United States', dial: '+1' },
  { region: 'VN', name: 'Vietnam', dial: '+84' },
];

/** The country a phone field opens on: the browser's own region, else none. */
export function guessDialCountry(languages: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]): DialCountry | null {
  for (const tag of languages) {
    const region = tag.split('-')[1]?.toUpperCase();
    const match = region ? DIAL_COUNTRIES.find(country => country.region === region) : undefined;
    if (match) return match;
  }
  return null;
}

/** The listed country for a code, preferring the region when two share it (+1). */
export function dialCountryFor(dial: string, region?: string | null): DialCountry | null {
  const matches = DIAL_COUNTRIES.filter(country => country.dial === dial);
  return matches.find(country => country.region === region) ?? matches[0] ?? null;
}

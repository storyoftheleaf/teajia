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

// The time zones of the listed countries, so a table's own zone names its
// country. A zone not here (or one two countries share) names none.
const ZONE_REGIONS: Record<string, string> = {
  'Asia/Jakarta': 'ID', 'Asia/Pontianak': 'ID', 'Asia/Makassar': 'ID', 'Asia/Jayapura': 'ID',
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Brisbane': 'AU', 'Australia/Perth': 'AU',
  'Australia/Adelaide': 'AU', 'Australia/Darwin': 'AU', 'Australia/Hobart': 'AU',
  'Europe/Vienna': 'AT', 'Europe/Brussels': 'BE',
  'America/Sao_Paulo': 'BR', 'America/Manaus': 'BR', 'America/Bahia': 'BR', 'America/Fortaleza': 'BR', 'America/Recife': 'BR',
  'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Winnipeg': 'CA',
  'America/Halifax': 'CA', 'America/St_Johns': 'CA', 'America/Regina': 'CA',
  'Asia/Shanghai': 'CN', 'Asia/Urumqi': 'CN', 'Europe/Prague': 'CZ', 'Europe/Copenhagen': 'DK', 'Europe/Helsinki': 'FI',
  'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Athens': 'GR', 'Asia/Hong_Kong': 'HK',
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Europe/Dublin': 'IE', 'Asia/Jerusalem': 'IL', 'Europe/Rome': 'IT',
  'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Kuching': 'MY',
  'America/Mexico_City': 'MX', 'America/Cancun': 'MX', 'America/Monterrey': 'MX', 'America/Tijuana': 'MX',
  'Europe/Amsterdam': 'NL', 'Pacific/Auckland': 'NZ', 'Europe/Oslo': 'NO', 'Asia/Manila': 'PH', 'Europe/Warsaw': 'PL',
  'Europe/Lisbon': 'PT', 'Atlantic/Madeira': 'PT', 'Atlantic/Azores': 'PT',
  'Europe/Moscow': 'RU', 'Asia/Yekaterinburg': 'RU', 'Asia/Novosibirsk': 'RU', 'Asia/Vladivostok': 'RU',
  'Asia/Singapore': 'SG', 'Africa/Johannesburg': 'ZA', 'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES',
  'Europe/Stockholm': 'SE', 'Europe/Zurich': 'CH', 'Asia/Taipei': 'TW', 'Asia/Bangkok': 'TH', 'Europe/Istanbul': 'TR',
  'Europe/Kyiv': 'UA', 'Europe/Kiev': 'UA', 'Asia/Dubai': 'AE', 'Europe/London': 'GB',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US',
  'America/Phoenix': 'US', 'America/Anchorage': 'US', 'Pacific/Honolulu': 'US', 'America/Detroit': 'US',
  'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN',
};

/**
 * The country a table is in, for the phone field of its seat form: the shop's
 * own country when it names one (a code or a name), else the country of the
 * table's time zone. Null when neither names a listed country.
 */
export function dialCountryForTable(table: { country?: string | null; timezone?: string | null }): DialCountry | null {
  const named = table.country?.trim().toLowerCase();
  const byName = named ? DIAL_COUNTRIES.find(country => country.region.toLowerCase() === named || country.name.toLowerCase() === named) : undefined;
  if (byName) return byName;
  const region = table.timezone ? ZONE_REGIONS[table.timezone.trim()] : undefined;
  return DIAL_COUNTRIES.find(country => country.region === region) ?? null;
}

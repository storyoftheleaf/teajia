/** Customer delivery postage is separate from the shop's inbound freight. */
export interface UsShippingAddress { street: string; city: string; state: string; postcode: string }
const US_STATES: Record<string, string> = Object.fromEntries(
  ('AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|'
  + 'AS American Samoa|GU Guam|MP Northern Mariana Islands|PR Puerto Rico|VI US Virgin Islands|AA Armed Forces Americas|AE Armed Forces Europe|AP Armed Forces Pacific')
    .split('|').map(entry => [entry.slice(3).toUpperCase(), entry.slice(0, 2)]),
);
const STATE_CODES = new Set(Object.values(US_STATES));

/**
 * The two-letter code for a state typed or filled in as its code or its whole
 * name; null when it is neither. A phone's autofill gives the whole name, and
 * cutting that to two letters sent Maine to Massachusetts.
 */
export function usStateCode(typed: string): string | null {
  const said = typed.trim().replace(/\./g, '').replace(/\s+/g, ' ').toUpperCase();
  if (STATE_CODES.has(said)) return said;
  return US_STATES[said] ?? (said === 'WASHINGTON DC' || said === 'WASHINGTON, DC' ? 'DC' : null);
}
export function validateUsShippingAddress(address: UsShippingAddress): Record<string, string> {
  const errors: Record<string, string> = {};
  if (address.street.trim().length < 3 || address.street.trim().length > 300) errors.address = 'Enter your street address, including apartment or unit if needed.';
  if (!address.city.trim() || /[,\r\n]/.test(address.city) || address.city.trim().length > 100) errors.location = 'Enter your city.';
  if (!usStateCode(address.state)) errors.state = 'Enter your US state, for example California or CA.';
  if (!/^\d{5}(-\d{4})?$/.test(address.postcode.trim())) errors.postcode = 'Enter a valid US ZIP code.';
  return errors;
}
export function formatUsShippingAddress(address: UsShippingAddress): string {
  return `${address.street.trim()}\n${address.city.trim()}, ${usStateCode(address.state) ?? address.state.trim()} ${address.postcode.trim()}\nUnited States`;
}

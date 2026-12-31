import { guessDialCountry } from './dialCodes';
import { useAppStore } from './store';

/** Every country a parcel can be sent to, by its two letters. The browser knows their names. */
const CODES = 'AD AE AF AG AI AL AM AO AR AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FK FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GW GY HK HN HR HT HU ID IE IL IM IN IQ IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MK ML MM MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PS PT PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');

const names = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
export const countryName = (code: string): string => names?.of(code) ?? code;
/** As it reads inside a sentence: "from the United States". */
export const theCountry = (code: string): string =>
  /^(US|GB|AE|NL|PH|CZ|DO|BS|MV|KY|VG|TC|MH|CF|CD|CG|SB|KM|SC)$/.test(code) ? `the ${countryName(code)}` : countryName(code);
/** "only to the United States", for a seller who sends to a few places. */
export const goesOnlyTo = (codes: readonly string[]): string =>
  `only to ${codes.length > 1 ? `${codes.slice(0, -1).map(theCountry).join(', ')} and ` : ''}${theCountry(codes[codes.length - 1])}`;
export const COUNTRIES: ReadonlyArray<{ code: string; name: string }> =
  CODES.map(code => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name));

/** Where this person has things sent: what they chose once, or the browser's own guess until they do. */
export function useShipCountry(): [string | null, (code: string) => void] {
  const chosen = useAppStore(state => state.shipCountry);
  const choose = useAppStore(state => state.setShipCountry);
  return [chosen ?? guessDialCountry()?.region ?? null, choose];
}

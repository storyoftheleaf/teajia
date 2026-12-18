/**
 * Fills wisdomData.ts with the generated pages, claims and entries. Wisdom's own pages
 * import this file so the data is there on their first draw; the shop's tea
 * page reaches it only through loadWisdomData(), after the page is up.
 */
import { GENERATED_CLAIMS } from './generatedClaims';
import { GENERATED_ENTRIES } from './generatedEntries';
import { GENERATED_TEA_REFERENCE_REGISTRY } from './generatedPages';
import { provideWisdomData } from './wisdomData';

provideWisdomData(GENERATED_CLAIMS, GENERATED_TEA_REFERENCE_REGISTRY, GENERATED_ENTRIES);

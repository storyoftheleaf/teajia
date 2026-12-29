/** The words Tea Wisdom's search reads, brought in once the search is opened: every page's claims, the bush stories and the glossary. */
import { buildWisdomIndex, type BushStory, type WisdomIndex } from './wisdomSearch';
import { BUSH_FILES } from './bushStories';
import * as wisdom from './wisdomData';

/** Every bush with a story, by the type page it opens on. */
export async function loadBushStories(): Promise<BushStory[]> {
  const lists = await Promise.all(Object.entries(BUSH_FILES).map(async ([typeId, load]) => {
    const file: { common: ReadonlyArray<Omit<BushStory, 'typeId'>>; rarer?: ReadonlyArray<Omit<BushStory, 'typeId'>> } = await load();
    return [...file.common, ...(file.rarer ?? [])].map(bush => ({ ...bush, typeId }));
  }));
  return lists.flat();
}

let loading: Promise<WisdomIndex> | null = null;
export function loadWisdomIndex(): Promise<WisdomIndex> {
  loading ??= Promise.all([loadBushStories(), import('../../data/glossary'), wisdom.loadWisdomData()])
    .then(([stories, glossary]) => buildWisdomIndex(wisdom.GENERATED_TEA_REFERENCE_PAGES, wisdom.GENERATED_CLAIMS, stories, glossary.GLOSSARY_TERMS))
    .catch(error => { loading = null; throw error; });
  return loading;
}

/** The words Tea Wisdom's search reads, brought in once the search is opened: every page's claims, the bush stories and the glossary. */
import { buildWisdomIndex, type BushStory, type WisdomIndex } from './wisdomSearch';
import * as wisdom from './wisdomData';

type Told = Omit<BushStory, 'typeId'>;
const of = (typeId: string, bushes: readonly Told[]): BushStory[] => bushes.map(bush => ({ ...bush, typeId }));

/** Every bush with a story, by the type page it opens on (`StrainNames`). */
export async function loadBushStories(): Promise<BushStory[]> {
  const [yancha, dancong, baicha, minnan, taiwan] = await Promise.all([
    import('../../../data/tea-wisdom-source/yancha-stories.json'),
    import('../../../data/tea-wisdom-source/dancong-stories.json'),
    import('../../../data/tea-wisdom-source/baicha-stories.json'),
    import('../../../data/tea-wisdom-source/minnan-stories.json'),
    import('../../../data/tea-wisdom-source/taiwan-stories.json'),
  ]);
  return [
    ...of('yancha', [...yancha.default.common, ...yancha.default.rarer]),
    ...of('dancong', [...dancong.default.common, ...dancong.default.rarer]),
    ...of('tieguanyin', [...minnan.default.common, ...minnan.default.rarer]),
    ...of('fujian-white', baicha.default.common), ...of('yunnan-white', baicha.default.rarer),
    ...of('taiwan-oolong', [...taiwan.default.common, ...taiwan.default.rarer]),
  ];
}

let loading: Promise<WisdomIndex> | null = null;
export function loadWisdomIndex(): Promise<WisdomIndex> {
  loading ??= Promise.all([loadBushStories(), import('../../data/glossary'), wisdom.loadWisdomData()])
    .then(([stories, glossary]) => buildWisdomIndex(wisdom.GENERATED_TEA_REFERENCE_PAGES, wisdom.GENERATED_CLAIMS, stories, glossary.GLOSSARY_TERMS))
    .catch(error => { loading = null; throw error; });
  return loading;
}

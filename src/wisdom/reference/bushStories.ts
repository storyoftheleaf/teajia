/**
 * Which bush stories each tea type's page opens on, and the address of one of them. Read by
 * the list on the type page (`StrainNames`), the search and the front page's stories.
 */

/** A bush's id in `?name=`. */
export const bushId = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const bushHref = (typeId: string, name: string) => `/wisdom/type/${typeId}?name=${bushId(name)}`;

/** The story file of each type, cut to the lists that type shows (the white teas share one file). */
export const BUSH_FILES = {
  yancha: async () => (await import('../../../data/tea-wisdom-source/yancha-stories.json')).default,
  dancong: async () => (await import('../../../data/tea-wisdom-source/dancong-stories.json')).default,
  tieguanyin: async () => (await import('../../../data/tea-wisdom-source/minnan-stories.json')).default,
  'fujian-white': async () => ({ ...(await import('../../../data/tea-wisdom-source/baicha-stories.json')).default, rarer: undefined }),
  'yunnan-white': async () => ({ common: (await import('../../../data/tea-wisdom-source/baicha-stories.json')).default.rarer }),
  'taiwan-oolong': async () => (await import('../../../data/tea-wisdom-source/taiwan-stories.json')).default,
};

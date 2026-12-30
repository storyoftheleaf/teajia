/**
 * What a Wisdom page opens on (Adrian, 2026-12-29, "the way in"): the one story that
 * sits right under its name, one line in italics over it, and a tea type's facts in brief.
 *
 * `lead` names the section to open on; without it the page opens on its own legend or
 * history, and a page with neither on its first section. A tea family opens on what it
 * is, for the person who arrives knowing nothing. `line` is a sentence off the
 * page itself, or a plant's teaser from data/tea-wisdom-source/*-stories.json, never
 * written here. `facts` are [label, words] pairs, the words again the page's own.
 * pageLeads.test.ts holds all three to the text.
 */
import type { PublicReferenceStatement } from '../receiving/previewImporter';

export interface PageLead {
  lead?: string;
  line?: string;
  facts?: [label: string, words: string][];
}

/** The section keys that tell a story, the first kind found leading. */
const STORY_KEYS = [/(^|-)(legend|story)$/, /^history$/, /-history$/, /^names?$/, /-name$/];
const isStory = (key: string) => STORY_KEYS.some(pattern => pattern.test(key));

/** The section a page opens on, from its keys in page order. */
export function leadKey(pageId: string, keys: readonly string[]): string | undefined {
  const chosen = PAGE_LEADS[pageId]?.lead;
  if (chosen && keys.includes(chosen)) return chosen;
  for (const pattern of STORY_KEYS) {
    const key = keys.find(candidate => pattern.test(candidate));
    if (key) return key;
  }
  return keys[0];
}

const keyOf = (fact: Pick<PublicReferenceStatement, 'id'>) => fact.id.slice(fact.id.indexOf(':') + 1);

/** A page's statements as the one it opens on, then the rest with its other stories first. */
export function splitLead<T extends Pick<PublicReferenceStatement, 'id'>>(pageId: string, facts: readonly T[]): { lead: T | undefined; rest: T[] } {
  const key = leadKey(pageId, facts.map(keyOf));
  const lead = facts.find(fact => keyOf(fact) === key);
  const others = facts.filter(fact => fact !== lead);
  return { lead, rest: [...others.filter(fact => isStory(keyOf(fact))), ...others.filter(fact => !isStory(keyOf(fact)))] };
}

export const PAGE_LEADS: Record<string, PageLead> = {
  '7572': { line: 'Two cakes in the same wrapper could be full of buds or full of big leaves.' },
  'aged-tea': { lead: 'shop-story', line: 'The factory forgot to print it.' },
  'ailao-mountain': { line: 'She melts brown sugar and pine resin over the coals until they bubble.' },
  'anhua-dark': { facts: [['Home', 'Anhua County'], ['River', 'The Zi river'], ['Became an official tea', 'In 1595']] },
  'ba-xian': { line: 'Eight immortals, one sea, and a paper donkey.' },
  'bai-hao-yin-zhen': { facts: [['Picked as', 'The unopened leaf bud'], ['Bush', 'The Da Bai family'], ['Home', 'Fuding and Zhenghe']] },
  'bai-ji-guan': { line: 'The legend of a white pheasant who fought an eagle for her chicks.' },
  'bai-mu-dan': { facts: [['Picked as', 'A bud together with the one or two young leaves below it'], ['Bushes', 'Fuding Da Bai']] },
  'bai-wen': { line: 'The name is the white egret of the paddy fields.' },
  'hua-juan': { lead: 'basket-name', line: 'It took the collectors close to ten years to find out.' },
  'jingyang-fu': { lead: 'trial-story', line: 'Without Jingyang’s water, it can’t be made.' },
  'tuo-cha': { line: 'The finest went on the face of the tuo, the middling inside it, and the coarsest at the bottom.' },
  yongde: { line: 'Three friends from Mengban had no work, so they went to Burma and got jobs growing hemp.' },
  jiangcheng: { line: 'They had a lion cut from stone and set it on the ridge above the town, to press down everyone else.' },
  'ya-bao': { line: 'He watched dealers take buds that had already been brewed, spread them out to dry, and mix them in with the new ones.' },
  'xiao-ye-zhong': { line: 'One day a tea man was brewing old tree Mansong, and a single bud slipped into the serving jug.' },
  'mengku-township-lincang': { line: 'There is an old way of picking there that takes a lifetime to show.' },
  lincang: { line: 'For most of the last century you could drink one and never be told.' },
  'bamboo-tube': { line: 'He still had the tube his wife gave him when they were courting, 33 years before.' },
  'ban-tian-yao': { line: 'The legend of a hawk who dropped a shining stone halfway up a cliff.' },
  banzhang: { line: 'Not long ago the tea was worth very little.' },
  'bei-dou': { line: 'A scientist sent to grow rice, who is said to have climbed the peak three times to save a bush.' },
  'ben-shan': { line: '“It grew on this very hill,” the villagers said, and that became its name.' },
  'bi-luo-chun': { facts: [['Home', 'The Dongting hills'], ['Leaf', 'Tight little spirals'], ['The name reads as', 'Green snail spring']] },
  'bulang-mountain': { line: "So he left them tea, because their children's children would never use it all up." },
  'camphor-aroma': { line: 'He had no proof. He said he could smell it.' },
  'cha-wang-shu': { line: 'Each clump is one old tree that came up again from under the ground.' },
  'china-national-tea-corporation': { line: 'It came out of a newspaper competition.' },
  'cui-yu': { line: "Bush number 2029, usually said to be named for the breeder's mother." },
  'da-hong-pao': { line: "They say a sick student was cured with this tea, and came back in the top scholar's red robe to thank the bush." },
  'da-wu-ye': { line: 'The plain one nearly every family drinks, and an older namesake that may be another tea.' },
  'da-xue-shan': { line: 'In 1997 there was a drought. The bamboo dried up and died, and gaps opened.' },
  dali: { line: 'At that moment, the story goes, the horse neighed and the tea tree burst into flower.' },
  dancong: { lead: 'mother-tree-history', line: 'The old tea of the mountain was called bird-beak tea, and later Shuixian.', facts: [['Home', 'Phoenix Mountain'], ['Best known peak', 'Wudong'], ['Leaf', 'A long strip, twisted tight, dark and glossy']] },
  dark: { lead: 'definition' },
  'dian-hong': { facts: [['Home', 'Fengqing County'], ['Trees', 'The province’s large-leaf tea trees'], ['Mark of the style', 'Golden buds']] },
  'dong-ding': { lead: 'name', facts: [['Home', 'Lugu in Nantou'], ['Classic bush', 'Green Heart oolong'], ['Leaf', 'Tight, partly rounded pellets']] },
  'dong-fang-hong': { line: "A love song that became Mao's anthem, and a tree that took the name." },
  'enshi-yulu': { line: 'Yu lü became yu lu, jade dew.' },
  fengqing: { line: 'He came to a small place above the Lancang river, in what is now Fengqing, and found a bed.' },
  'fo-shou': { line: 'The tale of a monk who set a shoot of tea into a citron tree.' },
  'fu-an-da-bai': { line: 'People called it emperor tea, and we found no record of which emperor.' },
  'fuding-da-bai': { line: 'The legend of an indigo girl who saved the children of the villages, and became a goddess.' },
  'fuding-da-hao': { line: 'Its name first meant the big one. Now it means the downy one, and both are true.' },
  'fujian-white': { facts: [['Leading counties', 'Fuding and Zhenghe'], ['Mountain', 'Taimu Mountain']] },
  gaba: { facts: [['Began in', 'Japan'], ['Made as', 'Green, oolong or red tea']] },
  genmaicha: { facts: [['Made of', 'Japanese green tea blended with roasted rice'], ['Leaf', 'Bancha or sencha']] },
  'ginseng-oolong': { facts: [['Leaf', 'A ball rolled oolong wearing a coating'], ['Also called', 'Lan Gui Ren']] },
  'golden-flower': { line: 'The people of Jingyang were sure it could be done nowhere else, and they gave three reasons.' },
  'greater-yiwu': { line: '"My friend said it was Song Pin Hao. But at the time, that didn\'t mean anything to me."' },
  green: { lead: 'definition' },
  'gu-hua-cha': { line: 'When the rice came into flower the tea trees put out new shoots, so the tea was called grain flower.' },
  guafengzhai: { line: 'Down in Yiwu, people said the tea from Guafengzhai had a special Yao flavour.' },
  'gui-hua-xiang': { line: 'They say a man on the moon has been chopping at the same tree for over a thousand years.' },
  gunpowder: { lead: 'dyed-green', line: 'The people there did not colour the tea they drank themselves.' },
  gushu: { lead: 'definition', line: "A 200-year-old tree was planted when emperors still drank Yiwu's tea. It doesn't need the extra zero." },
  gyokuro: { facts: [['Shaded for', 'About three weeks'], ['Home', 'Yame in Fukuoka'], ['Name', 'Jade dew']] },
  'ha-gu-lao': { line: 'Some say she swallowed the medicine against death, and turned into a toad.' },
  'hai-di-lao-zhen': { line: "The Monkey King's needle, and a tea that was nearly lost like one." },
  hekai: { line: 'The Lahu say their god Esha brought the first people out of a gourd.' },
  hojicha: { facts: [['Began', 'Kyoto around 1920'], ['Base', 'Bancha'], ['Liquor', 'Reddish brown']] },
  'huang-guan-yin': { line: 'No legend of its own, but two parents who each have one.' },
  'huang-jin-gui': { line: 'A bride is said to have carried it to her new home, tied with red thread.' },
  'huang-pian': { line: 'They are picked out of the good tea one by one with chopsticks, because they spoil the look of it.' },
  'huang-zhi-xiang': { line: "The fruit of this flower once coloured the emperor's robes." },
  'huangshan-maofeng': { facts: [['Home', 'The Yellow Mountain country of southern Anhui'], ['Picked as', 'A spring bud with the young leaf beside it']] },
  'huoshan-huangya': { facts: [['Home', 'Huoshan county in western Anhui'], ['Picked', 'Early April']] },
  'jiang-hua-xiang': { line: 'Women carried secret messages through a war inside this flower.' },
  'jilong-kan': { line: 'A tree that grew in the shape of a chicken coop.' },
  'jin-jun-mei': { facts: [['Home', 'Tongmu in the Wuyi mountains'], ['Picked as', 'Buds alone'], ['Dried', 'Without pine smoke']] },
  'jin-mu-dan': { line: 'In the legend an empress orders every flower to bloom in winter, and the peony will not.' },
  'jin-xuan': { line: "Bush number 2027, usually said to be named for the breeder's grandmother." },
  jinggu: { line: 'When a horse stumbled on a mountain path, the balls fell out and rolled down the cliff.' },
  'jinggu-da-bai': { line: 'Seeds said to have been carried home hidden in a bamboo pole.' },
  jingmai: { line: 'So I leave you tea trees, and your children’s children will never use them up.' },
  'jinuo-mountain': { line: 'He gave them a handful of tea seed to live on.' },
  'ju-duo-zai': { line: 'A cut hand, a blade of grass, and the legend of the first saw.' },
  'junshan-island-hunan': { line: 'When news came that he had died, their tears mottled the bamboo, and they died of grief.' },
  'junshan-yinzhen': { line: 'There is never much of it.', facts: [['Home', 'An island in Dongting Lake'], ['Picked as', 'Buds that have not yet opened']] },
  keemun: { facts: [['Home', 'Qimen county'], ['Leaf', 'Thin, tight, dark strips']] },
  'korean-green-tea': { line: 'He only wants the tea, and Choui is behind on it.' },
  'kunlu-mountain': { line: 'Nobody could pick there until the tribute tea was made.' },
  'kunming-tea-factory': { line: 'The company crossed him off, because his family had owned a shop and that made him a capitalist.' },
  'lao-man-e': { line: 'A whole load of tea, about fifty kilos, bought one kilo of salt.' },
  'lao-xian-weng': { line: 'A boy was to die at nineteen. Two old men were playing a board game.' },
  lapsang: { line: 'A smoky tea scents whatever is near it.', facts: [['Home', 'Tongmu, in the Wuyi mountains'], ['Dried over', 'A fire of local pine'], ['Unsmoked beside it', 'From about 2005']] },
  'lei-kou-chai': { line: 'The thunder god is said to strike at something hiding in the tree.' },
  'ling-tou-dancong': { line: 'The odd one out on a hillside, the tea it became, and a mother tree that went missing.' },
  'liu-an': { lead: 'parcel-story', line: 'He never stopped thinking about the tea.', facts: [['Home', 'Qimen County'], ['Bush', 'The local small-leaf Qimen bush'], ['Packed in', 'Small bamboo baskets']] },
  'liu-bao': { lead: 'nanyang-trade-history', line: "Their thirst for it is what built Liu Bao's export trade.", facts: [['Home', 'The town of Liubao'], ['Went to', 'The tin mines of Malaysia']] },
  longjing: { facts: [['Home', 'The hills round West Lake'], ['Leaf', 'Straight, smooth, flat blades'], ['Name', 'Dragon Well']] },
  'luan-guapian': { facts: [['Home', "The hills of Lu'an in western Anhui"], ['Picked as', 'Single leaves, with neither bud nor stem'], ['Name', 'Melon seed pieces']] },
  'lushan-yunwu': { lead: 'monks', line: 'Birds are said to have brought the first seeds and dropped them among the rocks.' },
  mansong: { line: 'So the farmers cut down their tea trees and set fire to them.' },
  manzhuan: { line: 'There is a saying about it: half of a Yiwu cake is Manzhuan tea.' },
  'mao-xie': { line: 'A man went out to buy cloth and came home with a hundred tea plants.' },
  matcha: { facts: [['Ground from', 'Tencha'], ['Old names for it', 'Uji near Kyoto and Nishio in Aichi']] },
  'mei-zhan': { line: 'They say a man was asked for a name he did not know, and read one off the door.' },
  'mengding-ganlu-green': { facts: [['Home', "Meng Mountain at Ya'an in Sichuan"], ['Name', 'Sweet dew of Mengding'], ['Leaf', 'Small, curled and thick with down']] },
  'mengding-huangya': { facts: [['Home', "Meng Mountain at Ya'an in Sichuan"], ['Picked as', 'Single buds'], ['Leaf', 'Flat and even']] },
  'menghai-county': { line: "The factory's rolling machine was turned by an ox." },
  'menghai-tea-factory': { lead: 'maker-history' },
  'mengku-da-ye-zhong': { line: 'The story says that it was smuggled in.' },
  mengsong: { line: 'In 2009 some visitors walking there saw something move in a tree.' },
  'mi-lan-xiang': { line: 'It was called sweet potato tea first. The finer name may be a slip of the brush.' },
  'mo-li-xiang-dancong': { line: 'A folk song about a girl who decides not to pick the flower.' },
  'mushroom-tuo': { line: 'For almost twenty years no hearts were pressed.' },
  myanmar: { line: 'One hand is lat-ta-phet, and that is how the leaf got its name.' },
  naka: { line: 'On the rocky peaks of Mengsong, old tea trees grow straight out of cracks in the stone.' },
  'nannuo-mountain': { line: 'For the Hani, tea belongs to the whole of life.' },
  'northern-vietnam-highlands': { line: "The village's visitors' book is said to record that he had been to 120 tea-growing countries and had seen no trees like these." },
  oolong: { lead: 'definition' },
  'oriental-beauty': { facts: [['Home', 'Hsinchu and Miaoli'], ['Picked as', 'A bud with two leaves'], ['Bitten by', 'A small leafhopper']] },
  pasha: { line: 'They bent the top branches over and tied them to the branches underneath.' },
  phongsali: { line: 'When the French drew their border, the trees ended up in another country.' },
  'po-tou': { line: 'A name that keeps its secret.' },
  'pu-er-city-yunnan': { line: 'They set out for Beijing with 124 horses, forty-three handlers and six caravan leaders.' },
  puer: { lead: 'identity' },
  'qi-dan': { line: 'The bush the monks are said to have shown visitors, to keep the real Da Hong Pao safe.' },
  'qi-lan': { line: 'A bush beside a village well, with pale shoots and a smell of orchids.' },
  'qi-zi-bing': { line: "Pu'er is easy to fake because so much of it is a name on paper." },
  'qing-xin': { line: 'A village paid for its schoolteacher to cross the sea, and they say he came home with 36 plants.' },
  'qing-xin-da-mao': { line: 'They say a farmer sold his insect-bitten tea at a good price, and the neighbours said he was bragging.' },
  'qing-zhuan': { facts: [['Home', 'Chibi, in the south of the province'], ['Leaf', 'Pile fermented before it is pressed']] },
  'que-she': { line: "A leaf like a sparrow's tongue, and the tale of a bush that slept through spring." },
  red: { lead: 'definition' },
  'red-oolong': { line: 'Many tea makers did not want it.', facts: [['Home', 'Taitung'], ['Leaf', 'Round, glossy, nearly black balls'], ['Liquor', 'Orange-red']] },
  'rou-gui': { line: 'They say someone wanted to call it Coiled Dragon, and a scholar said to name it for what is in the cup.' },
  'rou-gui-xiang': { line: 'The man who lived on cinnamon and kept changing colour.' },
  'rui-xiang': { line: 'An old book tells of a monk asleep on a rock, woken by a flower in his dream.' },
  ruicaokui: { facts: [['Home', 'The slopes of Ya Mountain'], ['Leaf', 'Straight and slim'], ['Name', 'The chief of auspicious plants']] },
  sencha: { facts: [['Leaf', 'Thin straight needles'], ['Grown', 'In the open, or shaded only briefly']] },
  'shai-hong': { facts: [['Trees', 'Yunnan’s large-leaf trees'], ['Dried', 'In the sun']] },
  'shan-qie-ye': { line: 'An emperor is said to have loved eggplant so much that he gave it a title.' },
  shou: { lead: 'definition', facts: [['Made by', 'A warm, damp pile'], ['In the pile', 'One to two months']] },
  'shou-mei': { facts: [['Picked as', 'Larger, more mature leaf'], ['Name', 'Long life eyebrow']] },
  'shui-jin-gui': { line: 'One bush slid down a cliff in the rain, and two owners went to court over it.' },
  'shui-xian': { line: 'They say it was found by a cave named for an immortal, and a fallen wall showed people how to grow more.' },
  'si-ji-chun': { line: 'Nobody bred it. It turned up in a garden and would not stop sprouting.' },
  'sichuan-dark': { lead: 'tea-horse-road', facts: [['Home', "Ya'an in western Sichuan"], ['Pressed for', 'The Tibetan highlands'], ['Bricks', 'Kangzhuan and Jinjian']] },
  'small-yellow-mark': { line: "The yellow it is named after wasn't meant to be there." },
  'song-zhong': { line: 'The legend of a boy emperor on the run, a cave, and a spider who hid him.' },
  'suan-gan-cha': { line: 'You need a hammer to get a piece off.' },
  'tai-di-cha': { line: 'In 1938 he planted 100,000 tea plants on Nannuo Mountain, most of them in level rows along the slope.' },
  'taiping-houkui': { facts: [['Home', 'The Huangshan District of Anhui'], ['Leaf', 'Long, flat and straight']] },
  'taiwan-oolong': { facts: [['Main cultivar', 'Qingxin oolong'], ['Styles', 'High mountain tea, Dong Ding from Lugu in Nantou, Baozhong from the north, and Oriental Beauty from Hsinchu and Miaoli']] },
  'tea-heads': { line: 'In the great temples of the past, the monk who made the tea for everyone was called the cha tou, the tea head, and he made it by boiling.', facts: [['Made of', 'Dense clumps of leaf'], ['Share of a batch', '0.8 to 1.5 percent']] },
  'tie-bing': { line: 'So for nine years there was a Kunming Tea Factory that had closed and was still making tea.' },
  'tie-guan-yin': { line: "A farmer's dream or a scholar's garden: two stories, and a bush for each." },
  'tie-luo-han': { line: 'The legend of an arhat who flew home drunk from a feast and dropped a branch of tea.' },
  tieguanyin: { facts: [['Home', 'Anxi County in southern Fujian'], ['Leaf', 'Tight balls that open slowly in the cup'], ['Name', 'Iron and Guanyin, the bodhisattva of mercy']] },
  'tong-tian-xiang': { line: 'How people spoke to heaven before there was incense.' },
  tongqinghao: { line: "They named it Yong'an, eternal peace. A few years later a flood took it." },
  'tribute-tea': { line: 'Somewhere in Beijing, people drank it without ever knowing.' },
  'tuo-fu-hou': { line: "A tree's plain address, turned into a blessing by a pun." },
  'wangong-and-bohetang': { line: 'If you have had Yiwu tea from the deep forest, you may have been drinking Mansa.' },
  'wenshan-baozhong': { facts: [['Home', 'The hills south and east of Taipei'], ['Oxidation', 'Only 7 to 13 percent'], ['Leaf', 'Long twisted leaves']] },
  'wet-stored': { line: 'It stayed there much longer than he had planned. By the time it came out it was very good.' },
  white: { lead: 'definition' },
  'white-needle-golden-lotus': { line: 'The name had the colours on the wrong things.' },
  'wudong-mountain-chaozhou': { line: 'Near the top stand trees that are centuries old, grown tall.' },
  'wuliang-mountain': { line: 'The Yi who live on Wuliang keep count in families.' },
  'xiaguan-tea-factory': { line: "In a tea shop he saw a tea shaped like a bird's nest, and asked what it was." },
  'xiao-qing-gan': { line: 'He thought it was hot water for his tea, and he poured it into the pot.' },
  xigui: { line: 'Xigui is a Dai name, and it means the place where they twist hemp rope.' },
  'xing-ren-xiang': { line: 'The legend of a doctor who took his fee in apricot trees, with tigers to guard them.' },
  'xinyang-maojian': { facts: [['Home', 'Xinyang in the south of Henan'], ['Leaf', 'Thin, tight, round, straight strips']] },
  'xiong-di-zai': { line: 'Three brothers agreed to cut a tree in three. By morning it was dead.' },
  'ya-shi-xiang': { line: 'A grower afraid of losing his bush said it just smelled of duck shit.' },
  yabukita: { line: 'Every bush is a cutting of the same first plant.' },
  yancha: { lead: 'history-history', facts: [['Home', 'The Wuyi mountains'], ['Leaf', 'Long thin strips'], ['Finished with', 'A long charcoal roast']] },
  'ye-lai-xiang': { line: 'A singer faced death as a traitor. By her own account, a doll saved her.' },
  yellow: { lead: 'definition' },
  'yi-bang-village-yunnan': { line: 'War, disease and closed trade routes then emptied it.' },
  'yingde-red': { line: 'Many doubted it, because nobody had yet made it pay.' },
  'yu-lan-xiang': { line: 'The old women of Shanghai who sell a scent you wear on a button.' },
  'yunnan-white': { facts: [['Plants', 'Yunnan’s large-leaf tea plants'], ['Picked', 'Mostly picked in spring'], ['Buds', 'Large and silver-haired']] },
  'zhenghe-da-bai': { line: 'A wall fell on one tree, they say, and a farmer found he had dozens.' },
  'zhi-lan-xiang': { line: 'The legend of Confucius, turned away by every ruler, who stopped his carriage for a flower.' },
  'zhu-ye-dancong': { line: 'A poet who could live without meat, but not without bamboo.' },
  'zhuangyuan-hong': { line: 'The red a man wore when he came first in the whole empire.' },
  'zi-juan': { line: 'They called it Zi Jian, Purple Tip.' },
  'zong-suo-xie': { line: 'A third daughter, a rainstorm, and the cape she took off.' },
};

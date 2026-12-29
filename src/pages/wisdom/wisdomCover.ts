/**
 * The stories the Wisdom front page opens on. Kept here, apart from the story files, so the
 * page draws without them; wisdomSearch.test.ts holds every word to data/tea-wisdom-source.
 */
import { bushHref } from '../../wisdom/reference/bushStories';

export interface CoverStory { type: string; name: string; native: string; meaning: string; teaser: string }

export const COVER_STORY: CoverStory & { kick: string; button: string } = {
  type: 'yancha', name: 'Da Hong Pao', native: '大红袍', meaning: 'big red robe',
  kick: 'A legend of the Wuyi mountains',
  teaser: 'They say a sick student was cured with this tea, and came back in the top scholar’s red robe to thank the bush.',
  button: 'Read the legend of Da Hong Pao',
};

export const MORE_STORIES: readonly CoverStory[] = [
  { type: 'dancong', name: 'Ya Shi Xiang', native: '鸭屎香', meaning: 'duck shit', teaser: 'A grower afraid of losing his bush said it just smelled of duck shit.' },
  { type: 'yancha', name: 'Shui Jin Gui', native: '水金龟', meaning: 'golden water turtle', teaser: 'One bush slid down a cliff in the rain, and two owners went to court over it.' },
  { type: 'dancong', name: 'Lao Xian Weng', native: '老仙翁', meaning: 'the old immortal', teaser: 'A boy was to die at nineteen. Two old men were playing a board game.' },
];

export const storyHref = ({ type, name }: Pick<CoverStory, 'type' | 'name'>) => bushHref(type, name);

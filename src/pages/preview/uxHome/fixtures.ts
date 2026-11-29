// Fake shop for the home page UX preview. Invented teas, no real customer,
// invoice or stock. Shapes follow the public API rows the home page reads.

export const PREVIEW_TEAS = [
  { id: 'ux-tea-1', slug: 'ux-old-tree-red', product_name: 'Old Tree Red', given_name: 'Old Tree Red', type: 'Red', origin_region: 'Yunnan', origin_country: 'China', form: 'Loose', status: 'Active', stock_grams: 900, retail_price_per_gram_usd: 0.9, year: 2019, image_url: '/home/standin-tea.webp', description: 'Honey, dried plum and a long, quiet finish.' },
  { id: 'ux-tea-2', slug: 'ux-mountain-oolong', product_name: 'High Mountain Oolong', given_name: 'High Mountain Oolong', type: 'Oolong', origin_region: 'Alishan', origin_country: 'Taiwan', form: 'Loose', status: 'Active', stock_grams: 600, retail_price_per_gram_usd: 0.7, year: 2025, image_url: '', description: 'Orchid, cream and cool mountain air.' },
  { id: 'ux-tea-3', slug: 'ux-bamboo-sheng', product_name: 'Bamboo Wrapped Sheng', given_name: 'Bamboo Wrapped Sheng', type: 'Puer', origin_region: 'Lincang', origin_country: 'China', form: 'Cake', status: 'Active', stock_grams: 1400, retail_price_per_gram_usd: 1.1, year: 2016, image_url: '', description: 'Bright, bitter-sweet, with a camphor rise.' },
  { id: 'ux-tea-4', slug: 'ux-spring-green', product_name: 'Spring Green', given_name: 'Spring Green', type: 'Green', origin_region: 'Zhejiang', origin_country: 'China', form: 'Loose', status: 'Active', stock_grams: 300, retail_price_per_gram_usd: 0.5, year: 2026, image_url: '', description: 'Chestnut and fresh peas.' },
] as const;

/** Lina: a buyer who paid a WhatsApp invoice in November and never tapped Save. */
export const PREVIEW_RETURNING = {
  name: 'Lina',
  lastOrder: {
    when: '12 November',
    lines: [
      { teaId: 'ux-tea-1', grams: 50 },
      { teaId: 'ux-tea-2', grams: 25 },
    ],
  },
  nextSeat: { title: 'Sunday morning oolongs', when: 'Sunday 6 December, 9 am', where: 'Teajia Home, Ubud' },
} as const;

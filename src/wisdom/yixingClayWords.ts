/** What /wisdom/yixing-clay says about each clay, by the ids in yixingClays.ts. */
export interface YixingClayWords {
  opening: string;
  teas?: { label: string; text: string }[];
  sources: { name: string; href?: string }[];
}

export const YIXING_CLAY_WORDS: Record<string, YixingClayWords> = {
  "zi-ni": {
    opening: "In the ground it is not soft at all. It is a purple-brown rock. Left out in the weather for months it crumbles, and only then is it ground and wetted into clay. Under the microscope it is quartz sand, clay and mica in roughly equal parts. The grains stay in little clumps right through the fire, and leave two sizes of tiny hole, inside the clumps and between them. That is what people mean when they say a Yixing pot breathes.",
    teas: [
      { label: "Why", text: "Purple clay lets heat go more slowly than porcelain, so strong teas that want very hot water get it for longer. Its wall also has more tiny holes than porcelain’s." },
      { label: "Tested", text: "In 2024 five teas were each brewed in five materials and scored by tasters. Purple clay came first for Tie Guan Yin and for Liu Bao, a dark tea. Tin did better for green and white tea, and porcelain for black." },
      { label: "Tradition", text: "In the 1640s Zhou Gaoqi wrote that these pots bring out the color, scent and taste of true tea, and that a small, shallow one is best." },
    ],
    sources: [
      { name: "Wu and others, 31 old Yixing pieces tested, Ceramics International, 2013", href: "https://doi.org/10.1016/j.ceramint.2012.09.021" },
      { name: "Hou and others, on purple clay from Yellow Dragon Hill, Journal of Ceramics, 2016 (summary read)" },
      { name: "Five teas in five materials, the journal Plants, 2024", href: "https://www.mdpi.com/2223-7747/13/5/669" },
      { name: "Li Xuan and others, oolong in three Yixing clays, Zhejiang University, 2021", href: "https://doi.org/10.3785/j.issn.1008-9209.2020.11.261" },
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "Zisha Home, on how much purple, red and green clay shrink", href: "https://www.zisha.com/knowledge/1230.shtml" },
      { name: "A Yixing potter on the ores, with samples tested at Chongqing Normal University", href: "https://m.51pot.com" },
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
    ],
  },
  "di-cao-qing": {
    opening: "This is purple clay from the bottom of the seam, which is what the name says. Yixing people tell the rock by its eyes, round pale green spots in the purple. Fired in a laboratory, its wall came out full of very fine holes, spread evenly. There were more than in porcelain and fewer than in ordinary pottery.",
    teas: [
      { label: "Its teas", text: "It is a purple clay, so purple clay’s teas are the place to start." },
    ],
    sources: [
      { name: "Yang and others, dicaoqing beside porcelain and pottery, Ceramics International, 2021 (summary read)", href: "https://doi.org/10.1016/j.ceramint.2020.12.178" },
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "A Yixing potter on the ores, with samples tested at Chongqing Normal University", href: "https://m.51pot.com" },
    ],
  },
  "qing-shui-ni": {
    opening: "Potters use this name for purple clay left alone, one rock ground and wetted with nothing blended in. It comes out a warm red-purple, simple when new. In a 2025 study of four Yixing clays it was one of the two with the most open wall.",
    teas: [
      { label: "Its teas", text: "It is a purple clay, so purple clay’s teas are the place to start." },
    ],
    sources: [
      { name: "Wang and Zhu, four Yixing clays compared, Journal of Ceramic Science and Technology, 2025", href: "https://doi.org/10.4416/jcst2024-00031" },
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "Clays of Yixing, a collector’s list", href: "https://www.yixing-teapot.org/clays" },
    ],
  },
  "hong-ni": {
    opening: "The rock is brick red or a rusty yellow, and the pot comes out a clear bright red with a little orange in it. Iron does that. A Yixing potter tells two kinds apart. The one from Yellow Dragon Hill fires as hot as purple clay and can make a bigger pot. The one from Zhaozhuang wants a gentler fire and suits small pots.",
    teas: [
      { label: "Tested", text: "In 2021 a Chinese university brewed one light Tie Guan Yin in red, purple and duanni pots. The red pot’s tea came first, fresher and sweeter, with the most flower scent. It was one tea in one study." },
      { label: "Tradition", text: "In Chaozhou, the home of gongfu tea, people pour rock tea, Anxi oolong and Dancong from small red Yixing pots. The town’s tea classic says to choose a pot that is small and shallow, because a shallow pot keeps the scent." },
    ],
    sources: [
      { name: "Li Xuan and others, oolong in three Yixing clays, Zhejiang University, 2021", href: "https://doi.org/10.3785/j.issn.1008-9209.2020.11.261" },
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Weng Huidong, Chaozhou Tea Classic, 1957", href: "https://www.sohu.com/a/125495080_488574" },
      { name: "Zisha Home, on how much purple, red and green clay shrink", href: "https://www.zisha.com/knowledge/1230.shtml" },
      { name: "The newspaper of China’s political advisory conference, on red clay, 2017" },
      { name: "A Yixing potter on the ores, with samples tested at Chongqing Normal University", href: "https://m.51pot.com" },
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
      { name: "A Yixing maker on the red clays", href: "https://www.jianshu.com/p/e423b1159b03" },
    ],
  },
  "zhu-ni": {
    opening: "You would never guess this ore turns red. It is yellow in the ground. Nearly a fifth of it is iron oxide, more than twice as much as in purple clay, and the fire turns that iron bright red. It also closes up. Fired at 1180°C in a laboratory, the wall was so tight that water could not get through it.",
    teas: [
      { label: "Tradition", text: "This is the small red pot of Chaozhou, the home of gongfu tea, where people pour Dancong, rock tea and Anxi oolong. The town’s tea classic says to choose one that is small and shallow, because a shallow pot keeps the scent." },
      { label: "Tested", text: "In a 2018 study, brewed oolong stood for five minutes in teapots of six materials. In zhuni and purple clay it ended with less caffeine and more catechins than in glass, ceramic or plastic." },
      { label: "Not settled", text: "People say the tight wall keeps all the scent in the cup. The same study measured the scent and found a little less of it from the two clays, not more. Most of the difference was too small to be sure of." },
    ],
    sources: [
      { name: "Lin and others, a study of zhu clay from Yellow Dragon Hill, 2021", href: "https://doi.org/10.4416/jcst2021-00004" },
      { name: "Liao and others, Journal of the Science of Food and Agriculture, 2018", href: "https://doi.org/10.1002/jsfa.8522" },
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "Weng Huidong, Chaozhou Tea Classic, 1957", href: "https://www.sohu.com/a/125495080_488574" },
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
      { name: "A Yixing maker on the red clays", href: "https://www.jianshu.com/p/e423b1159b03" },
    ],
  },
  "duan-ni": {
    opening: "This is the pale Yixing clay, in cream, straw and honey, sometimes with darker grains showing. Yixing writers describe it as green clay and purple clay grown together in one rock, so no two pieces are quite alike. The museum uses the name widely, for rocks from chalk white to nearly black.",
    teas: [
      { label: "Why", text: "Pale clay shows every stain, and pale tea leaves almost none. People also say it is gentler on tender leaves, which nobody seems to have tested." },
      { label: "Tested", text: "The one study that tried it used light Tie Guan Yin. Duanni came third, after red and purple clay, and ahead of a plain glass beaker." },
    ],
    sources: [
      { name: "Li Xuan and others, oolong in three Yixing clays, Zhejiang University, 2021", href: "https://doi.org/10.3785/j.issn.1008-9209.2020.11.261" },
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
    ],
  },
  "zhi-ma-duan": {
    opening: "It fires to a cool, pale, almost white clay scattered with dark specks, like sesame seeds on dough. A Yixing potter, Yan Chunlei, wrote down when they come. They rise out of the clay only in the last stretch of the firing.",
    teas: [
      { label: "Its teas", text: "It is a pale clay, so duanni’s teas are the place to start." },
    ],
    sources: [
      { name: "Yan Chunlei, Yixing, on sesame duanni" },
    ],
  },
  "ben-shan-lu-ni": {
    opening: "A pale green rock from Yellow Dragon Hill. Green in the ground does not stay green. A potter who had it tested found only about 1 part of iron in 100, so there is nothing in it to turn red, and it fires a soft cream or yellow.",
    teas: [
      { label: "Its teas", text: "It is a pale clay, so duanni’s teas are the place to start." },
    ],
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "A Yixing potter on the ores, with samples tested at Chongqing Normal University", href: "https://m.51pot.com" },
      { name: "Green clay, Yixing Teapot collection", href: "https://www.yixing-teapot.org/clays/green-clay" },
    ],
  },
  "jiang-po-ni": {
    opening: "It is a red clay named for a lowered slope, the road cutting where people say it was found. The museum’s own piece is labelled red clay and comes from the Baoshan mine close by. Fired, it is orange-red with yellow grains scattered through it.",
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Zisha Stories, Sohu", href: "https://www.sohu.com/a/220045760_578521" },
    ],
  },
  "pin-zi": {
    opening: "You cannot dig this one up. It is purple clay blended at the factory, with a little manganese to push the color from brown toward black. It is dark, smooth and even, with tiny black dots in it.",
    teas: [
      { label: "Its teas", text: "It is a purple clay, so purple clay’s teas are the place to start." },
    ],
    sources: [
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
      { name: "Sohu, on the three ways to a black pot", href: "https://www.sohu.com/a/286946854_120049079" },
    ],
  },
  "tiao-sha": {
    opening: "This is more a way than a clay. Grains of clay that has already been fired are mixed back into soft clay. Those grains have done their shrinking. They stand in the wall like small bones and hold it while the rest pulls in around them. On the pot you see them as pale dots, and feel them as a skin like a pear’s.",
    teas: [
      { label: "Its teas", text: "It is a purple clay, so purple clay’s teas are the place to start." },
    ],
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "Sohu, on why Shi Dabin put sand in his clay", href: "https://www.sohu.com/a/1116937672_121299059" },
    ],
  },
  "hong-pi-long": {
    opening: "A purple-brown rock from Yellow Dragon Hill. What surprises people is the color. It fires orange-red to brick, and it is easy to take for red clay. Most clay writers still count it as purple, because the body is sandy.",
    teas: [
      { label: "Its teas", text: "It is a purple clay, so purple clay’s teas are the place to start." },
    ],
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "A clay writer on hong pi long, NetEase", href: "https://m.163.com/dy/article/DT2ECOK40521W5GN.html" },
    ],
  },
  "hei-ni": {
    opening: "A pot that is black all the way through. In old Yixing there was a clay with so much manganese and iron in it that it fired black by itself. It was called wu ni, crow-black clay. Nearly every black pot you meet today is something else: purple clay with manganese powder mixed in.",
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Sohu, on the three ways to a black pot", href: "https://www.sohu.com/a/286946854_120049079" },
      { name: "Old black clay and modern black clay", href: "https://www.yixing-teapot.org/clays/历史上的乌泥与现代黑泥的区别" },
    ],
  },
  "tian-qing-ni": {
    opening: "Forget the name for a moment, because it is not blue and not green. It is a dark purple rock. In the 1640s Zhou Gaoqi wrote that it comes out of the fire the color of dark liver, and the museum’s fired pieces are nearly black with a little purple in them.",
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
      { name: "The seam of tianqing and its neighbors", href: "https://www.yixing-teapot.org/clays/DouBiNi" },
      { name: "Liu Hao, Yixing potter, on tianqing and black star", href: "https://www.yixing-teapot.org/clays/tianqing-and-black-dotted-clay" },
    ],
  },
  "da-hong-pao": {
    opening: "The name means the deep, clean red people prize most. Whether it was ever one clay is not settled. A Chinese book on Yixing ores gives it as another name for the hard red rock of Yellow Dragon Hill. Others say it is a mix of red clay and stone yellow.",
    sources: [
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
      { name: "A clay writer on what da hong pao is, 2017", href: "https://m.163.com/dy/article/EKV96N2205349JQI.html" },
    ],
  },
  "xiao-mei-yao-zhu-ni": {
    opening: "Pale yellow in the rock, orange-red out of the fire. The museum labels its piece as zhuni from the little coal mine at Hongwei village. Potters say it is hard to work and many pots fail.",
    teas: [
      { label: "Its teas", text: "It is a zhuni, so zhuni’s teas are the place to start." },
    ],
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "A Yixing maker on the red clays", href: "https://www.jianshu.com/p/e423b1159b03" },
      { name: "Clays of Yixing, a collector’s list", href: "https://www.yixing-teapot.org/clays" },
    ],
  },
  "dou-bi-ni": {
    opening: "In the 1640s Zhou Gaoqi listed a light yellow clay, from a thin seam beside tianqing, that comes out of the fire bean green. That one line is the best evidence there is. We found no museum piece and no laboratory test.",
    sources: [
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "The seam of tianqing and its neighbors", href: "https://www.yixing-teapot.org/clays/DouBiNi" },
    ],
  },
  "li-pi-ni": {
    opening: "A crumbly rock, pale and blotched with rust and pink, like the skin of a pear. It comes from beside tianqing in the same pit. The museum’s fired pieces are a clear, pale yellow.",
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "The seam of tianqing and its neighbors", href: "https://www.yixing-teapot.org/clays/DouBiNi" },
      { name: "Yan Chunlei, Yixing, on sesame duanni" },
    ],
  },
  "shi-huang-ni": {
    opening: "Zhou Gaoqi wrote in the 1640s that this yellow clay from Zhaozhuang comes out of the fire vermilion red. Many people think it is the same clay as zhuni, under its older name.",
    sources: [
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "On stone yellow clay and stone yellow", href: "https://www.yixing-teapot.org/clays/石黄石黄泥是指的同一种矿料" },
    ],
  },
  "shi-huang": {
    opening: "The museum’s piece has a dark crust and a bright yellow heart, like a boiled yolk. The yellow is iron. In the fire it does not come out red. The museum’s fired piece is black and brown.",
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
      { name: "On stone yellow clay and stone yellow", href: "https://www.yixing-teapot.org/clays/石黄石黄泥是指的同一种矿料" },
    ],
  },
  "hei-xing-tu": {
    opening: "By its description, a purple clay with so much iron and manganese in it that the fired pot is sprinkled with small black stars. We found no museum that has the rock.",
    sources: [
      { name: "Black dotted clay, Yixing Teapot collection", href: "https://www.yixing-teapot.org/clays/black-dotted-clay" },
      { name: "Clays of Yixing, a collector’s list", href: "https://www.yixing-teapot.org/clays" },
      { name: "Liu Hao, Yixing potter, on tianqing and black star", href: "https://www.yixing-teapot.org/clays/tianqing-and-black-dotted-clay" },
    ],
  },
  "wu-hui": {
    opening: "It is ordinary clay, and a second fire. The finished pot is buried in rice husk or charcoal in a closed box and heated again without air. The red goes out of it, and it comes back a soft, deep black.",
    sources: [
      { name: "Sohu, on the three ways to a black pot", href: "https://www.sohu.com/a/286946854_120049079" },
      { name: "Old black clay and modern black clay", href: "https://www.yixing-teapot.org/clays/历史上的乌泥与现代黑泥的区别" },
    ],
  },
  "mo-lu-ni": {
    opening: "There are two things with this name. One is a rock, heavy and slate-dark with green in it, from the same hill as the purple. Fire it and it turns a clear pale yellow. The other is a teapot from between the wars, deep green like ink in water. That green was mixed by hand, with cobalt.",
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Republic green clay, real and false", href: "https://www.yixing-teapot.org/clays/republic-green-clay-real-vs-fake" },
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
    ],
  },
  "wu-se-tu": {
    opening: "Here and there the seams come so close that purple, red, green, yellow and white lie together within an inch of rock. Leave the grains coarse and the pot keeps all of them, a brown field with small lights in it.",
    sources: [
      { name: "Five teas in five materials, the journal Plants, 2024", href: "https://www.mdpi.com/2223-7747/13/5/669" },
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "A visit to the miner Li Hongyuan, Zisha Home", href: "https://www.zisha.com/news/8105.shtml" },
    ],
  },
  "nen-ni": {
    opening: "Soft, yellow and sticky, from Zhaozhuang. Zhou Gaoqi wrote that it is mixed into every other clay to make it hold together. It cannot stand up on its own.",
    sources: [
      { name: "Zhou Gaoqi, Yangxian Teapots, 1640s", href: "https://zh.wikisource.org/wiki/%E9%99%BD%E7%BE%A8%E8%8C%97%E5%A3%BA%E7%B3%BB" },
      { name: "An essay from the Yixing trade on tianqing and stone yellow", href: "https://www.yixing-teapot.org/clays/TianQing-ShiHuang" },
    ],
  },
  "qing-hui-ni": {
    opening: "A dark grey-purple rock from the same flooded pit as tianqing. It fires a deep brown-grey, with fine hard points on the surface.",
    sources: [
      { name: "Labels at the China Yixing Ceramics Museum, seen in May 2025" },
      { name: "Clays of Yixing, a collector’s list", href: "https://www.yixing-teapot.org/clays" },
    ],
  },
  "zi-qie-ni": {
    opening: "A trade name for purple clay that fires with a clean violet in it, where most leans brown. No museum label or study we found uses it.",
    sources: [
      { name: "Clays of Yixing, a collector’s list", href: "https://www.yixing-teapot.org/clays" },
    ],
  },
};

// The plate a tea's name sits on, shared by the tea page (AlcoveIdentityHeader)
// and its loading outline (TeaPageOutline), so the outline is the same size
// and the page does not move when the tea arrives.

/** The plate itself: a band on a phone, the tall left panel on a laptop. */
export const TEA_PLATE_CLASS = 'label-plate mx-5 mt-2 flex flex-col px-7 pb-10 pt-11 text-center lg:m-0 lg:h-full lg:min-h-[900px] lg:justify-start lg:px-[clamp(22px,4.3vw,62px)] lg:pb-0 lg:pt-[clamp(120px,20vw,300px)]';

/** The tea's name on the plate. */
export const TEA_PLATE_TITLE_CLASS = 'm-0 font-display font-normal leading-[1.02] tracking-[0.005em] [text-wrap:balance] lg:leading-none plate-ink text-ui-40 lg:text-[clamp(40px,4.2vw,60px)]';

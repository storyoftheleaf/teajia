import React from 'react';
import type { InventoryItem } from '../../../types';

interface AlcoveIdentityHeaderProps {
  item: InventoryItem;
  productName: string;
  givenName: string;
  teaType: string;
  /** CJK-only characters (already stripped of latin/digits), rendered as real text under the name. */
  chineseCharacters: string;
  /** Type-color dot from getTeaColor(item.type). */
  typeColor: string;
  /**
   * Verbatim type label for the sub-line. When omitted, the tea default is
   * derived from teaType ("Green" → "Green tea"). Teaware passes its raw type
   * ("Gaiwan") so no " tea" suffix is appended.
   */
  typeLabel?: string;
  isAdmin?: boolean;
  onNavigateSource: () => void;
  /**
   * 'plain' is the modal card's header, type straight onto the card.
   * 'plate' sets the same identity on a field of the label stock, the way
   * the tea's own printed label reads in the hand. The plate is its own
   * surface, cream on parchment and printed black on the dark page, so its
   * type uses the plate ink classes rather than the page's text tokens.
   */
  variant?: 'plain' | 'plate';
  /** How the tea is sold, at the foot of the plate. */
  footNote?: string;
}

/**
 * Quiet-card header: centered serif identity block.
 * Tea name in Cormorant, hanzi as real text (the watermark is retired),
 * then a tracked sub-line with the type-color dot.
 */
/**
 * The label stock, ported verbatim from the design file.
 *
 * A fractal field posterised into soft strata by three table transfers, one
 * per channel, which is what puts the cloud in it; then a second, finer
 * turbulence composited over as the speckle in the paper. The tables are
 * lifted so any crop of it lands in the cream family rather than wherever the
 * noise happens to sit.
 *
 * Two of them, because the plate is cream on parchment and printed black on
 * the dark page, and card-utilities.css picks by theme. The night stock is the
 * SAME field with the tables remapped into the black: each channel keeps its
 * six-step shape, so the cloud survives at a floor about a twentieth of the
 * cream's. Glazing the cream one down instead was the obvious move and the
 * wrong one, because an overlay heavy enough to reach black collapses the span to
 * roughly a single value and leaves a flat panel. The speckle goes with it,
 * warmed down to a dim fibre so it reads as the paper rather than dust.
 *
 * The night tables carry a further 20% off the saturation, each endpoint moved
 * a fifth of the way to its own luminance, which is why they are not round
 * numbers. Keeping the span and only draining the chroma is the point: the
 * brown reads less like a stain and the cloud is untouched.
 *
 * Rendered once per plate. It costs a filter pass, which is why the element it
 * paints is a fixed background layer rather than anything that reflows; the
 * unused one costs nothing, since a filter def is only evaluated where a
 * `filter: url(...)` actually references it.
 */
export const LabelStockFilter: React.FC = () => (
  <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
    <defs>
      <filter id="teajia-label-stock" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.0016 0.0030" numOctaves={6} seed={29} result="f" />
        <feColorMatrix
          in="f"
          type="matrix"
          values="0.34 0.33 0.33 0 0  0.34 0.33 0.33 0 0  0.34 0.33 0.33 0 0  0 0 0 0 1"
          result="l"
        />
        <feComponentTransfer in="l" result="b">
          <feFuncR type="table" tableValues="0.60 1.00 0.68 1.00 0.76 1.00" />
          <feFuncG type="table" tableValues="0.50 0.95 0.59 0.97 0.68 0.99" />
          <feFuncB type="table" tableValues="0.34 0.79 0.43 0.84 0.53 0.89" />
        </feComponentTransfer>
        <feTurbulence type="turbulence" baseFrequency="0.19" numOctaves={3} seed={8} result="c" />
        <feColorMatrix
          in="c"
          type="matrix"
          values="0 0 0 0 1  0 0 0 0 0.98  0 0 0 0 0.93  0.8 0.2 0.2 0 -0.58"
          result="ck"
        />
        <feComposite in="ck" in2="b" operator="over" />
      </filter>
      <filter id="teajia-label-stock-night" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.0016 0.0030" numOctaves={6} seed={29} result="f" />
        <feColorMatrix
          in="f"
          type="matrix"
          values="0.34 0.33 0.33 0 0  0.34 0.33 0.33 0 0  0.34 0.33 0.33 0 0  0 0 0 0 1"
          result="l"
        />
        <feComponentTransfer in="l" result="b">
          <feFuncR type="table" tableValues="0.0289 0.1265 0.0484 0.1265 0.0679 0.1265" />
          <feFuncG type="table" tableValues="0.0241 0.0946 0.0382 0.0978 0.0523 0.1009" />
          <feFuncB type="table" tableValues="0.0169 0.0634 0.0262 0.0685 0.0365 0.0737" />
        </feComponentTransfer>
        <feTurbulence type="turbulence" baseFrequency="0.19" numOctaves={3} seed={8} result="c" />
        <feColorMatrix
          in="c"
          type="matrix"
          values="0 0 0 0 0.59  0 0 0 0 0.55  0 0 0 0 0.47  0.8 0.2 0.2 0 -0.7"
          result="ck"
        />
        <feComposite in="ck" in2="b" operator="over" />
      </filter>
    </defs>
  </svg>
);

/** True when the name Adrian gave a tea is a real name apart from its product name (not empty, "unknown" or the same). */
export const hasOwnGivenName = (givenName: string, productName: string): boolean =>
  Boolean(givenName.trim()) && !/^unknown$/i.test(givenName.trim()) && givenName.trim() !== productName.trim();

export const AlcoveIdentityHeader: React.FC<AlcoveIdentityHeaderProps> = ({
  item,
  productName,
  givenName,
  teaType,
  chineseCharacters,
  typeColor,
  typeLabel: typeLabelProp,
  isAdmin,
  onNavigateSource,
  variant = 'plain',
  footNote,
}) => {
  const onPlate = variant === 'plate';
  const onProductPlate = onPlate && (item.category === 'tea' || item.category === 'ware');
  const vintage = onProductPlate && item.category === 'tea' ? String(item.year ?? '').trim() : '';
  const typeLabel = typeLabelProp ?? (teaType
    ? /tea/i.test(teaType) ? teaType : `${teaType} tea`
    : '');
  const plateClass = item.category === 'tea' ? (typeLabelProp ?? teaType).replace(/\btea\b/gi, '').trim() : typeLabel;
  // The prominent title is the GIVEN name when there is one (a human-assigned
  // name for the tea, e.g. "Silent Forest"). Fall back to the product name.
  // A given name that is empty, "unknown", or identical to the product name is
  // not a real name. Hide it and use the product name.
  const title = hasOwnGivenName(givenName, productName) ? givenName : productName;
  // When the given name is not the title, keep it at the end of the sub-line so
  // the distinguishing descriptor is not lost.
  const subLine = [givenName.trim() !== productName.trim() ? givenName : '', typeLabel].filter(Boolean).join(' · ');
  // The plate is a gallery plaque and carries three lines and no more: the name
  // the shop gave the tea (left out when there is none), the kind of tea, and
  // that kind in Chinese. Its class ("Dark") is set into the head of the
  // plaque's border line and its year into the foot. No photograph ever sits in
  // the plaque.
  // On a tea's own page the name read aloud sits in the facts box, just above
  // its characters, so the plate carries only the name Adrian gave it (2026-12-16).
  const plateKind = title === productName || (onProductPlate && item.category === 'tea') ? '' : productName.trim();

  return (
    <header
      data-tea-class={onProductPlate && plateClass ? '' : undefined}
      data-tea-vintage={vintage ? '' : undefined}
      className={
        onPlate
          ? `label-plate mx-5 mt-2 flex flex-col px-7 pb-10 pt-11 text-center lg:m-0 lg:h-full lg:min-h-[900px] lg:justify-start lg:px-[clamp(22px,4.3vw,62px)] lg:pb-0 lg:pt-[clamp(120px,20vw,300px)]${onProductPlate ? ' label-plate--tea' : ''}`
          : 'px-5 pt-7 pb-5 text-center'
      }
    >
      {onPlate && (
        <>
          <LabelStockFilter />
          <span aria-hidden="true" className="label-plate__stock" />
          <span aria-hidden="true" className="label-plate__veil" />
        </>
      )}
      <h1
        id={`alcove-title-${item.id}`}
        className={`m-0 font-display font-normal leading-[1.02] tracking-[0.005em] [text-wrap:balance] lg:leading-none ${
          onPlate ? 'plate-ink text-ui-40 lg:text-[clamp(40px,4.2vw,60px)]' : 'text-ui-28 leading-[1.12] text-tea-text'
        }`}
      >
        {title}
      </h1>
      {onPlate && plateKind && (
        <p className="plate-ink-body m-0 mt-3 font-display text-ui-20 italic leading-[1.2] [text-wrap:balance] lg:mt-5 lg:text-ui-24" data-testid="plate-kind">
          {plateKind}
        </p>
      )}
      {/* A tea's characters sit in the facts box under its place (look 1, 2026-12-15); teaware keeps them here. */}
      {chineseCharacters && !(onPlate && item.category === 'tea') && (
        <p
          lang="zh"
          className={`m-0 font-calligraphy leading-none tracking-[0.3em] indent-[0.3em] lg:tracking-[0.32em] lg:indent-[0.32em] ${
            onPlate ? 'plate-ink-han plate-han-rule mt-[14px] text-ui-15 lg:mt-6 lg:text-ui-19' : 'mt-[7px] text-ui-17 text-tea-gold-lt'
          }`}
        >
          {chineseCharacters}
        </p>
      )}
      {subLine && !onProductPlate && (
        <p
          className={`m-0 flex flex-wrap items-center justify-center font-sans uppercase tracking-[0.22em] ${
            onPlate
              ? 'plate-ink-sec mt-[15px] gap-x-2 text-ui-10 lg:mt-[22px] lg:gap-x-[9px] lg:text-ui-11'
              : 'mt-[11px] gap-x-2 text-ui-10 text-tea-text-sec'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block shrink-0 rounded-full ${onPlate ? 'h-1.5 w-1.5 lg:h-[7px] lg:w-[7px]' : 'h-1.5 w-1.5'}`}
            style={{ background: typeColor }}
          />
          <span>{subLine}</span>
        </p>
      )}
      {onProductPlate && plateClass && (
        <p className="label-plate__edge label-plate__edge--class" data-testid="tea-classification">
          <span>{plateClass}</span>
          <span className="label-plate__rule" aria-hidden="true" />
        </p>
      )}
      {vintage && (
        <p className="label-plate__edge label-plate__edge--vintage" data-testid="tea-vintage">
          <span className="label-plate__rule" aria-hidden="true" />
          <span>{vintage}</span>
        </p>
      )}
      {onPlate && footNote && (
        <p className="plate-ink-sec absolute inset-x-0 bottom-[58px] m-0 hidden font-sans text-ui-10 uppercase tracking-[0.22em] tabular-nums lg:block">
          {footNote}
        </p>
      )}

      {/* Vendor / Source: admin-only link to source profile */}
      {item.supplier && isAdmin && (
        <div className="pt-1">
          <button type="button" onClick={onNavigateSource} className="alcove-source-link">
            Source: {item.supplier}
          </button>
        </div>
      )}
    </header>
  );
};

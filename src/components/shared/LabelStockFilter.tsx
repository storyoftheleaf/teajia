import React from 'react';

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

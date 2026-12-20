import React from 'react';
import { Icons } from '../Icons';
import { LabelStockFilter } from './LabelStockFilter';
import { ShimmerBar } from './ShimmerBar';
import { TEA_PLATE_CLASS, TEA_PLATE_TITLE_CLASS } from './teaPlate';
import { pageTitleFor, useRememberTitleWhenDrawn } from '../../lib/pageTitles';

/** The shared outline shape, held back a moment with the rest of the outline (`.outline-in`). */
const Shape: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className = '', style }) => (
  <ShimmerBar className={`outline-in ${className}`} style={style} />
);

/**
 * A tea's own page while it is on its way, drawn on the page's own frame
 * (Adrian, 2026-12-16: the old outline was a small square and grey bars down
 * the left, and the page that came in after it looked nothing like it).
 *
 * Every box here wears the class the real page wears (ProductDetailLayout,
 * AlcoveIdentityHeader, AlcoveGallery, TeaFactsBox), so each lands exactly
 * where the tea will and nothing moves when it arrives: the row with Shop,
 * the dark plate with its hairline frame and its line, the large photo with
 * two small ones under it (Folio: beside the plate on a laptop, under it on a
 * phone), and the ruled facts row under them.
 *
 * The plate and its frame draw at once, with the tea's name if this device
 * has opened the tea before (src/lib/pageTitles.ts); the shapes inside hold
 * back for a moment (`.outline-in`), so a fast open shows only the frame.
 */
export const TeaPageOutline: React.FC<{ title?: string | null }> = ({ title: given }) => {
  const path = typeof window === 'undefined' ? '/' : window.location.pathname;
  const title = given ?? pageTitleFor(path);
  useRememberTitleWhenDrawn(path);
  return (
    <div data-page-outline="" data-tea-outline="" className="paper-ground w-full" role="status" aria-busy="true" aria-label={title ? `Opening ${title}` : 'Opening this tea'}>
      <div className="tea-product-nav mb-1 flex w-full items-center justify-between gap-4 border-b border-tea-border px-5 max-[383px]:gap-2 max-[383px]:px-3 lg:px-10">
        <span className="btn-quiet btn-sm" aria-hidden="true">
          <Icons.Back className="h-3.5 w-3.5" />
          <span>Shop</span>
        </span>
      </div>
      <div className="tea-product-page mx-auto w-full max-w-screen-xl">
        <div className="tea-product-layout" data-photos="">
          <div className="tea-product-plaque">
            <div
              data-tea-class=""
              data-tea-vintage=""
              className={`${TEA_PLATE_CLASS} label-plate--tea`}
            >
              <LabelStockFilter />
              <span aria-hidden="true" className="label-plate__stock" />
              <span aria-hidden="true" className="label-plate__veil" />
              {title ? (
                <p className={TEA_PLATE_TITLE_CLASS}>
                  {title}
                </p>
              ) : (
                <div className="flex w-full flex-col gap-3">
                  <Shape className="h-8 w-3/4 lg:h-10" />
                  <Shape className="h-8 w-1/2 lg:h-10" />
                </div>
              )}
              <div className="mt-6 flex w-full flex-col gap-3" aria-hidden="true">
                <Shape className="h-3 w-[92%]" />
                <Shape className="h-3 w-[86%]" />
                <Shape className="h-3 w-[58%]" />
              </div>
              <div className="label-plate__edge label-plate__edge--class" aria-hidden="true">
                <Shape className="h-2 w-14" />
                <span className="label-plate__rule" />
              </div>
              <div className="label-plate__edge label-plate__edge--vintage" aria-hidden="true">
                <span className="label-plate__rule" />
                <Shape className="h-2 w-9" />
              </div>
            </div>
          </div>
          <div className="tea-product-photos" aria-hidden="true">
            <div className="alcove-gallery">
              <div className="alcove-page-lead alcove-page-lead--with-side">
                <Shape className="aspect-square w-full min-w-0" />
                {/* The real small photos are buttons, which the side grid sets one to a cell. */}
                <div className="alcove-page-lead__side">
                  <Shape className="alcove-page-lead__thumb" style={{ gridColumn: 'auto' }} />
                  <Shape className="alcove-page-lead__thumb" style={{ gridColumn: 'auto' }} />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="tea-product-facts" aria-hidden="true">
          <div className="tea-facts tea-facts--row">
            <div className="tea-facts__top">
              <div className="tea-facts__head">
                <Shape className="h-6 w-40" />
                <Shape className="mt-1 h-2 w-44" />
              </div>
              <div className="tea-facts__figures">
                <div><Shape className="h-8 w-16" /><Shape className="h-2 w-12" /></div>
                <div><Shape className="h-8 w-14" /><Shape className="h-2 w-24" /></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

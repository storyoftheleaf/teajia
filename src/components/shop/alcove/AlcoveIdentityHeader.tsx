import React, { type ReactNode } from 'react';
import { LabelStockFilter } from '../../shared/LabelStockFilter';
import { TEA_PLATE_CLASS, TEA_PLATE_TITLE_CLASS } from '../../shared/teaPlate';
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
  /** A tea's name read aloud, under its title on the plate, when the title is the name Adrian gave it. */
  pinyin?: string;
  /** A tea's one line (TeaLine), last on the plate. */
  line?: ReactNode;
}

/** True when the name Adrian gave a tea is a real name apart from its product name (not empty, "unknown" or the same). */
export const hasOwnGivenName = (givenName: string, productName: string): boolean =>
  Boolean(givenName.trim()) && !/^unknown$/i.test(givenName.trim()) && givenName.trim() !== productName.trim();

/**
 * Quiet-card header: centered serif identity block.
 * Tea name in Cormorant, hanzi as real text (the watermark is retired),
 * then a tracked sub-line with the type-color dot.
 */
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
  pinyin,
  line,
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
  // Folio (Adrian, 2026-12-16): a tea's plate carries its name, the name read
  // aloud, its characters and its one line, all upright, set to the left.
  const plateKind = title === productName || (onProductPlate && item.category === 'tea') ? '' : productName.trim();

  return (
    <header
      data-tea-class={onProductPlate && plateClass ? '' : undefined}
      data-tea-vintage={vintage ? '' : undefined}
      className={
        onPlate
          ? `${TEA_PLATE_CLASS}${onProductPlate ? ' label-plate--tea' : ''}`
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
        className={onPlate ? TEA_PLATE_TITLE_CLASS
          : 'm-0 font-display font-normal leading-[1.02] tracking-[0.005em] [text-wrap:balance] lg:leading-none text-ui-28 leading-[1.12] text-tea-text'}
      >
        {title}
      </h1>
      {onPlate && plateKind && (
        <p className="tea-plate__kind plate-ink-body" data-testid="plate-kind">
          {plateKind}
        </p>
      )}
      {onProductPlate && pinyin && <p className="tea-plate__pinyin plate-ink-sec" data-testid="plate-pinyin">{pinyin}</p>}
      {onProductPlate && chineseCharacters && (
        <p lang="zh" className="tea-plate__han plate-ink-han font-calligraphy"
          style={{ '--han-n': Array.from(chineseCharacters.replace(/\s/g, '')).length } as React.CSSProperties}>{chineseCharacters}</p>
      )}
      {chineseCharacters && !onProductPlate && (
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
      {onProductPlate && line}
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
        <p className="tea-plate__foot plate-ink-sec absolute inset-x-0 bottom-[58px] m-0 hidden font-sans text-ui-10 uppercase tracking-[0.22em] tabular-nums lg:block">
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

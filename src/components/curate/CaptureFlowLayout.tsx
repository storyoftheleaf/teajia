import '../../styles/manage-rooms.css';
import React from 'react';
import { getStockTypeFinish } from '../../admin/themeUtils';

/**
 * The 'flow' order of the Source form, the default (`?form=classic` shows the
 * earlier form in TeaCompass/CaptureCard.tsx). It is drawn like the Library it
 * feeds: a supplier header (the vendor, with Run and Journey / visit under
 * it), then small cards in the Library card's own classes, tinted by the tea's
 * type the way the Library tints them (getStockTypeFinish; neutral grey before
 * a type is chosen):
 *
 *   tea card      name with Scan at its right;
 *                 the band; the price
 *   capture card  Photo and Taste, the photos, the note box (the redesign's
 *                 panel: the photo, its photos on it, with Record a note and
 *                 Type beside it; the notes are read at the foot, under Save)
 *   decide card   status, then order draft, received sample and save tea; the order panel under it
 *   growing card  quality, tasting words and saved notes: everything that grows
 *                 sits below the decision, so it never pushes it down
 *   details       Tea details & sourcing, then Storage
 *
 * A card is one quiet surface with one hairline border. Inside it, rows run
 * edge to edge and are parted by hairlines only (curate-flow-row); fields sit
 * straight on the card with their own word as the placeholder. The only tinted
 * row is the band, in the tea type's colour. Every control is the form's own
 * element, passed in: this file only places them. The look is set once in
 * card-utilities.css under [data-form-layout='flow'].
 */
export interface CaptureFlowLayoutProps {
  /** data-testid of the supplier section and of the band row. */
  contextTestId: string;
  bandTestId: string;
  typeName: string;
  setScanSlot: (el: HTMLElement | null) => void;
  setStripSlot: (el: HTMLElement | null) => void;
  backToLibrary?: React.ReactNode;
  supplierHeader: React.ReactNode;
  vendorStrip: React.ReactNode;
  nameInput: React.ReactNode;
  band: React.ReactNode;
  /** A second row of fields under the band (teaware: origin and capacity). */
  subBand?: React.ReactNode;
  subBandTestId?: string;
  purchase: React.ReactNode;
  sheets: React.ReactNode;
  afterIdentity?: React.ReactNode;
  photo: React.ReactNode;
  taste?: React.ReactNode;
  /** The mobile quality row and tasting words, below the decision. */
  tastingSummary?: React.ReactNode;
  /** The note box with its microphone, and the saved notes. */
  composer: React.ReactNode;
  list: React.ReactNode;
  intent: React.ReactNode;
  details?: React.ReactNode;
  /** Share: at the right end of the details row, or of the name row when there is none. */
  share?: React.ReactNode;
  recordTools?: React.ReactNode;
  decision: React.ReactNode;
  actions: React.ReactNode;
  buyPanel: React.ReactNode;
  outside?: React.ReactNode;
  /**
   * Optional: the redesign's one control panel (todo/ux-upgrade/curate-redesign.md,
   * Source). Under the same top card: the photo with Record a note and Type on
   * one row; the Reject and Want pair; Taste, Sample and Order (`actions`);
   * the quality; the details fold, Share and `save`; then the notes.
   */
  panel?: boolean;
  /** With `panel`: the Save button, at the right of the last row. */
  save?: React.ReactNode;
  /** With `panel`: where notes are written (curate/SourceNotes.tsx), the photo
   *  inside it, in the photo and composer's row. */
  sourceNotes?: React.ReactNode;
  /** With `panel`: where notes are read, at the very foot under Save, so a
   *  long list never pushes the form down (SourceNoteList). */
  sourceNoteList?: React.ReactNode;
}

// The Library card clips its corners; the form's suggestion lists must not be clipped.
const CARD = 'library-tea-card curate-flow-card !overflow-visible';
const ROW = 'curate-flow-row';

export function CaptureFlowLayout(props: CaptureFlowLayoutProps) {
  const finish = getStockTypeFinish(props.typeName);
  const cardStyle = {
    '--library-accent': finish.text,
    '--library-metal-hue': finish.tint,
    '--library-metal-l': finish.lightness,
  } as React.CSSProperties;

  return (
    <div className="relative mx-auto w-full max-w-3xl pb-1.5 lg:py-3" data-curate-source data-visual-layout="cards" data-form-layout="flow">
      {props.backToLibrary}

      <section className="library-supplier-group" data-testid={props.contextTestId} data-zone="context">
        {props.supplierHeader}
        {props.vendorStrip}
        <div data-testid="curate-primary-workflow" className="grid gap-1.5">
          <article className={CARD} style={cardStyle} data-testid="curate-cluster-identity" data-zone="identity">
            <div className="library-card-title-row curate-flow-name">
              <div className="min-w-0 flex-1">{props.nameInput}</div>
              <div ref={props.setScanSlot} className="-mr-1.5 flex min-w-0 shrink-0 items-center" data-testid="curate-scan-slot" />
              {!props.details && props.share}
            </div>
            <div className="library-card-subrow curate-flow-band" data-testid={props.bandTestId}>
              {props.band}
            </div>
            {props.subBand && (
              <div className={`${ROW} curate-flow-cells`} data-testid={props.subBandTestId}>
                {props.subBand}
              </div>
            )}
            <div className={`${ROW} curate-flow-purchase`} data-testid="curate-cluster-buying" data-zone="purchase">
              {props.purchase}
            </div>
            {props.sheets}
          </article>

          {props.afterIdentity}

          {props.panel ? <>
          <article className={CARD} style={cardStyle} data-testid="curate-cluster-capture" data-zone="capture" data-arrangement="panel">
            <div className={`${ROW} curate-flow-notes curate-panel-note-row`} data-testid="curate-notes-band" data-zone="notes">
              {props.sourceNotes ?? <>
                <div className="shrink-0">{props.photo}</div>
                <div className="min-w-0 flex-1">{props.composer}</div>
              </>}
            </div>
            <div className="curate-intent-inline empty:hidden">{props.intent}</div>
            <div className={`${ROW} curate-flow-buttons`} data-zone="decide">{props.decision}</div>
            <div className={`${ROW} curate-flow-buttons`} data-testid="curate-cluster-decide">{props.actions}</div>
          </article>
          {props.buyPanel}
          {props.recordTools}
          <article className={`${CARD} curate-flow-record empty:hidden`} style={cardStyle} data-testid="curate-cluster-record" data-zone="record">
            {props.tastingSummary && <div className="curate-flow-tasting-summary lg:hidden">{props.tastingSummary}</div>}
            {!props.sourceNotes && props.list}
          </article>
          <div className="curate-flow-details" data-testid="curate-details-row">
            <div className="min-w-0 flex-1">{props.details}</div>
            {props.share}
            {props.save}
          </div>
          {props.sourceNoteList && (
            <article className={`${CARD} curate-flow-notes-list empty:hidden`} style={cardStyle} data-zone="notes-read">
              {props.sourceNoteList}
            </article>
          )}
          </> : <>
          <article className={CARD} style={cardStyle} data-testid="curate-cluster-capture" data-zone="capture">
            <div className={`${ROW} curate-flow-buttons grid gap-2 ${props.taste ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div className="min-w-0">{props.photo}</div>
              {props.taste}
            </div>
            <div ref={props.setStripSlot} className={`${ROW} curate-flow-strip empty:hidden`} />
            <div className={`${ROW} curate-flow-notes`} data-testid="curate-notes-band" data-zone="notes">
              {props.composer}
              <div className="curate-intent-inline empty:hidden">
                {props.intent}
              </div>
            </div>
          </article>

          {props.recordTools}

          <article className={CARD} style={cardStyle} data-testid="curate-cluster-decide" data-zone="decide">
            <div className={`${ROW} curate-flow-buttons`}>{props.decision}</div>
            <div className={`${ROW} curate-flow-buttons`}>{props.actions}</div>
          </article>

          {props.buyPanel}

          {/* Keep tasting and saved notes below the decision. */}
          <article className={`${CARD} curate-flow-record empty:hidden`} style={cardStyle} data-testid="curate-cluster-record" data-zone="record">
            {props.tastingSummary && <div className="curate-flow-tasting-summary lg:hidden">{props.tastingSummary}</div>}
            {props.list}
          </article>

          {props.details && (
            <div className="curate-flow-details" data-testid="curate-details-row">
              <div className="min-w-0 flex-1">{props.details}</div>
              {props.share}
            </div>
          )}
          </>}
        </div>
      </section>

      {props.outside}
    </div>
  );
}

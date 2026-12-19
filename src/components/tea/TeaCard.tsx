import '../../styles/manage-rooms.css';
import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../shared/Button';
import { getStockTypeFinish } from '../../admin/themeUtils';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';

interface TeaCardProps {
  /** Optional: one line above the name (`TeaCardGuide`), for a list that walks the card through its next step. */
  guide?: ReactNode;
  title: ReactNode;
  trailing?: ReactNode;
  meta?: ReactNode;
  metrics?: ReactNode;
  metricsLabel?: string;
  metricsLeading?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  teaType?: string;
  testId?: string;
}

export function TeaCard({
  guide,
  title,
  trailing,
  meta,
  metrics,
  metricsLabel,
  metricsLeading,
  actions,
  children,
  className,
  teaType = '',
  testId,
}: TeaCardProps) {
  const finish = getStockTypeFinish(teaType);
  const style = {
    '--library-accent': finish.text,
    '--library-metal-hue': finish.tint,
    '--library-metal-l': finish.lightness,
  } as CSSProperties;
  const figures = metrics && <TeaCardMetrics label={metricsLabel}>{metrics}</TeaCardMetrics>;

  return (
    <article className={['library-tea-card', className].filter(Boolean).join(' ')} data-testid={testId} style={style}>
      {guide}
      <header className="library-tea-identity">
        <div className="library-card-title-row">
          {title}
          {trailing}
        </div>
        {meta && <div className="library-card-subrow">{meta}</div>}
      </header>
      {metricsLeading ? <div className="library-workbar">{metricsLeading}{figures}</div> : figures}
      {children}
      {actions && <div className={metricsLeading ? 'library-tea-actions' : 'tea-card-action-row'}>{actions}</div>}
    </article>
  );
}

/** What a card's guide line says: the one fact, the one action as a word, and
 *  which of the card's own controls is the action instead of a word. */
export interface TeaCardGuideStep {
  fact: string;
  /** The action's word. Left out when the card's own control is the action (`lead`). */
  word?: string;
  onAct?: () => void;
  /** The action opens another page. */
  href?: string;
  /** The card's control the step is answered with: it is lit, and no word is added. */
  lead?: 'pair' | 'cup';
  /** The line reads as one plain sentence: the action sits in it as the gold
   *  words, `tail` finishes it, and it may run to a second line. */
  sentence?: boolean;
  tail?: string;
  /** Optional: the step is answered on the card itself, with this where the card's own answer pair is. */
  answer?: ReactNode;
  /** Optional: choices that belong to the sentence, drawn right under it. */
  below?: ReactNode;
}

/** One quiet line on top of a tea card: what it is waiting for, and its one action as a gold word. */
export function TeaCardGuide({ fact, word, onAct, href, sentence, tail, below }: TeaCardGuideStep) {
  const act = !word ? null
    : href ? <Link to={href} className="tea-card-guide-act tap-target">{word}</Link>
    : onAct ? <Button variant="plain" type="button" className="tea-card-guide-act tap-target" onClick={onAct}>{word}</Button> : null;
  if (sentence) return <>
    <p className="tea-card-guide tea-card-guide-sentence" data-testid="tea-card-guide"><span className="tea-card-guide-fact">{fact}</span>{act && ' '}{act}{tail && <span className="tea-card-guide-fact"> {tail}</span>}</p>
    {below && <div className="tea-card-guide-below">{below}</div>}
  </>;
  return <p className="tea-card-guide" data-testid="tea-card-guide"><span className="tea-card-guide-fact">{fact}</span>{act}</p>;
}

export function TeaCardTitle({ children, as: Heading = 'h3', className = '', ...props }: ComponentPropsWithoutRef<'h3'> & { as?: 'h2' | 'h3' }) {
  return <Heading {...props} className={`${T.h3} library-card-name tea-card-title text-tea-text ${className}`}>{children}</Heading>;
}

export function TeaCardMeta({ primary, type, trailing }: {
  primary?: ReactNode;
  type?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <>
      <span className="library-card-meta-primary min-w-0 flex-1 truncate text-ui-12 text-tea-text-sec">{primary}</span>
      {type && <span className="library-card-type">{type}</span>}
      {trailing && <span className="shrink-0 text-ui-12 tabular-nums text-tea-text-sec">{trailing}</span>}
    </>
  );
}

export function TeaCardMetrics({ label, children }: { label?: string; children: ReactNode }) {
  return <div className="library-ribbon-prices tea-card-metrics" role={label ? 'group' : undefined} aria-label={label}>{children}</div>;
}

export function TeaCardMetric({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="library-ribbon-metric">
      <span className="text-ui-10 text-tea-text-dim">{label}</span>
      {typeof children === 'string' || typeof children === 'number'
        ? <strong className="text-ui-16 text-tea-text">{children}</strong>
        : children}
    </div>
  );
}

export function TeaCardControlRow({ children }: { children: ReactNode }) {
  return <div className="tea-card-control-row">{children}</div>;
}

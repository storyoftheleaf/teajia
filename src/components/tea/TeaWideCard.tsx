import '../../styles/tea-wide-card.css';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { Button } from '../shared/Button';
import { getStockTypeFinish } from '../../admin/themeUtils';

interface TeaWideCardProps {
  /** Named in the photo's label: "Open Old Tree Spring". */
  label: string;
  teaType?: string;
  /** The photo, filling its square. Without one, the Chinese name stands upright in the brush hand, or the kind in words. */
  photo?: ReactNode;
  chineseName?: string | null;
  /** The two ends of the tinted band: kind on the left, year on the right. */
  kind?: ReactNode;
  year?: ReactNode;
  name: ReactNode;
  place?: ReactNode;
  note?: ReactNode;
  figures?: ReactNode;
  /** What can be done with it, along the foot. */
  foot?: ReactNode;
  children?: ReactNode;
  onOpen: () => void;
  /** A card with nothing to show yet: its photo place says this and does it. */
  invite?: { label: string; onTap: () => void };
  /** A short line over the top of the photo while something happens to it, so the grid never moves. */
  status?: ReactNode;
  selected?: boolean;
  quiet?: boolean;
  testId?: string;
  /** Ties the card to its row in the Sheet, so a tea can glide between the two. */
  glideId?: string;
}

/** The horizontal tea card (Adrian, 2026-12-22: "I like the horizontal"): the
 *  photo on the left, the words beside it, and one line of actions under both. */
export function TeaWideCard({ label, teaType = '', photo, chineseName, kind, year, name, place, note, figures, foot, children, onOpen, invite, status, selected, quiet, testId, glideId }: TeaWideCardProps) {
  const finish = getStockTypeFinish(teaType);
  // The card's bare ground opens the tea too; its own buttons and fields keep their taps.
  const openFromGround = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as Element).closest('button, a, input, textarea, select, label, [role="dialog"]')) return;
    if (!event.currentTarget.contains(event.target as Node)) return;
    onOpen();
  };
  return <article className="tea-wide-card" data-testid={testId} data-product-id={glideId} data-selected={selected || undefined} data-quiet={quiet || undefined}
    style={{ '--wide-tint': finish.tint, '--wide-ink': finish.text } as CSSProperties} onClick={openFromGround}>
    <Button variant="plain" type="button" className="tea-wide-photo" data-glide="photo" aria-label={invite?.label ?? `Open ${label}`} onClick={invite?.onTap ?? onOpen}>
      {invite ? <span className="tea-wide-invite">{invite.label}</span> : photo ?? (chineseName ? <span className="tea-wide-han" lang="zh" aria-hidden="true">{chineseName}</span> : <span className="tea-wide-word" aria-hidden="true">{teaType}</span>)}
    </Button>
    <div className="tea-wide-band"><span className="tea-wide-kind">{kind}</span><span className="tea-wide-year">{year}</span></div>
    <div className="tea-wide-words" data-glide="name">
      <h3 className="tea-wide-name">{name}</h3>
      {place && <div className="tea-wide-place">{place}</div>}
      {note && <p className="tea-wide-note">{note}</p>}
    </div>
    {figures && <div className="tea-wide-figures">{figures}</div>}
    {foot && <div className="tea-wide-foot">{foot}</div>}
    {status && <div className="tea-wide-status">{status}</div>}
    {children}
  </article>;
}

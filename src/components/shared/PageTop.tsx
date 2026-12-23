import React from 'react';
import { PageBack } from './PageBack';

interface PageTopProps {
  title: React.ReactNode;
  /** Back at the top left: `true` for the page before, or what the page's own Back needs. */
  back?: boolean | React.ComponentProps<typeof PageBack>;
  /** One quiet word over the title, for a page with no Back. */
  label?: React.ReactNode;
  /** One sentence under the title. */
  line?: React.ReactNode;
  /** A figure or a button on the title's own line, at the right. */
  aside?: React.ReactNode;
  /** The page's tabs, over the hairline that closes the top. */
  tabs?: React.ReactNode;
  /** A Manage room or a working screen: the same order, a size smaller and closer set. */
  room?: boolean;
  className?: string;
}

/**
 * The one top of a page (Adrian, 2026-12-23): Back or a small label, the
 * title, one line, then the tabs, all on the left edge of `.page-column`.
 * The row over the title keeps its height whether or not it holds anything,
 * so the title stands in the same place from page to page.
 */
export const PageTop: React.FC<PageTopProps> = ({ title, back, label, line, aside, tabs, room, className = '' }) => (
  <header className={`page-top ${room ? 'page-top--room' : ''} ${className}`}>
    <div className="page-top__lead" data-empty={!back && !label ? '' : undefined}>
      {back && <PageBack {...(back === true ? {} : back)} />}
      {/* A div, not a paragraph: a loading outline sets a shimmer bar here. */}
      {label && <div className="label-caps">{label}</div>}
    </div>
    <div className="page-top__title">
      <div className="page-top__words">
        <h1 className={`${room ? 'type-section-heading' : 'type-page-title'} m-0 break-words`}>{title}</h1>
        {line && <p className="page-top__line">{line}</p>}
      </div>
      {aside && <div className="page-top__aside">{aside}</div>}
    </div>
    {tabs && <div className="page-top__tabs">{tabs}</div>}
  </header>
);

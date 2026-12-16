import React from 'react';
import { Link } from 'react-router-dom';
import type { TeaMenuItem } from '../../types/events';

interface TeaMenuPreviewProps {
  teaMenu: TeaMenuItem[];
  eventDate: string;
  className?: string;
}

function isRevealed(item: TeaMenuItem, eventDate: string): boolean {
  const now = new Date();
  const event = new Date(eventDate);

  // Day-of: all revealed
  if (now.toDateString() === event.toDateString() || now > event) {
    return true;
  }

  // If item has a specific reveal date
  if (item.revealDate) {
    return now >= new Date(item.revealDate);
  }

  // No reveal date: the invitation already names this tea to anyone with the
  // link, so the guest's own pass names it too (they look it up before coming).
  return true;
}

const TeaMenuPreview: React.FC<TeaMenuPreviewProps> = ({ teaMenu, eventDate, className = '' }) => {
  const sortedMenu = [...teaMenu].sort((a, b) => (a.brewOrder ?? 0) - (b.brewOrder ?? 0));

  return (
    <div className={`${className}`}>
      <h3 className="font-display text-ui-20 text-tea-text mb-2">Tea Menu</h3>
      <p className="text-ui-12 text-tea-text-sec uppercase tracking-[0.2em] mb-6">
        {sortedMenu.length} {sortedMenu.length === 1 ? 'selection' : 'selections'} curated for this session
      </p>

      <div className="space-y-4">
        {sortedMenu.map((item, index) => {
          const revealed = isRevealed(item, eventDate);

          return (
            <div
              key={item.id}
              className="relative p-4 bg-tea-surface border border-tea-border rounded-md transition-all duration-500"
            >
              {revealed ? (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-ui-10 uppercase tracking-[0.2em] text-tea-gold">
                          {item.productType || `Tea ${index + 1}`}
                        </span>
                      </div>
                      <h4 className="font-display text-ui-16 text-tea-text">
                        {/* A shop tea opens the shop's own page; a tea the host only named stays text. */}
                        {item.shopPath
                          ? <Link to={item.shopPath} className="tap-target inline-flex items-center underline decoration-tea-border underline-offset-4 hover:text-tea-gold">{item.customName || item.productName}</Link>
                          : (item.customName || item.productName)}
                      </h4>
                    </div>
                    <span className="text-tea-gold/30 font-display text-2xl leading-none shrink-0">
                      {index + 1}
                    </span>
                  </div>
                  {item.customDescription && (
                    <p className="text-ui-14 text-tea-text-sec leading-relaxed mt-3 border-t border-tea-border pt-3">
                      {item.customDescription}
                    </p>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-tea-gold/30 font-display text-2xl leading-none shrink-0">
                    {index + 1}
                  </span>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1.5">
                      <div className="h-2 w-16 bg-tea-text-sec/10 rounded-md" />
                    </div>
                    <p className="font-display text-ui-14 text-tea-text-sec italic">
                      A special tea awaits...
                    </p>
                    <div className="h-2 w-32 bg-tea-text-sec/5 rounded-md mt-2" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TeaMenuPreview;

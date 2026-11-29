// Upgrade 3, minimal (Adrian, 2026-11-29: "super minimal"): a person who has
// bought before sees one quiet line, their last teas, and Same again. Matched
// by the email on their invoice, so no Save is needed. Their next seat shows
// only when they have one.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { PREVIEW_RETURNING, PREVIEW_TEAS } from './fixtures';

export const WelcomeBack: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [inOrder, setInOrder] = useState(false);
  const who = PREVIEW_RETURNING;
  const teas = who.lastOrder.lines.map(line => PREVIEW_TEAS.find(t => t.id === line.teaId)!);
  return (
    <section
      aria-label="Welcome back"
      data-testid="home-welcome-back"
      className={`font-body text-ui-14 text-tea-text-sec lg:flex lg:items-baseline lg:justify-between lg:gap-10 ${className}`}
    >
      <p className="text-balance">
        <span className="font-display text-ui-20 italic text-tea-text">Welcome back, {who.name}.</span>{' '}
        {teas.map((tea, i) => (
          <React.Fragment key={tea.id}>
            {i > 0 && ', '}
            <Link to={`/shop/product/${tea.slug}`} className="hover:text-tea-gold">{tea.given_name}</Link>
          </React.Fragment>
        ))}
        {'. '}
        {inOrder
          ? <span role="status" className="italic text-tea-gold">In your order</span>
          : <button type="button" onClick={() => setInOrder(true)} className="tap-target -my-3 italic text-tea-gold hover:text-tea-gold-lt">Same again</button>}
      </p>
      <p className="mt-1 text-balance lg:mt-0 lg:shrink-0">
        <Link to="/events" className="hover:text-tea-gold">{who.nextSeat.title}, {who.nextSeat.when}</Link>
      </p>
    </section>
  );
};

// Upgrade 3: a person who has bought before comes back to their own teas.
// Shown only to someone signed in whose email is on an invoice (matched by
// the site, no Save needed). "Same again" puts last time's teas, at last
// time's weights, into the order in one tap.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { quoteForDisplay } from '../../../lib/teaPricing';
import { useShopPrice } from '../../../components/shop/shopPrice';
import { PREVIEW_RETURNING, PREVIEW_TEAS } from './fixtures';

export const WelcomeBack: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [inOrder, setInOrder] = useState(false);
  const [sent, setSent] = useState(false);
  const shopPrice = useShopPrice();
  const who = PREVIEW_RETURNING;
  const lines = who.lastOrder.lines.map(line => {
    const tea = PREVIEW_TEAS.find(t => t.id === line.teaId)!;
    const quote = quoteForDisplay(tea.retail_price_per_gram_usd, line.grams, { form: tea.form, stockG: tea.stock_grams });
    return { tea, grams: line.grams, price: shopPrice.total(quote.totalUsd) };
  });
  return (
    <section aria-labelledby="welcome-back-heading" data-testid="home-welcome-back" className={className}>
      <div className="max-w-2xl">
      <h2 id="welcome-back-heading" className="font-display text-ui-24 text-tea-text">Welcome back, {who.name}</h2>
      <p className="mt-1 font-sans text-ui-12 text-tea-text-sec">Your teas from {who.lastOrder.when}</p>
      <ul className="mt-3">
        {lines.map(line => (
          <li key={line.tea.id} className="border-b border-tea-border">
            <Link to={`/shop/product/${line.tea.slug}`} className="tap-target flex items-baseline justify-between gap-3 py-3 hover:text-tea-gold">
              <span className="min-w-0 break-words font-body text-ui-16 text-tea-text">{line.tea.given_name}</span>
              <span className="shrink-0 font-sans text-ui-14 text-tea-text-sec">{line.grams} g · <span className="text-tea-gold">{line.price}</span></span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {inOrder ? (
          <>
            <p className="font-body text-ui-16 text-tea-text" role="status">Both teas are in your order.</p>
            {sent
              ? <p className="font-sans text-ui-14 text-tea-text-sec" role="status">Here WhatsApp opens with the order written. Nothing is sent from the preview.</p>
              : <button type="button" className="btn-primary tap-target" onClick={() => setSent(true)}>Send the order</button>}
          </>
        ) : (
          <button type="button" className="btn-primary tap-target" onClick={() => setInOrder(true)}>Same again</button>
        )}
      </div>
      <Link to="/events" className="mt-5 block border-t border-tea-border pt-4 hover:text-tea-gold">
        <span className="block font-sans text-ui-12 text-tea-text-sec">Your seat</span>
        <span className="block font-body text-ui-16 text-tea-text">{who.nextSeat.title}</span>
        <span className="block font-sans text-ui-14 text-tea-text-sec">{who.nextSeat.when} · {who.nextSeat.where}</span>
      </Link>
      </div>
    </section>
  );
};

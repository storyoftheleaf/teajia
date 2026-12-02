import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { StoreLaunchPlaybook } from '../components/storeLaunch/StoreLaunchPlaybook';
import { useStepParam } from '../hooks/useStepParam';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { TYPOGRAPHY_CLASSES } from '../designTokens';

const WHATSAPP_NUMBER = import.meta.env.VITE_WHATSAPP_NUMBER || '';

/* Open a tea shop, one of the four ways inside "Your tea space" (Adrian,
   2026-12-02): a short explanation first, and the six-step setup form only
   once a shop is agreed (?v=steps). */
export const SHOP_GETS = [
  'A shop page of your own, with your teas, your words and your photographs.',
  'Teas from the Teajia catalog to start from, alongside any of your own.',
  'Stock, invoices and a record of every send, the same tools this shop runs on.',
  'Orders as conversations: customers message you, and every order is a personal exchange.',
  'Tables and tastings you can host and invite people to.',
];

export const SHOP_STEPS = [
  "Your shop's name, where it is, and how customers reach you.",
  'Who can sign in and help.',
  'Your first teas, priced and in stock.',
  'Your page, checked as a first-time visitor would see it.',
  'One practice order, start to finish.',
  'Your first tasting, if you want one.',
];

const ASK_MESSAGE = "Hello, I'd like to open a tea shop on Teajia. I'm in: \nI'd like to sell: ";

const OpenATeaShop: React.FC = () => (
  <div className="min-h-screen bg-tea-bg pb-nav-gap">
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8 md:py-12">
      <Link to="/start?way=open-a-space" className={`${TYPOGRAPHY_CLASSES.label} tap-target inline-flex items-center text-tea-text-sec hover:text-tea-text`}>
        Your tea space
      </Link>

      <header className="mt-8 mb-12">
        <h1 className={`${TYPOGRAPHY_CLASSES.h1} text-tea-text`}>Open a tea shop</h1>
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec mt-4 max-w-xl`}>
          Your own shop, your own name, with the tools and the tea behind it.
        </p>
      </header>

      <section className="mb-12">
        <h2 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text mb-5`}>What your shop gets</h2>
        <ul className="border-t border-tea-border">
          {SHOP_GETS.map((line) => (
            <li key={line} className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec border-b border-tea-border py-4`}>{line}</li>
          ))}
        </ul>
      </section>

      <section className="mb-12">
        <h2 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text mb-5`}>From the first order to the shelf</h2>
        <ol className="space-y-4">
          {SHOP_STEPS.map((step, i) => (
            <li key={step} className="flex gap-4 items-start">
              <span className="shrink-0 text-ui-12 text-tea-gold font-display italic">{i + 1}</span>
              <span className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec`}>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t border-tea-border pt-10">
        <h2 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text mb-3`}>Ask about opening a shop</h2>
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec mb-6 max-w-xl`}>
          Say where you are and what you want to sell. The setup steps open once the shop is agreed.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <a
            href={buildWhatsAppUrl(WHATSAPP_NUMBER, ASK_MESSAGE)}
            target="_blank"
            rel="noreferrer"
            className="btn-primary btn-primary-lg"
          >
            Ask about opening a shop
          </a>
          <Link to="?v=steps" className="tap-target inline-flex items-center text-ui-13 text-tea-text-sec hover:text-tea-text">
            Already agreed? Open the setup steps
          </Link>
        </div>
      </section>
    </div>
  </div>
);

const StoreLaunchPlaybookPage: React.FC = () => {
  const [view] = useStepParam('v');
  return (
    <>
      <Helmet>
        <title>Open a tea shop · Teajia</title>
        <meta
          name="description"
          content="Open a tea shop under your own name on Teajia: your own page, teas to start from, stock, invoices, and orders as conversations."
        />
      </Helmet>
      {view === 'steps' ? <StoreLaunchPlaybook mode="public" /> : <OpenATeaShop />}
    </>
  );
};

export default StoreLaunchPlaybookPage;

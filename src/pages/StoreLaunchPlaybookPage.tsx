import { OFFERINGS_PATH } from '../lib/routes';
import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { StoreLaunchPlaybook } from '../components/storeLaunch/StoreLaunchPlaybook';
import { useStepParam } from '../hooks/useStepParam';
import { useTeajiaWhatsApp } from '../hooks/useTeajiaWhatsApp';
import { contactPath, resolveContactChannels } from '../lib/contact';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import {
  ActionBand, BandDrawing, BandList, BandPhoto, BandRun, CoverBand, SplitBand, TeaSpaceRoot,
} from '../components/teaSpace/TeaSpaceBands';
import { ShelfDrawing } from '../components/teaSpace/drawings';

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

const OpenATeaShop: React.FC = () => {
  const { whatsapp } = resolveContactChannels({ whatsappNumber: useTeajiaWhatsApp(), message: ASK_MESSAGE });
  return (
  <TeaSpaceRoot>
    <CoverBand
      src="/start/practice-row-1.webp"
      back={
        <Link to={`${OFFERINGS_PATH}?way=open-a-space`} className={`${TYPOGRAPHY_CLASSES.label} tap-target inline-flex items-center px-3 text-tea-text-sec hover:text-tea-text`}>
          Your tea space
        </Link>
      }
      title="Open a"
      italic="tea shop"
      lede="Your own shop, your own name, with the tools and the tea behind it."
    />

    <BandRun>
      <SplitBand title="What your shop gets" level={2} media={<BandDrawing small><ShelfDrawing /></BandDrawing>}>
        <BandList items={SHOP_GETS} />
      </SplitBand>
      <SplitBand title="From the first order to the shelf" level={2} media={<BandPhoto src="/start/practice-cover.webp" position="50% 50%" />}>
        <BandList items={SHOP_STEPS} numbered />
      </SplitBand>
    </BandRun>

    <ActionBand
      src="/start/practice-row-4.webp"
      position="50% 45%"
      title="Ask about opening a shop"
      line="Say where you are and what you want to sell. The setup steps open once the shop is agreed."
      headingId="ask-about-a-shop"
    >
      <div className="flex flex-wrap items-center gap-4">
        {whatsapp ? (
          <a href={whatsapp.href} target="_blank" rel="noreferrer" className="btn-primary btn-primary-lg">
            Ask about opening a shop
          </a>
        ) : (
          <Link to={contactPath('opening a tea shop')} className="btn-primary btn-primary-lg">
            Ask about opening a shop
          </Link>
        )}
        <Link to="?v=steps" className="tap-target inline-flex items-center text-ui-13 text-tea-text-sec hover:text-tea-text">
          Already agreed? Open the setup steps
        </Link>
      </div>
    </ActionBand>
  </TeaSpaceRoot>
  );
};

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

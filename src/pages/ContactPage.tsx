import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useQuery } from '@tanstack/react-query';
import { GroupHead, IndexRow, IndexRowButton } from '../components/people/immersive';
import { InquiryForm } from '../components/advise/InquiryForm';
import { fetchStore } from '../lib/storefrontApi';
import { DEFAULT_STORE_SLUG } from '../lib/publicCartDomain';
import { resolveContactChannels } from '../lib/contact';
import { INSTAGRAM_URL } from '../lib/siteMeta';

export const CONTACT_EMAIL = 'hello@teajia.com';

/**
 * Every way to reach Teajia on one page, linked from the footer (Adrian,
 * 2026-12-15: "a contact page that has all the things linked in on that one
 * specific page"). WhatsApp comes first because every conversation at Teajia
 * happens there; its number is the house shop's own, so it changes in one place.
 * Writing here, without leaving the site, uses the shared InquiryForm, which
 * lands with the shop's other inquiries in Manage (Adrian, 2026-12-15).
 */
export default function ContactPage() {
  const [writing, setWriting] = useState(false);
  const store = useQuery({ queryKey: ['storefront', 'store', DEFAULT_STORE_SLUG], queryFn: () => fetchStore(DEFAULT_STORE_SLUG), retry: false });
  const channels = resolveContactChannels({
    whatsappNumber: store.data?.whatsapp_number,
    email: CONTACT_EMAIL,
    subject: 'Hello from teajia.com',
    message: 'Hello Teajia, ',
  });
  return (
    <div className="animate-[fadeIn_0.6s_ease-out] max-w-3xl mx-auto px-4 md:px-6 pt-12 pb-24 pb-nav-gap-lg">
      <Helmet>
        <title>Contact · Teajia</title>
        <meta name="description" content="Write to Teajia on WhatsApp or by email, or follow along on Instagram." />
      </Helmet>
      <header className="mb-12 text-center">
        <p className="label-caps mb-3">Contact</p>
        <h1 className="h1">Write to Teajia</h1>
      </header>
      <section aria-label="Ways to reach Teajia">
        <GroupHead label="Ways to reach us" />
        <IndexRowButton onClick={() => setWriting(true)} title="Write here" dek="A note to Teajia, without leaving the page." />
        {channels.whatsapp && <IndexRow to={channels.whatsapp.href} external title="WhatsApp" dek="A message, a question about a tea, an order." />}
        {channels.email && <IndexRow to={channels.email.href} external title="Email" dek={CONTACT_EMAIL} />}
        <IndexRow to={INSTAGRAM_URL} external title="Instagram" dek="Tables, teas and spaces as they happen." />
      </section>
      <InquiryForm isOpen={writing} onClose={() => setWriting(false)} preselect="Something else" note />
    </div>
  );
}

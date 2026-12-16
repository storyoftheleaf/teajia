import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useQuery } from '@tanstack/react-query';
import { GroupHead, IndexRowButton } from '../components/people/immersive';
import { InquiryForm } from '../components/advise/InquiryForm';
import { fetchStore } from '../lib/storefrontApi';
import { DEFAULT_STORE_SLUG } from '../lib/publicCartDomain';
import { useLocation } from 'react-router-dom';
import { contactAbout, resolveContactChannels } from '../lib/contact';
import { INSTAGRAM_URL } from '../lib/siteMeta';
import { Icons } from '../components/Icons';

const CONTACT_EMAIL = 'hello@teajia.com';

/**
 * Every way to reach Teajia on one page, linked from the footer (Adrian,
 * 2026-12-15: "a contact page that has all the things linked in on that one
 * specific page"). WhatsApp comes first because every conversation at Teajia
 * happens there; its number is the house shop's own, so it changes in one place.
 * Writing here, without leaving the site, uses the shared InquiryForm, which
 * lands with the shop's other inquiries in Manage (Adrian, 2026-12-15).
 * WhatsApp, email and Instagram are buttons at the top, one tap each, for
 * people who would rather use their own app (Adrian, 2026-12-15).
 * A link here can say what the person is writing about (`contactPath`): the
 * page says it under the title and every way of writing starts from it.
 */
export default function ContactPage() {
  const [writing, setWriting] = useState(false);
  const about = contactAbout(useLocation().search);
  const store = useQuery({ queryKey: ['storefront', 'store', DEFAULT_STORE_SLUG], queryFn: () => fetchStore(DEFAULT_STORE_SLUG), retry: false });
  const channels = resolveContactChannels({
    whatsappNumber: store.data?.whatsapp_number,
    email: CONTACT_EMAIL,
    subject: about ? about.charAt(0).toUpperCase() + about.slice(1) : 'Hello from teajia.com',
    message: about ? `Hello Teajia, I am writing about ${about}. ` : 'Hello Teajia, ',
  });
  const ways = (
      <nav aria-label="Ways to reach Teajia" className="flex flex-wrap gap-3">
          {channels.whatsapp && (
            <a href={channels.whatsapp.href} target="_blank" rel="noopener noreferrer" className="btn-primary btn-lg w-full gap-2">
              <Icons.Message className="h-4 w-4" aria-hidden="true" />WhatsApp
            </a>
          )}
          {channels.email && (
            <a href={channels.email.href} className="btn-secondary btn-lg min-w-0 flex-1 gap-2">
              <Icons.Mail className="h-4 w-4" aria-hidden="true" />Email
            </a>
          )}
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-lg min-w-0 flex-1 gap-2">
            <Icons.Instagram className="h-4 w-4" aria-hidden="true" />Instagram
          </a>
      </nav>
  );
  return (
    <div className="animate-[fadeIn_0.6s_ease-out] max-w-3xl mx-auto px-4 md:px-6 pt-12 pb-24 pb-nav-gap-lg">
      <Helmet>
        <title>Contact · Teajia</title>
        <meta name="description" content="Write to Teajia on WhatsApp or by email, or follow along on Instagram." />
      </Helmet>
      <header className="mb-12 text-center">
        <p className="label-caps mb-3">Contact</p>
        <h1 className="h1">Write to Teajia</h1>
        {about && <p className="subtitle mt-3" data-testid="contact-about">About {about}</p>}
      </header>
      {ways}
      <section aria-label="Write here">
        <GroupHead label="Or write here" />
        <IndexRowButton onClick={() => setWriting(true)} title="Write to Teajia" dek="A note, without leaving the page." />
      </section>
      <InquiryForm isOpen={writing} onClose={() => setWriting(false)} note elsewhere={ways} opening={about ? `About ${about}: ` : undefined} />
    </div>
  );
}

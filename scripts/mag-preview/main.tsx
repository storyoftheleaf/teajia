import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { BrowserRouter } from 'react-router-dom';
import '../../src/styles/tailwind.css';
import '../../src/styles/card-utilities.css';
import ConversationArticle from '../../src/pages/read/conversation/ConversationArticle';
import type { ConversationSpec } from '../../src/pages/read/conversation/spec';
import type { Story } from '../../src/pages/read/conversation/magSend';
import { EmblemLoader } from '../../src/components/shared/EmblemLoader';
import { PublicationCheck, usePublicationResume } from '../../src/pages/read/PublicationCheck';

type Preview = {
  piece: string;
  story: Story;
  frame: Pick<ConversationSpec, 'title' | 'dek' | 'subject' | 'credit'> & { author: string };
};

async function readEdition(): Promise<ConversationSpec> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch('/edition.json', { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error('No preview edition.');
    const { piece, frame, story }: Preview = await response.json();
    return {
      ...frame,
      ...story,
      slug: piece,
      path: '/',
      source: '',
      pageTitle: `${frame.title.join(' ')} · Private Magazine Preview`,
      images: '/photos/',
      speakers: { author: frame.author, subject: frame.subject.name },
      form: 'story',
      author: { name: frame.author, links: [] },
      next: [],
    };
  } finally {
    window.clearTimeout(timer);
  }
}

function PrivateEdition() {
  const [spec, setSpec] = useState<ConversationSpec | null>();
  const latestRead = useRef(0);
  const recheck = useCallback(async () => {
    const read = ++latestRead.current;
    try {
      const fresh = await readEdition();
      // The launcher keeps the same snapshot for its entire session.
      if (read === latestRead.current) setSpec(current => current ?? fresh);
    } catch {
      if (read === latestRead.current) setSpec(null);
    }
  }, []);
  const checking = usePublicationResume(recheck);
  useEffect(() => { void recheck(); }, [recheck]);

  if (!spec) {
    if (checking || spec === undefined) return <EmblemLoader />;
    return <p role="alert">Could not load the private edition.</p>;
  }
  return (
    <PublicationCheck checking={checking} pendingTitle="Private Magazine Preview">
      <ConversationArticle spec={spec} privatePreview />
    </PublicationCheck>
  );
}

const root = createRoot(document.getElementById('root')!);
root.render(<HelmetProvider><BrowserRouter><PrivateEdition /></BrowserRouter></HelmetProvider>);

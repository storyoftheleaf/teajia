import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '../src/styles/tailwind.css';
import { useAppStore } from '../src/lib/store';
import { clearToken, currentSignInToken, setToken } from '../src/lib/api';
import { EditableText, StoryEditProvider } from '../src/pages/read/storyEdit';
import StoryEditorBar, { EditWord } from '../src/pages/read/StoryEditorBar';
import { ImmersiveNav, ImmersiveRoot } from '../src/pages/read/immersive';

const fixtureToken = currentSignInToken();
const search = new URLSearchParams(location.search);
const styled = search.has('styled');
useAppStore.getState().setDevAdmin(true);
createRoot(document.getElementById('root')!).render(
  <StoryEditProvider slug="porcelain-and-tea" requireDraftReview>
    {styled ? <BrowserRouter>
      <ImmersiveRoot>
        <ImmersiveNav backTo={null} progress={0} actions={<EditWord />} />
        <EditableText as="h1" className="px-6 py-24 font-display text-page-title" field="title-1">Fixture title</EditableText>
        <StoryEditorBar inBar />
      </ImmersiveRoot>
    </BrowserRouter> : <>
      <EditableText as="h1" field="title-1">Fixture title</EditableText>
      <StoryEditorBar />
    </>}
    {search.has('audienceFixture') && <>
      <button type="button" onClick={() => {
        clearToken();
        useAppStore.setState({ isDevAdmin: false, memberships: [], platformRole: null });
      }}>Switch fixture to visitor</button>
      <button type="button" onClick={() => {
        if (fixtureToken) setToken(fixtureToken);
        useAppStore.getState().setDevAdmin(true);
      }}>Switch fixture to editor</button>
    </>}
  </StoryEditProvider>,
);

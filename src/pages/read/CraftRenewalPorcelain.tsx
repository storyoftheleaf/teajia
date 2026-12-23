/**
 * Yan Jinwen: Porcelain and Tea. The words and photographs live in
 * conversation/pieces/porcelainAndTea.ts; the layout is the shared
 * conversation template, so a change to either reaches every conversation.
 */
import React from 'react';
import ConversationArticle from './conversation/ConversationArticle';
import { StoryScroll } from '../../lookPreview/StoryScroll';
import { useNewLook } from '../../lookPreview/look';
import { porcelainAndTea } from './conversation/pieces/porcelainAndTea';

const CraftRenewalPorcelain: React.FC = () => <>{useNewLook() && <StoryScroll />}<ConversationArticle spec={porcelainAndTea} /></>;

export default CraftRenewalPorcelain;

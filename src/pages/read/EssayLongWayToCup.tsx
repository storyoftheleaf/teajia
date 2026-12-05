/**
 * Adrian Rasmussen: Just Leaf and Water. The words and photographs live
 * in conversation/pieces/longWayToTheCup.ts; the layout is the shared
 * conversation template, the one Porcelain and Tea uses.
 */
import React from 'react';
import ConversationArticle from './conversation/ConversationArticle';
import { longWayToTheCup } from './conversation/pieces/longWayToTheCup';

const EssayLongWayToCup: React.FC = () => <ConversationArticle spec={longWayToTheCup} />;

export default EssayLongWayToCup;

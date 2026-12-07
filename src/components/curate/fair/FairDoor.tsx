import React from 'react';
import { Link } from 'react-router-dom';
import { selectIsOwnerTier, useAppStore } from '../../../lib/store';
import { FAIR_CAPTURE_PATH } from '../BringInSheet';

/** Fair capture one tap from Curate's top row (Adrian, 2026-12-07: "it should be
 *  direct access from there"). Shown to the shop's owners, who can start imports. */
export const FairDoor: React.FC = () => {
  const owner = useAppStore(selectIsOwnerTier);
  if (!owner) return null;
  return (
    <Link to={FAIR_CAPTURE_PATH} data-testid="curate-fair-door"
      className="tap-target ml-auto flex min-h-tap shrink-0 items-center px-2 text-ui-12 font-medium text-tea-gold hover:text-tea-text">
      Fair
    </Link>
  );
};

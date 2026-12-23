import React from 'react';
import { useAdminBack } from '../../admin/hooks/useAdminBack';
import { Icons } from '../Icons';

/**
 * The one Back at the top left of a page. It steps to the page before; opened
 * straight from a link, where there is none, it goes to `fallback`. A page
 * whose Back closes a step of its own passes `onBack`.
 */
export const PageBack: React.FC<{ fallback?: string; onBack?: () => void; className?: string }> = ({
  fallback = '/account',
  onBack,
  className = '',
}) => {
  const back = useAdminBack(fallback);
  return (
    <button
      type="button"
      onClick={onBack ?? back}
      className={`tap-target inline-flex items-center gap-1.5 text-ui-13 text-tea-text-sec transition-colors hover:text-tea-text ${className}`}
    >
      <Icons.Back className="h-4 w-4" aria-hidden="true" />
      <span>Back</span>
    </button>
  );
};

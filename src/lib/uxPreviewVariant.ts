import { createContext, useContext } from 'react';

/**
 * UX preview only (preview branch, never merged): which upgrade the
 * /ux-preview/invoices switch is showing. 0 is the site as it is now, so every
 * real screen behaves exactly as before outside the preview.
 */
export const UxPreviewContext = createContext<number>(0);

/** True while the preview is showing upgrade `n`. */
export function useUxUpgrade(n: number): boolean {
  return useContext(UxPreviewContext) === n;
}

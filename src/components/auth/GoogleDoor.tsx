import type { ReactNode } from 'react';
import { LogoEmblem } from '../Logos/LogoEmblem';

/**
 * The Continue with Google link on the sign-in and sign-up pages, in Teajia's
 * own colours with Teajia's mark (Adrian, 2026-12-16: not the rainbow G). The
 * page builds the address, so where the link goes stays with the page.
 */
export function GoogleDoor({ href, onClick, children }: { href: string; onClick?: () => void; children: ReactNode }) {
  return (
    <a href={href} onClick={onClick} data-testid="google-door"
      className="flex min-h-tap w-full items-center justify-center gap-2.5 rounded-md border border-tea-border bg-tea-accent-sub px-3 py-2 font-sans text-ui-14 text-tea-text transition-colors hover:bg-tea-elevated focus-visible:border-tea-gold focus-visible:outline-none">
      <LogoEmblem size={22} className="shrink-0 text-tea-gold-lt" ariaLabel="" />
      {children}
    </a>
  );
}

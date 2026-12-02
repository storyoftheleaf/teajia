// The invitation as a pass (Adrian, 2026-12-02: "I like option 3, the ticket
// style"). The WhatsApp link opens this: the first page of the site most
// guests ever see. One card holds the photograph, what and when, who hosts,
// how many seats are taken, and under its tear line the ask itself, so a
// guest asks for a seat without leaving the card. After asking, the same
// card is their pass. Designs: /mnt/project-files/guest-journey/invite-looks/.
import React from 'react';

type PassFact = { label: string; value: React.ReactNode; note?: React.ReactNode };

export function seatsTakenWords(capacity: number | null, remaining: number): string | null {
  if (!capacity || capacity <= 0) return null;
  const taken = Math.min(capacity, Math.max(0, capacity - remaining));
  return `${taken} of ${capacity} seats taken`;
}

/** One dot a seat, filled when taken. Only for a table small enough to count at a glance. */
export function SeatDots({ capacity, remaining }: { capacity: number | null; remaining: number }) {
  if (!capacity || capacity <= 0 || capacity > 12) return null;
  const taken = Math.min(capacity, Math.max(0, capacity - remaining));
  return (
    <span className="mt-2 flex flex-wrap gap-1.5" aria-hidden="true" data-testid="pass-seat-dots">
      {Array.from({ length: capacity }, (_, index) => (
        <span key={index} className={`h-3 w-3 rounded-full border border-tea-gold ${index < taken ? 'bg-tea-gold' : 'bg-transparent'}`} />
      ))}
    </span>
  );
}

export function InvitationPass({
  photoUrl, photoAlt, eyebrow, title, subtitle, line, facts, children,
}: {
  photoUrl?: string | null;
  photoAlt: string;
  /** "Adrian invites you", or "Your pass" once the seat is asked for. */
  eyebrow: string;
  title: string;
  subtitle?: string | null;
  /** One more plain line under the title, such as what the seat asks of the guest. */
  line?: React.ReactNode;
  facts: PassFact[];
  /** What sits under the tear line: the ask, or the guest's own pass. */
  children: React.ReactNode;
}) {
  return (
    <article className="overflow-hidden rounded-xl border border-tea-border bg-tea-surface" data-testid="invitation-pass">
      {photoUrl && (
        <img src={photoUrl} alt={photoAlt} fetchPriority="high"
          className="block aspect-[16/9] w-full object-cover" />
      )}
      <div className="px-5 pb-5 pt-5 sm:px-7">
        <p className="label-caps text-tea-gold">{eyebrow}</p>
        <h1 className="mt-2 break-words font-display text-ui-32 leading-tight text-tea-text">{title}</h1>
        {subtitle && <p className="subtitle mt-1">{subtitle}</p>}
        {line && <p className="mt-2 break-words text-ui-14 text-tea-text-sec">{line}</p>}
        {facts.length > 0 && (
          <dl className="mt-5 grid grid-cols-2 border-t border-tea-border">
            {facts.map((fact, index) => (
              <div key={fact.label}
                className={`min-w-0 py-4 ${index % 2 === 0 ? 'pr-3' : 'border-l border-tea-border pl-4'} ${index >= 2 ? 'border-t border-tea-border' : ''}`}>
                <dt className="label-caps text-tea-text-sec">{fact.label}</dt>
                <dd className="mt-1 break-words font-display text-ui-20 leading-snug text-tea-text">{fact.value}</dd>
                {fact.note && <dd className="break-words text-ui-14 italic text-tea-text-sec">{fact.note}</dd>}
              </div>
            ))}
          </dl>
        )}
      </div>
      {/* The tear line, with a notch cut from each side. */}
      <div className="relative" aria-hidden="true">
        <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border border-tea-border bg-tea-bg" />
        <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border border-tea-border bg-tea-bg" />
        <div className="mx-6 border-t border-dashed border-tea-border" />
      </div>
      <div className="px-5 pb-6 pt-5 sm:px-7">{children}</div>
    </article>
  );
}

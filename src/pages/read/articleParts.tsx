/**
 * @color-literals. The Read section is one always-dark editorial surface.
 * Rationale, and the conditions on this exception, in read/immersive.tsx.
 */
/**
 * The small parts the Read articles share: the words under a plate, the plate's
 * own label, a row of facts, and a conversation's numbered movement.
 */
import React from 'react';
import { S, C, F } from './immersive';

export const plateLabel: React.CSSProperties = { position: 'absolute', left: 14, bottom: 12, fontFamily: F.mono, fontSize: 'var(--fs-read-plate-label)', letterSpacing: '0.18em', textTransform: 'uppercase', color: C.gold };
export const cap: React.CSSProperties = { fontFamily: F.body, fontStyle: 'italic', fontSize: 'var(--fs-read-caption)', lineHeight: 1.5, color: C.dim, marginTop: 12 };
/** An essay's paragraph. */
export const pBody: React.CSSProperties = { fontFamily: F.body, fontSize: S.body, lineHeight: 1.8, color: C.taupe, margin: '0 0 18px' };
/** An answer in a conversation: the essay's paragraph, set a little closer. */
export const pAnswer: React.CSSProperties = { ...pBody, margin: '0 0 16px' };
const qStyle: React.CSSProperties = { fontFamily: F.display, fontStyle: 'italic', fontWeight: 500, fontSize: 'var(--fs-read-question)', lineHeight: 1.34, color: C.warm, margin: '0 0 18px', paddingLeft: 'var(--read-question-indent)', borderLeft: `2px solid ${C.gold}` };

/** The "In brief" box: the name of a fact, and the fact. */
export const briefK: React.CSSProperties = { fontFamily: F.ui, fontSize: 'var(--fs-read-fact-key)', letterSpacing: '0.06em', textTransform: 'uppercase', color: C.dim };
export const briefV: React.CSSProperties = { fontFamily: F.body, fontSize: 'var(--fs-read-fact)', color: C.ink, textAlign: 'right' };

export const qa = (q: string, body: React.ReactNode) => ({ q, body });

/** One numbered part of a conversation: its rule and label, then each question with its answer. */
export const Movement: React.FC<{ numeral: string; label: string; items: { q: string; body: React.ReactNode }[] }> = ({ numeral, label, items }) => (
  <section style={{ maxWidth: 680, margin: '0 auto', padding: '0 var(--space-6)' }}>
    <div data-reveal style={{ display: 'flex', alignItems: 'center', gap: 18, margin: 'clamp(34px,5vw,56px) 0 clamp(30px,4vw,44px)' }}>
      <span style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 'var(--fs-read-numeral)', color: C.gold, lineHeight: 1 }}>{numeral}</span>
      <span style={{ flex: 1, height: 'var(--border-w)', background: 'rgb(var(--tj-read-gold-rgb) / 0.22)' }} />
      <span style={{ fontFamily: F.ui, fontSize: 'var(--fs-read-kicker)', fontWeight: 500, letterSpacing: '0.24em', textTransform: 'uppercase', color: C.dim }}>{label}</span>
    </div>
    {items.map((it, i) => (
      <div key={i} data-reveal style={{ marginBottom: 'clamp(32px,5vw,50px)' }}>
        <p style={qStyle}>{it.q}</p>
        {it.body}
      </div>
    ))}
  </section>
);

export const FactRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <div style={{ fontFamily: F.ui, fontSize: 'var(--fs-read-kicker)', letterSpacing: '0.08em', textTransform: 'uppercase', color: C.dim, marginBottom: 8 }}>{label}</div>
    <div style={{ fontFamily: F.body, fontSize: 'var(--fs-read-fact)', color: C.ink }}>{value}</div>
  </div>
);

/** A hex colour at a given strength. */
export function hexA(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

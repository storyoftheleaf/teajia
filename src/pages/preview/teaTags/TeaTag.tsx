// One printed tea tag in one of three looks (design pass, 2026-12-03). The
// QR holds the tea's short address (tagUrl.ts); the name sits under or beside
// it in the shop's serif and the code is printed in two parts, "V1 T10".
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { printedCode, tagName, teaTagShortUrl } from './tagUrl';
import './teaTags.css';

export interface TagTea { code: string; name: string; chineseName?: string }
export type TagLook = 1 | 2 | 3;

// Type sizes in points, largest first, and how many lines the smallest may take.
const NAME_FIT: Record<TagLook, { sizes: number[]; lines: number }> = {
  1: { sizes: [7.5, 7, 6.5], lines: 2 },
  2: { sizes: [9.5, 8.5, 7.5], lines: 3 },
  3: { sizes: [8.5, 7.5, 7], lines: 2 },
};

/** The name at the largest size that fits its box; past the smallest, it ends in an ellipsis. */
function FitName({ text, look }: { text: string; look: TagLook }) {
  const { sizes, lines } = NAME_FIT[look];
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [clamped, setClamped] = useState(false);
  const [fonts, setFonts] = useState(false);
  useEffect(() => { void document.fonts.ready.then(() => setFonts(true)); }, []);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || clamped || box.scrollHeight <= box.clientHeight + 1) return;
    if (step < sizes.length - 1) setStep(step + 1);
    else setClamped(true);
  }, [step, clamped, fonts, sizes.length]);
  return (
    <div ref={ref} className="tea-tag-name" data-clamped={clamped || undefined}
      style={{ fontSize: `${sizes[step]}pt`, WebkitLineClamp: clamped ? lines : undefined, ...(clamped ? { height: 'auto' } : {}) }}>
      {text}
    </div>
  );
}

export function TeaTag({ tea, look, qrMm }: { tea: TagTea; look: TagLook; qrMm?: number }) {
  const url = teaTagShortUrl(tea.code);
  const [vendor, piece] = printedCode(tea.code);
  const { name, year } = tagName(tea.name);
  if (!url) return null;
  // Level M is asked for; the library raises it to Q by itself whenever the
  // address still fits version 2 (29 characters), which every code to V99T999 does.
  const qr = <QRCodeSVG value={url} level="M" size={100} bgColor="white" fgColor="black" />;
  const style = qrMm ? ({ '--tag-qr': `${qrMm}mm` } as React.CSSProperties) : undefined;
  const key = `${look}:${name}`;
  if (look === 2) {
    return (
      <div className="tea-tag tea-tag-2" style={style} data-tag-code={tea.code}>
        {qr}
        <div className="tea-tag-words">
          <FitName key={key} text={name} look={2} />
          {tea.chineseName && <div className="tea-tag-han">{tea.chineseName}</div>}
          <div className="tea-tag-code">{vendor} {piece}{year && <i> · {year}</i>}</div>
        </div>
      </div>
    );
  }
  if (look === 3) {
    return (
      <div className="tea-tag tea-tag-3" style={style} data-tag-code={tea.code}>
        <div className="tea-tag-top">
          {qr}
          <div className="tea-tag-code"><span>{vendor}</span><span>{piece}</span>{year && <i>{year}</i>}</div>
        </div>
        <div className="tea-tag-rule" />
        <FitName key={key} text={name} look={3} />
      </div>
    );
  }
  return (
    <div className="tea-tag tea-tag-1" style={style} data-tag-code={tea.code}>
      {qr}
      <FitName key={key} text={name} look={1} />
      <div className="tea-tag-code">{vendor} {piece}{year && <i> · {year}</i>}</div>
    </div>
  );
}

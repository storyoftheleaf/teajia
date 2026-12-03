// One printed tea tag in one of three looks (design pass, 2026-12-03). The
// QR holds the tea's short address (tagUrl.ts); the name sits under or beside
// it in Plus Jakarta Sans, the face the shop already serves that stays readable small, and the code is printed in two parts, "V1 T10".
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { printedCode, tagName, teaTagShortUrl } from './tagUrl';
import './teaTags.css';

export interface TagTea { code: string; name: string; chineseName?: string }
/** 1 to 3 are the first pass; 4 to 6 are the clean pass (QR, whole name, code and nothing else). */
export type TagLook = 1 | 2 | 3 | 4 | 5 | 6;

// The name's largest and smallest type size in points. The whole name always
// prints (Adrian, 2026-12-03: "I would rather have it be smaller so that you
// don't have dot dot dot"): it wraps and shrinks a quarter point at a time
// until it fits its box, and is never cut.
const NAME_FIT: Record<TagLook, { largest: number; smallest: number }> = {
  1: { largest: 6.5, smallest: 3.5 },
  2: { largest: 8, smallest: 4 },
  3: { largest: 7.5, smallest: 3.5 },
  4: { largest: 6.5, smallest: 3.5 },
  5: { largest: 7.5, smallest: 3.5 },
  6: { largest: 6.5, smallest: 3.5 },
};

/** The whole name at the largest size that fits its box. */
function FitName({ text, look }: { text: string; look: TagLook }) {
  const { largest, smallest } = NAME_FIT[look];
  const ref = useRef<HTMLDivElement>(null);
  const [fonts, setFonts] = useState(false);
  useEffect(() => { void document.fonts.ready.then(() => setFonts(true)); }, []);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    let size = largest;
    box.style.fontSize = `${size}pt`;
    while (size > smallest && (box.scrollHeight > box.clientHeight || box.scrollWidth > box.clientWidth)) {
      size -= 0.25;
      box.style.fontSize = `${size}pt`;
    }
    box.dataset.namePt = String(size);
    box.dataset.nameFits = String(box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth);
  }, [text, fonts, largest, smallest]);
  return <div ref={ref} className="tea-tag-name">{text}</div>;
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
  if (look >= 4) {
    // Clean pass (Adrian, 2026-12-03: "how can this design be 10x cleaner"):
    // three things only, one face, one weight, the name exactly as Curate has it.
    return (
      <div className={`tea-tag tea-clean tea-clean-${look - 3}`} style={style} data-tag-code={tea.code}>
        {qr}
        <div className="tea-clean-words">
          <FitName key={`${look}:${tea.name}`} text={tea.name} look={look} />
          <div className="tea-clean-code">{vendor} {piece}</div>
        </div>
      </div>
    );
  }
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

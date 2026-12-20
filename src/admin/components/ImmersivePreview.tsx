import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../../context/ThemeContext';
import type { ArticleBlock } from '../../types';
import { renderBlock } from '../../components/immersive/sections';
import '../../styles/reader-animations.css';

type PreviewWidth = 'phone' | 'desktop';

export function focusLastInReaderPreview(frame: HTMLIFrameElement) {
  const controls = Array.from(frame.contentDocument?.querySelectorAll<HTMLElement>(
    'a[href]:not([tabindex="-1"]), button:not(:disabled), [tabindex="0"]',
  ) ?? []).filter(control => control.getClientRects().length && !control.closest('[hidden], [inert], [aria-hidden="true"]'));
  (controls.pop() ?? frame).focus();
}

// A real viewport is needed for the reader's media queries and viewport units.
const PREVIEW_DOCUMENT = '<!doctype html><html lang="en"><head><meta charset="utf-8"><base target="_parent"></head><body></body></html>';

const FRAME: Record<PreviewWidth, { w: number; h: number; label: string }> = {
  phone: { w: 390, h: 844, label: 'Phone' },
  desktop: { w: 1024, h: 768, label: 'Desktop' },
};

export const ImmersivePreview: React.FC<{ blocks: ArticleBlock[]; onFrameKeyDown?: (event: KeyboardEvent) => void }> = ({ blocks, onFrameKeyDown }) => {
  const [width, setWidth] = useState<PreviewWidth>('phone');

  return (
    <div className="flex flex-col h-full bg-tea-bg">
      {/* Width toggle, text labels per brand law (no icons) */}
      <div className="flex items-center gap-1 px-4 py-2.5 border-b border-tea-border shrink-0">
        <span className="text-ui-10 uppercase tracking-[0.18em] text-tea-text-dim mr-2">View</span>
        {(Object.keys(FRAME) as PreviewWidth[]).map(key => (
          <button
            key={key}
            type="button"
            onClick={() => setWidth(key)}
            aria-pressed={width === key}
            className={`px-3 py-1 rounded-full text-ui-11 tracking-[0.06em] transition-colors ${
              width === key
                ? 'cta-solid'
                : 'text-tea-text-sec hover:text-tea-text bg-tea-elevated'
            }`}
          >
            {FRAME[key].label}
          </button>
        ))}
        <span className="ml-auto text-ui-10 text-tea-text-dim tabular-nums">{FRAME[width].w}px</span>
      </div>

      {/* Scroll surface holding the framed render */}
      <div data-testid="immersive-preview-scroll" className="min-h-0 flex-1 overflow-hidden bg-tea-bg">
        {blocks.length === 0 ? (
          <div className="flex items-center justify-center h-40">
            <p className="text-ui-12 text-tea-text-dim">Nothing to preview yet. Add blocks in the editor.</p>
          </div>
        ) : (
          <PreviewFrame width={width} onKeyDown={onFrameKeyDown}>
            <div className="bg-tea-bg text-tea-text" data-testid="immersive-preview-article">
              {blocks.map((block, i) => renderBlock(block, i))}
            </div>
          </PreviewFrame>
        )}
      </div>
    </div>
  );
};

// Scale the viewport to fit the pane's width. The document inside the frame
// scrolls itself, so its sticky sections and scroll effects see the right viewport.
const PreviewFrame: React.FC<{ width: PreviewWidth; onKeyDown?: (event: KeyboardEvent) => void; children: React.ReactNode }> = ({ width, onKeyDown, children }) => {
  const slot = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();
  const [frameDocument, setFrameDocument] = useState<Document | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const target = FRAME[width];
  const scale = Math.min(1, Math.max(1, size.width - 2) / target.w);
  const height = Math.max(1, Math.min(target.h, (size.height - 2) / scale));

  useLayoutEffect(() => {
    const element = slot.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const loadFrame = (event: React.SyntheticEvent<HTMLIFrameElement>) => {
    const doc = event.currentTarget.contentDocument;
    if (!doc || doc.URL !== 'about:srcdoc') return;
    const styles = document.head.querySelectorAll('style, link[rel="stylesheet"]');
    doc.head.append(...Array.from(styles, style => doc.importNode(style, true)));
    doc.documentElement.className = theme;
    setFrameDocument(doc);
  };

  useEffect(() => {
    if (frameDocument) frameDocument.documentElement.className = theme;
  }, [frameDocument, theme]);

  useEffect(() => {
    if (!frameDocument || !onKeyDown) return;
    frameDocument.addEventListener('keydown', onKeyDown, true);
    return () => frameDocument.removeEventListener('keydown', onKeyDown, true);
  }, [frameDocument, onKeyDown]);

  return (
    <div className="flex h-full flex-col px-3 py-4">
      <div ref={slot} className="flex min-h-0 flex-1 justify-center">
        <div
          className="relative overflow-hidden rounded-xl border border-tea-border shadow-xl"
          style={{ boxSizing: 'content-box', width: target.w * scale, height: height * scale }}
        >
          <iframe
            title="Immersive reader preview"
            tabIndex={onKeyDown ? 0 : undefined}
            className="absolute inset-0 block border-0"
            sandbox="allow-same-origin allow-top-navigation-by-user-activation"
            srcDoc={PREVIEW_DOCUMENT}
            onLoad={loadFrame}
            style={{
              width: target.w,
              height,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          />
          {frameDocument && createPortal(children, frameDocument.body)}
        </div>
      </div>
    </div>
  );
};

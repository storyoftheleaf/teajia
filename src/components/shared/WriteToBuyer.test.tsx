import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WriteToBuyer } from './WriteToBuyer';

describe('writing back to a buyer', () => {
  it('opens WhatsApp when they left a number', () => {
    const html = renderToStaticMarkup(<WriteToBuyer name="Mei" whatsapp="+12015550123" email="mei@example.com" orderRef="TJB-00020" />);
    expect(html).toContain('https://wa.me/12015550123');
    expect(html).toContain('Message Mei');
    expect(html).not.toContain('mailto:');
  });

  it('opens an email about the order when they left an email', () => {
    const html = renderToStaticMarkup(<WriteToBuyer name="Mei" whatsapp={null} email="mei@example.com" orderRef="TJB-00020" />);
    expect(html).toContain('mailto:mei@example.com?subject=Your%20order%20TJB-00020');
    expect(html).toContain('Email Mei');
  });

  it('never lets a typed address add a hidden recipient', () => {
    const html = renderToStaticMarkup(<WriteToBuyer name="Mei" email="mei@example.com?bcc=other%40example.com" />);
    expect(html).toContain('mailto:mei@example.com%3Fbcc%3Dother%2540example.com?subject=');
  });

  it('shows nothing when an old order has neither', () => {
    expect(renderToStaticMarkup(<WriteToBuyer name="Mei" />)).toBe('');
  });
});

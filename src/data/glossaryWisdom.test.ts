import { describe, expect, it } from 'vitest';
import { GLOSSARY_TERMS } from './glossary';
import { GENERATED_TEA_REFERENCE_PAGES } from '../wisdom/reference/generatedPages';
import { wisdomPageHref } from '../wisdom/reference/pageHref';

// The glossary and the Wisdom Base are one taxonomy (Adrian, 2026-12-16): a term with a
// Wisdom page of its own opens it, and every link points at a page that exists.
describe('glossary terms and their Wisdom pages', () => {
  const pageHrefs = new Map<string, string | null>(GENERATED_TEA_REFERENCE_PAGES.map(page => [page.id, wisdomPageHref(page.id, page.kind)]));
  const live = new Set(pageHrefs.values());

  it('links only to Wisdom pages that exist', () => {
    const broken = GLOSSARY_TERMS.filter(term => term.wisdomHref && !live.has(term.wisdomHref)).map(term => term.id);
    expect(broken).toEqual([]);
  });

  it('links every term that shares its id with a Wisdom page', () => {
    const missing = GLOSSARY_TERMS.filter(term => pageHrefs.get(term.id) && term.wisdomHref !== pageHrefs.get(term.id)).map(term => term.id);
    expect(missing).toEqual([]);
  });
});

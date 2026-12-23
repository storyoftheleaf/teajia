import { PublicRecapPhoto } from '../../components/events/PublicRecapPhoto';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X, Save, Loader2, Plus, Trash2, ArrowUp, ArrowDown,
  ChevronDown, ChevronUp, Eye, EyeOff,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { ArticleEditorScope } from '../../lib/articlesApi';
import { createArticlePersistence } from '../articlePersistence';
import {
  EDITABLE_ARTICLE_BLOCK_TYPES,
  getArticleBlockLabel,
  textEffectOptionsFor,
  TEXT_EFFECT_BLOCK_TYPES,
  IMAGE_LAYOUT_OPTIONS,
} from '../../lib/articleBlockRegistry';
import { useToast } from './Toast';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { EditorialPilotReview } from './EditorialPilotReview';
import { focusLastInReaderPreview, ImmersivePreview } from './ImmersivePreview';
import { ArticleWisdomClaims, type WisdomClaimEdit } from './ArticleWisdomClaims';
import { wisdomClaimUsesApi } from '../../lib/wisdomClaimUsesApi';
import { addClaimUse, markClaimUseReviewed, removeClaimUse, toArticleClaimUse, toClaimUseInput } from '../../pages/wisdom/articleClaimUses';
import { remapBlockIndexes } from '../../../shared/articleClaimBlocks';
import { withBlockIds } from '../../pages/wisdom/blockIds';
import type { DbArticle, ReviewedDbArticle, ArticleBlock, ArticleTextEffect, ImageVariant, ContributorOption } from '../../types';

const IMMERSIVE_TEMPLATE = 'immersive_scroll';

interface ArticleEditorModalProps {
  sessionPhotoSlug?: string;
  isOpen: boolean;
  onClose: () => void;
  initialData?: ReviewedDbArticle;
  expectedAuth?: ArticleEditorScope;
  onSaved?: () => void;
}

function ContributorSelect({ label, value, contributors, loading, error, onChange }: { label: string; value: string; contributors: ContributorOption[]; loading: boolean; error: boolean; onChange: (value: string) => void }) {
  const [search, setSearch] = useState('');
  const filtered = contributors.filter(item => `${item.display_name} ${item.id}`.toLowerCase().includes(search.toLowerCase()));
  const legacy = value && !contributors.some(item => item.id === value);
  return <div className="space-y-2">
    <input aria-label={`Search ${label.toLowerCase()} contributors`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search contributors…" className="w-full border-b border-tea-border bg-transparent py-2 text-ui-12 text-tea-text placeholder:text-tea-text-dim focus:border-tea-gold focus:outline-none" />
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value)} disabled={loading || error} className="w-full border-b border-tea-border bg-transparent py-2 text-ui-13 text-tea-text focus:border-tea-gold focus:outline-none disabled:opacity-50">
      <option value="">No contributor selected</option>
      {legacy && <option value={value}>Legacy author: {value}</option>}
      {filtered.map(item => <option key={item.id} value={item.id}>{item.display_name}</option>)}
    </select>
    {loading && <p className="text-ui-11 text-tea-text-dim">Loading contributors…</p>}
    {error && <p className="text-ui-11 text-tea-text-sec">Contributors could not be loaded.</p>}
    {!loading && !error && filtered.length === 0 && <p className="text-ui-11 text-tea-text-dim">No matching contributors.</p>}
  </div>;
}

// ─── Paste parser ────────────────────────────────────────────────────────────

const KNOWN_KEYWORDS = ['TITLE', 'SUBTITLE', 'AUTHOR', 'INTRO', 'SECTION', 'QUOTE', 'IMAGE', 'DIVIDER'];

function parsePasteFormat(raw: string): {
  blocks: ArticleBlock[];
  title?: string;
  subtitle?: string;
  author?: string;
  warnings: string[];
} {
  const blocks: ArticleBlock[] = [];
  const warnings: string[] = [];
  let title: string | undefined;
  let subtitle: string | undefined;
  let author: string | undefined;

  const sections = raw.split(/^---$/m).map(s => s.trim()).filter(Boolean);

  if (sections.length === 0 && raw.trim()) {
    warnings.push('No sections found. Separate sections with --- on its own line.');
    return { blocks, title, subtitle, author, warnings };
  }

  for (const section of sections) {
    if (section.startsWith('TITLE:')) {
      title = section.replace(/^TITLE:\s*/, '').trim();
      continue;
    }
    if (section.startsWith('SUBTITLE:')) {
      subtitle = section.replace(/^SUBTITLE:\s*/, '').trim();
      continue;
    }
    if (section.startsWith('AUTHOR:')) {
      author = section.replace(/^AUTHOR:\s*/, '').trim();
      continue;
    }

    if (section.startsWith('INTRO\n')) {
      blocks.push({ type: 'intro', text: section.replace(/^INTRO\n/, '').trim() });
    } else if (section.startsWith('SECTION:')) {
      const lines = section.split('\n');
      const heading = lines[0].replace('SECTION:', '').trim();
      const body = lines.slice(1).join('\n').trim();
      blocks.push({ type: 'section_heading', text: heading });
      if (body) blocks.push({ type: 'paragraph', text: body });
    } else if (section.startsWith('QUOTE:')) {
      const text = section.replace(/^QUOTE:\s*["\u201C]?/, '').replace(/["\u201D]$/, '').trim();
      blocks.push({ type: 'quote', text });
    } else if (section.startsWith('IMAGE:')) {
      const lines = section.split('\n');
      const desc = lines[0].replace('IMAGE:', '').trim();
      const captionLine = lines.find(l => l.startsWith('CAPTION:'));
      const caption = captionLine?.replace('CAPTION:', '').trim();
      blocks.push({ type: 'image', description: desc, caption });
    } else if (section === 'DIVIDER') {
      blocks.push({ type: 'divider' });
    } else if (section.trim()) {
      // Detect mistyped keywords (e.g. "INTRO:" instead of "INTRO\n") and warn
      const firstToken = section.split(/[\n: ]/)[0].toUpperCase();
      if (KNOWN_KEYWORDS.includes(firstToken)) {
        const preview = section.slice(0, 50);
        warnings.push(`Unrecognized format: "${preview}${section.length > 50 ? '…' : ''}", check keyword spelling and spacing.`);
      }
      blocks.push({ type: 'paragraph', text: section.trim() });
    }
  }

  if (blocks.length === 0 && !title && !subtitle && !author && raw.trim()) {
    warnings.push('Nothing was parsed. Sections must be separated by --- on its own line.');
  }

  return { blocks, title, subtitle, author, warnings };
}

// ─── Shared input styles ─────────────────────────────────────────────────────

const inputClass =
  'w-full border-b border-tea-border bg-transparent focus:border-tea-gold outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg text-sm text-tea-text py-2 placeholder:text-tea-text-sec/50 [color-scheme:dark]';
const textareaClass =
  'w-full border border-tea-border bg-transparent focus:border-tea-gold outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg text-sm text-tea-text p-2 rounded-md placeholder:text-tea-text-sec/50 resize-y';
const selectClass =
  'w-full border-b border-tea-border bg-transparent focus:border-tea-gold outline-none text-sm text-tea-text py-2 appearance-none cursor-pointer [color-scheme:dark]';

const Field = ({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className={className}>
    <label className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec block mb-1.5">{label}</label>
    {children}
  </div>
);

// ─── Single block editor ─────────────────────────────────────────────────────

interface BlockEditorProps {
  block: ArticleBlock;
  index: number;
  total: number;
  onChange: (updated: ArticleBlock) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

// Per-block design dials (AR.5). Text-effect for reading sections; layout for
// images. Only shown for immersive articles, where these actually render.
const BlockDials: React.FC<{ block: ArticleBlock; onChange: (b: ArticleBlock) => void }> = ({ block, onChange }) => {
  const showTextEffect = TEXT_EFFECT_BLOCK_TYPES.includes(block.type);
  const showLayout = block.type === 'image';
  if (!showTextEffect && !showLayout) return null;

  return (
    <div className="flex flex-wrap gap-3 pt-1 border-t border-tea-border mt-1">
      {showLayout && block.type === 'image' && (
        <label className="flex-1 min-w-[160px]">
          <span className="block text-ui-9 uppercase tracking-[0.18em] text-tea-text-dim mb-1">Layout</span>
          <div className="relative">
            <select
              value={block.variant ?? 'full_bleed'}
              onChange={e => onChange({ ...block, variant: e.target.value as ImageVariant })}
              className={selectClass}
            >
              {IMAGE_LAYOUT_OPTIONS.map(o => (
                <option key={o.value} value={o.value} className="bg-tea-surface text-tea-text">{o.label}</option>
              ))}
            </select>
            <ChevronDown size={11} className="absolute right-0 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" />
          </div>
        </label>
      )}
      {showTextEffect && (
        <label className="flex-1 min-w-[160px]">
          <span className="block text-ui-9 uppercase tracking-[0.18em] text-tea-text-dim mb-1">Text effect</span>
          <div className="relative">
            <select
              value={makeEffectProbe(block).textEffect ?? defaultEffectFor(block.type)}
              onChange={e => onChange({ ...block, textEffect: e.target.value as ArticleTextEffect } as ArticleBlock)}
              className={selectClass}
            >
              {textEffectOptionsFor(block.type).map(o => (
                <option key={o.value} value={o.value} className="bg-tea-surface text-tea-text">{o.label}</option>
              ))}
            </select>
            <ChevronDown size={11} className="absolute right-0 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" />
          </div>
        </label>
      )}
    </div>
  );
};

// Section headings have no scroll-highlight; their sensible default is "none".
function defaultEffectFor(type: ArticleBlock['type']): ArticleTextEffect {
  return type === 'section_heading' ? 'none' : 'scroll-highlight';
}
// Type-narrowing helper so the union accepts a textEffect read without casting noise.
function makeEffectProbe(block: ArticleBlock): { textEffect?: ArticleTextEffect } {
  return block as { textEffect?: ArticleTextEffect };
}

const BlockEditor: React.FC<BlockEditorProps & { showDials: boolean }> = ({ block, index, total, onChange, onDelete, onMoveUp, onMoveDown, showDials }) => {
  const renderFields = () => {
    switch (block.type) {
      case 'intro':
        return (
          <textarea
            value={block.text}
            onChange={e => onChange({ ...block, text: e.target.value })}
            placeholder="Introductory paragraph…"
            className={`${textareaClass} min-h-[80px] text-ui-15 leading-relaxed italic`}
            rows={4}
          />
        );
      case 'paragraph':
        return (
          <textarea
            value={block.text}
            onChange={e => onChange({ ...block, text: e.target.value })}
            placeholder="Paragraph text…"
            className={`${textareaClass} min-h-[64px]`}
            rows={3}
          />
        );
      case 'section_heading':
        return (
          <input
            type="text"
            value={block.text}
            onChange={e => onChange({ ...block, text: e.target.value })}
            placeholder="Section heading…"
            className={`${inputClass} text-base font-semibold`}
          />
        );
      case 'quote':
        return (
          <div className="space-y-2">
            <textarea
              value={block.text}
              onChange={e => onChange({ ...block, text: e.target.value })}
              placeholder="Quote text…"
              className={`${textareaClass} min-h-[56px] italic`}
              rows={2}
            />
            <input
              type="text"
              value={block.attribution ?? ''}
              onChange={e => onChange({ ...block, attribution: e.target.value })}
              placeholder="Attribution (optional)"
              className={`${inputClass} text-xs`}
            />
          </div>
        );
      case 'image':
        return (
          <div className="space-y-2">
            <input
              type="url"
              value={block.url ?? ''}
              onChange={e => onChange({ ...block, url: e.target.value })}
              placeholder="Image URL (optional)"
              className={inputClass}
            />
            <input
              type="text"
              value={block.description}
              onChange={e => onChange({ ...block, description: e.target.value })}
              placeholder="Alt description (required)"
              className={inputClass}
            />
            <input
              type="text"
              value={block.caption ?? ''}
              onChange={e => onChange({ ...block, caption: e.target.value })}
              placeholder="Caption (optional)"
              className={`${inputClass} text-xs`}
            />
            {block.url && (
              <div className="mt-2">
                <img src={block.url} alt={block.description} className="max-h-32 rounded-md border border-tea-border object-cover" loading="lazy" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              </div>
            )}
          </div>
        );
      case 'divider':
        return <div className="py-3 text-center"><div className="h-px bg-tea-border" /></div>;
      default:
        return (
          <div className="rounded-md border border-tea-border bg-tea-surface/40 p-3">
            <p className="text-ui-12 text-tea-text-sec leading-relaxed mb-2">
              This richer magazine page is preserved exactly, but it is edited from the advanced page composer.
            </p>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-ui-11 leading-relaxed text-tea-text-sec">
              {JSON.stringify(block, null, 2)}
            </pre>
          </div>
        );
    }
  };

  return (
    <div className="group relative bg-tea-elevated/40 border border-tea-border rounded-xl p-3 space-y-2">
      {/* Block header row */}
      <div className="flex items-center justify-between">
        <span className="text-ui-9 uppercase tracking-[0.2em] text-tea-text-dim font-medium">
          {getArticleBlockLabel(block.type)}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={onMoveUp}
            disabled={index === 0}
            className="p-1 rounded text-tea-text-dim hover:text-tea-text-sec transition-colors disabled:opacity-30"
            title="Move up"
          >
            <ArrowUp size={12} />
          </button>
          <button
            onClick={onMoveDown}
            disabled={index === total - 1}
            className="p-1 rounded text-tea-text-dim hover:text-tea-text-sec transition-colors disabled:opacity-30"
            title="Move down"
          >
            <ArrowDown size={12} />
          </button>
          <button
            onClick={onDelete}
            className="p-1 rounded text-tea-text-dim hover:text-red-400 transition-colors ml-1"
            title="Delete block"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
      {renderFields()}
      {showDials && <BlockDials block={block} onChange={onChange} />}
    </div>
  );
};

// ─── Add block dropdown ───────────────────────────────────────────────────────

const ADD_BLOCK_OPTIONS: { type: ArticleBlock['type']; label: string }[] = EDITABLE_ARTICLE_BLOCK_TYPES
  .filter(type => type !== 'intro')
  .map(type => ({ type, label: getArticleBlockLabel(type) }));

function makeEmptyBlock(type: ArticleBlock['type']): ArticleBlock {
  switch (type) {
    case 'intro': return { type: 'intro', text: '' };
    case 'paragraph': return { type: 'paragraph', text: '' };
    case 'section_heading': return { type: 'section_heading', text: '' };
    case 'quote': return { type: 'quote', text: '', attribution: '' };
    case 'image': return { type: 'image', description: '', url: '', caption: '' };
    case 'divider': return { type: 'divider' };
    default: return { type: 'paragraph', text: '' };
  }
}

// ─── Article preview ─────────────────────────────────────────────────────────

const PreviewPane: React.FC<{
  title: string;
  subtitle: string;
  author: string;
  blocks: ArticleBlock[];
}> = ({ title, subtitle, author, blocks }) => {
  const hasContent = title || subtitle || author || blocks.length > 0;

  if (!hasContent) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-ui-12 text-tea-text-dim">Nothing to preview yet. Add blocks in the editor.</p>
      </div>
    );
  }

  return (
    <div className="px-6 py-8 space-y-6">
      {(title || subtitle || author) && (
        <header className="space-y-1.5 pb-5 border-b border-tea-border">
          {title && <h1 className="text-xl font-semibold text-tea-text leading-snug">{title}</h1>}
          {subtitle && <p className="text-ui-15 text-tea-text-sec leading-relaxed">{subtitle}</p>}
          {author && <p className="text-ui-11 text-tea-text-dim uppercase tracking-[0.15em] pt-1">{author}</p>}
        </header>
      )}

      <div className="space-y-5">
        {blocks.map((block, i) => {
          switch (block.type) {
            case 'intro':
              return (
                <p key={i} className="text-ui-16 leading-relaxed italic text-tea-text">
                  {block.text}
                </p>
              );
            case 'paragraph':
              return (
                <p key={i} className="text-ui-14 leading-relaxed text-tea-text">
                  {block.text}
                </p>
              );
            case 'section_heading':
              return (
                <h2 key={i} className="text-base font-semibold text-tea-text pt-2">
                  {block.text}
                </h2>
              );
            case 'quote':
              return (
                <blockquote key={i} className="border-l-2 border-tea-gold/40 pl-4 py-0.5 space-y-1">
                  <p className="text-ui-14 italic text-tea-text leading-relaxed">"{block.text}"</p>
                  {block.attribution && (
                    <p className="text-ui-11 text-tea-text-sec">{block.attribution}</p>
                  )}
                </blockquote>
              );
            case 'image':
              return (
                <figure key={i} className="space-y-2">
                  {block.url ? (
                    <img
                      src={block.url}
                      alt={block.description}
                      className="w-full rounded-xl object-cover max-h-48 border border-tea-border"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-24 rounded-xl bg-tea-elevated border border-dashed border-tea-border flex items-center justify-center">
                      <span className="text-ui-11 text-tea-text-dim">{block.description || 'Image'}</span>
                    </div>
                  )}
                  {block.caption && (
                    <figcaption className="text-ui-11 text-tea-text-dim text-center">{block.caption}</figcaption>
                  )}
                </figure>
              );
            case 'divider':
              return <hr key={i} className="border-t border-tea-border" />;
            default:
              return (
                <div key={i} className="rounded-xl border border-tea-border bg-tea-surface/40 p-3">
                  <span className="text-ui-10 text-tea-text-dim uppercase tracking-widest">{block.type}</span>
                </div>
              );
          }
        })}
      </div>
    </div>
  );
};

// ─── Main modal ───────────────────────────────────────────────────────────────

export function ArticleEditorModal(props: ArticleEditorModalProps) {
  if (props.isOpen && props.initialData?.editorial_pilot) {
    return <EditorialPilotReview key={props.initialData.id} article={props.initialData}
      onClose={props.onClose} onSaved={props.onSaved} expectedAuth={props.expectedAuth} />;
  }
  return <NativeArticleEditor {...props} />;
}

const NativeArticleEditor: React.FC<ArticleEditorModalProps> = ({
  sessionPhotoSlug,
  isOpen,
  onClose,
  initialData,
  expectedAuth,
  onSaved,
}) => {
  const { showToast } = useToast();

  // Article id (null = new unsaved article)
  const [articleId, setArticleId] = useState<string | null>(initialData?.id ?? null);

  // Header fields
  const [title, setTitle] = useState(initialData?.title ?? '');
  const [status, setStatus] = useState<DbArticle['status']>(initialData?.status ?? 'draft');

  // Blocks
  const [blocks, setBlocks] = useState<ArticleBlock[]>(() => withBlockIds(initialData?.blocks ?? [], true));

  // Metadata
  const [subtitle, setSubtitle] = useState(initialData?.subtitle ?? '');
  const [author, setAuthor] = useState(initialData?.author_id ?? '');
  const [subjectIds, setSubjectIds] = useState<string[]>(initialData?.subject_ids ?? []);
  const [pullQuote, setPullQuote] = useState(initialData?.pull_quote ?? '');
  const [pullQuoteSubject, setPullQuoteSubject] = useState(initialData?.pull_quote_subject ?? '');
  const [category, setCategory] = useState(initialData?.category ?? '');
  const [tagsInput, setTagsInput] = useState((initialData?.tags ?? []).join(', '));
  const [coverImageUrl, setCoverImageUrl] = useState(initialData?.cover_image_url ?? '');
  const [layoutTemplate, setLayoutTemplate] = useState(initialData?.layout_template ?? 'default');
  const isImmersive = layoutTemplate === IMMERSIVE_TEMPLATE;
  const queryClient = useQueryClient();
  const contributorsQuery = useQuery({ queryKey: expectedAuth ? ['contributor-options', expectedAuth.accountId, expectedAuth.userId] : ['contributor-options'], queryFn: () => api.people.listContributorOptions(expectedAuth), select: result => result.contributors, enabled: isOpen });
  const contributors = contributorsQuery.data ?? [];

  // Paste panel
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteWarnings, setPasteWarnings] = useState<string[]>([]);

  // Right panel tab. 'immersive' shows the real reader render; only meaningful
  // when the article is set to the immersive look, but always selectable so the
  // operator can preview before committing the mode.
  const [rightTab, setRightTab] = useState<'metadata' | 'preview' | 'immersive' | 'wisdom'>('metadata');

  // Add block dropdown
  const [addBlockOpen, setAddBlockOpen] = useState(false);
  const addBlockRef = useRef<HTMLDivElement>(null);

  // Save state
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [publishing, setPublishing] = useState(false);
  const [savingClaims, setSavingClaims] = useState(false);
  const [pendingPublication, setPendingPublication] = useState(Boolean(initialData?.has_pending_revision));
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const createPersistence = () => createArticlePersistence(initialData ?? null, expectedAuth ? {
    create: (draft) => api.articles.create(draft, expectedAuth),
    get: (id) => api.articles.get(id, expectedAuth),
    update: (id, draft, digest) => api.articles.update(id, draft, digest, expectedAuth),
    publish: (id, digest) => api.articles.publish(id, digest, expectedAuth),
    unpublish: (id, digest) => api.articles.unpublish(id, digest, expectedAuth),
  } : api.articles);
  const persistenceRef = useRef(createPersistence());
  const editorVersionRef = useRef(0);
  const editRevision = useRef(0);
  const savedRevision = useRef(0);
  const activeSave = useRef<Promise<boolean> | null>(null);
  const closeRequested = useRef(false);
  const editorDialog = useFocusTrap(isOpen, { visibleOnly: true });
  const closeControl = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    editorVersionRef.current += 1;
    editRevision.current = 0;
    savedRevision.current = 0;
    activeSave.current = null;
    persistenceRef.current = createPersistence();
    setArticleId(initialData?.id ?? null);
    setTitle(initialData?.title ?? '');
    setStatus(initialData?.status ?? 'draft');
    setBlocks(withBlockIds(initialData?.blocks ?? [], true));
    setSubtitle(initialData?.subtitle ?? '');
    setAuthor(initialData?.author_id ?? '');
    setSubjectIds(initialData?.subject_ids ?? []);
    setPullQuote(initialData?.pull_quote ?? '');
    setPullQuoteSubject(initialData?.pull_quote_subject ?? '');
    setCategory(initialData?.category ?? '');
    setTagsInput((initialData?.tags ?? []).join(', '));
    setCoverImageUrl(initialData?.cover_image_url ?? '');
    setLayoutTemplate(initialData?.layout_template ?? 'default');
    setSaveState('idle');
    setPublishing(false);
    setSavingClaims(false);
    setPendingPublication(Boolean(initialData?.has_pending_revision));
    setPasteOpen(false);
    setPasteText('');
    setPasteWarnings([]);
    setRightTab('metadata');
    setAddBlockOpen(false);
    return () => {
      editorVersionRef.current += 1;
      if (autoSaveTimer.current) {
        clearTimeout(autoSaveTimer.current);
        autoSaveTimer.current = null;
      }
    };
  }, [initialData?.id]);

  // Close add-block dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (addBlockRef.current && !addBlockRef.current.contains(e.target as Node)) {
        setAddBlockOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Build save payload
  const buildPayload = useCallback(() => ({
    title: title.trim(),
    subtitle: subtitle.trim() || null,
    // null, not undefined: JSON drops undefined, so choosing "No contributor
    // selected" used to leave the old author on the article. The server
    // reads null as "clear it".
    author_id: author.trim() || null,
    subject_ids: subjectIds,
    pull_quote: pullQuote.trim() || null,
    pull_quote_subject: pullQuoteSubject || null,
    slug: title.trim().toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-') || `article-${Date.now()}`,
    category: category || null,
    tags: tagsInput.split(',').map(t => t.trim()).filter(Boolean),
    cover_image_url: coverImageUrl.trim() || null,
    blocks,
    layout_template: layoutTemplate,
    reading_time_mins: Math.max(1, Math.round(blocks.reduce((acc, b) => {
      if ('text' in b) return acc + b.text.split(/\s+/).length;
      return acc;
    }, 0) / 200)),
  }), [title, subtitle, author, subjectIds, pullQuote, pullQuoteSubject, category, tagsInput, coverImageUrl, blocks, layoutTemplate]);

  // Save (create or update)
  const save = useCallback((leaving = false) => {
    if (autoSaveTimer.current) {
      clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }
    if (!title.trim()) {
      if (leaving) showToast('Enter an article title to save your changes.', 'error');
      return Promise.resolve(false);
    }

    const version = editorVersionRef.current;
    const revision = editRevision.current;
    setSaveState('saving');
    const result = persistenceRef.current.save(buildPayload()).then(id => {
      if (editorVersionRef.current !== version) return false;
      savedRevision.current = revision;
      setArticleId(id);
      setPendingPublication(persistenceRef.current.hasPendingPublication());
      if (activeSave.current === result) {
        setSaveState('saved');
        setTimeout(() => {
          if (editorVersionRef.current === version && !activeSave.current) setSaveState('idle');
        }, 2000);
      }
      void queryClient.invalidateQueries({ queryKey: ['article-wisdom-claim-uses', id] });
      onSaved?.();
      return true;
    }, (err: Error) => {
      if (editorVersionRef.current !== version) return false;
      if (activeSave.current === result) setSaveState('idle');
      showToast(err.message || 'Article save failed. Try again.', 'error');
      return false;
    }).finally(() => {
      if (activeSave.current === result) activeSave.current = null;
    });
    activeSave.current = result;
    return result;
  }, [buildPayload, title, onSaved, queryClient, showToast]);

  // Keep a ref to the latest save so the debounced timer never fires a stale
  // closure. Without this, calling scheduleAutoSave() in the same handler that
  // setState's a field (e.g. the render-mode toggle) would debounce a save that
  // still closed over the previous value, persisting the old layout_template.
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; }, [save]);

  // Debounce field changes, then let save validate the current title.
  // Reads the freshest save via the ref so the persisted payload always
  // reflects the latest state at the moment the timer fires.
  const scheduleAutoSave = useCallback(() => {
    editRevision.current += 1;
    if (status === 'published') setPendingPublication(true);
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => { void saveRef.current(); }, 1500);
  }, [status]);

  const editWisdomClaims = async (edit: WisdomClaimEdit) => {
    if (publishing) throw new Error('Wait for the publication decision to finish before editing citations.');
    const version = editorVersionRef.current;
    const revision = editRevision.current;
    const persistence = persistenceRef.current;
    const dirty = savedRevision.current !== revision;
    const draft = dirty ? buildPayload() : undefined;
    if (draft && !draft.title) throw new Error('Enter an article title to save your changes.');
    if (dirty && autoSaveTimer.current) {
      clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }

    setSavingClaims(true);
    try {
      const saved = await persistence.saveClaimUses(draft, (before, article, digest) => {
        if (editorVersionRef.current !== version) throw new Error('Reopen the article before editing its Wisdom claims.');
        const uses = (article.wisdom_claim_uses ?? []).map(toArticleClaimUse);
        let next;
        if (edit.kind === 'cite') {
          next = addClaimUse(uses, article.id, edit.blockIndex, edit.claim, edit.useKind);
        } else {
          if (edit.reviewedDigest !== before.review_digest) throw new Error('The citations changed. Review the updated list and try again.');
          const index = remapBlockIndexes(before.blocks, article.blocks)[edit.use.blockIndex];
          if (index == null) throw new Error('The cited passage changed. Review the updated list.');
          const currentUse = { ...edit.use, blockIndex: index };
          next = edit.kind === 'remove' ? removeClaimUse(uses, currentUse) : markClaimUseReviewed(uses, currentUse, edit.revision);
        }
        return wisdomClaimUsesApi.replace(article.id, next.map(toClaimUseInput), digest, expectedAuth);
      });
      if (editorVersionRef.current === version) {
        if (dirty) savedRevision.current = revision;
        setPendingPublication(persistence.hasPendingPublication() || editRevision.current !== revision);
      }
      return saved;
    } finally {
      if (editorVersionRef.current === version) setSavingClaims(false);
    }
  };

  // Publish / unpublish
  const setPublication = async (nextPublished: boolean) => {
    if (savingClaims) return;
    if (!articleId) {
      showToast('Save the article first', 'error');
      return;
    }
    if (nextPublished && autoSaveTimer.current) {
      clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }
    const version = editorVersionRef.current;
    const revision = editRevision.current;
    setPublishing(true);
    setSaveState('saving');
    try {
      const article = await persistenceRef.current.setPublished(buildPayload(), nextPublished);
      if (editorVersionRef.current !== version) return;
      if (nextPublished) savedRevision.current = revision;
      setStatus(article.status);
      setPendingPublication(nextPublished && editRevision.current !== revision);
      showToast(nextPublished ? 'Article published' : 'Article unpublished', nextPublished ? 'success' : 'info');
      onSaved?.();
    } catch (err: any) {
      if (editorVersionRef.current === version) {
        showToast(err.message || (nextPublished ? 'Could not publish article. Try again.' : 'Could not unpublish article. Try again.'), 'error');
      }
    } finally {
      if (editorVersionRef.current === version) {
        setPublishing(false);
        setSaveState('idle');
      }
    }
  };

  // A close or citation navigation unmounts the editor. Keep the current draft open
  // until the latest edit has been saved, including edits made during an earlier save.
  const flushBeforeLeaving = async () => {
    if (publishing) return false;
    const version = editorVersionRef.current;
    while (savedRevision.current !== editRevision.current) {
      if (activeSave.current) {
        if (!await activeSave.current) return false;
      } else {
        const saved = await saveRef.current(true);
        if (!saved) return false;
      }
      if (editorVersionRef.current !== version) return false;
    }
    return true;
  };

  const handleClose = async () => {
    if (closeRequested.current) return;
    closeRequested.current = true;
    try {
      if (await flushBeforeLeaving()) onClose();
    } finally {
      closeRequested.current = false;
    }
  };

  // Block operations
  const updateBlock = (index: number, updated: ArticleBlock) => {
    setBlocks(prev => {
      const next = [...prev];
      next[index] = updated;
      return next;
    });
    scheduleAutoSave();
  };

  const deleteBlock = (index: number) => {
    setBlocks(prev => prev.filter((_, i) => i !== index));
    scheduleAutoSave();
  };

  const moveBlock = (index: number, direction: 'up' | 'down') => {
    setBlocks(prev => {
      const next = [...prev];
      const swap = direction === 'up' ? index - 1 : index + 1;
      if (swap < 0 || swap >= next.length) return prev;
      [next[index], next[swap]] = [next[swap], next[index]];
      return next;
    });
    scheduleAutoSave();
  };

  const addBlock = (type: ArticleBlock['type']) => {
    setBlocks(prev => withBlockIds([...prev, makeEmptyBlock(type)]));
    setAddBlockOpen(false);
    scheduleAutoSave();
  };

  // Smart paste
  const handleParse = () => {
    if (!pasteText.trim()) return;
    const { blocks: newBlocks, title: t, subtitle: s, author: a, warnings } = parsePasteFormat(pasteText);
    setPasteWarnings(warnings);

    if (newBlocks.length === 0 && !t && !s && !a) {
      // Nothing usable parsed, keep paste panel open so operator can fix the input
      return;
    }

    // A paste may only supply article details. Replace the body only when
    // the editor has supplied a body in the same paste.
    if (newBlocks.length > 0) setBlocks(withBlockIds(newBlocks));
    if (t) setTitle(t);
    if (s) setSubtitle(s);
    if (a && contributors.some(contributor => contributor.id === a)) setAuthor(a);
    setPasteText('');
    if (warnings.length === 0) setPasteOpen(false);
    showToast(newBlocks.length > 0
      ? `${newBlocks.length} block${newBlocks.length !== 1 ? 's' : ''} created from paste.`
      : 'Article details applied.', 'success');
    scheduleAutoSave();
  };

  const STATUS_BADGE_STYLES: Record<string, string> = {
    draft: 'bg-tea-elevated text-tea-text-sec',
    published: 'bg-tea-gold/10 text-tea-text ring-1 ring-inset ring-tea-gold/40',
    archived: 'bg-tea-elevated text-tea-text-dim',
  };

  const CATEGORIES = [
    '', 'Origin Story', 'Interview', 'Technique', 'Culture', 'Tea & Food', 'Photo Essay',
  ];
  const LAYOUT_TEMPLATES = [
    { value: IMMERSIVE_TEMPLATE, label: 'Immersive scroll (new reader)' },
    { value: 'default', label: 'Carousel: Default (4:5)' },
    { value: 'minimal', label: 'Carousel: Minimal' },
    { value: 'dark', label: 'Carousel: Dark' },
    { value: 'interview', label: 'Carousel: Interview' },
  ];

  if (!isOpen) return null;

  return (
    <div ref={editorDialog} role="dialog" aria-modal="true" aria-label={initialData ? 'Edit article' : 'New article'}
      onKeyDownCapture={event => {
        if (event.key !== 'Tab' || !event.shiftKey || event.target !== closeControl.current) return;
        const frame = editorDialog.current?.querySelector('iframe');
        if (!frame?.contentDocument || !frame.getClientRects().length) return;
        event.preventDefault();
        event.stopPropagation();
        focusLastInReaderPreview(frame);
      }}
      onKeyDown={event => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        if (addBlockOpen) {
          setAddBlockOpen(false);
          addBlockRef.current?.querySelector('button')?.focus();
        } else {
          void handleClose();
        }
      }}
      className="fixed inset-0 z-modal flex flex-col bg-tea-bg text-tea-text">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-4 md:px-6 py-3 border-b border-tea-border bg-tea-surface/90 backdrop-blur-xl flex-shrink-0">
        {/* Close, top-left per panel convention */}
        <button
          ref={closeControl}
          onClick={handleClose}
          disabled={publishing}
          className="tap-target p-1.5 rounded-md text-tea-text-sec hover:text-tea-text transition-colors shrink-0"
          title="Close"
          aria-label="Close"
        >
          <X size={17} />
        </button>

        {/* Title input */}
        <input
          type="text"
          value={title}
          onChange={e => { setTitle(e.target.value); scheduleAutoSave(); }}
          placeholder="Article title"
          className="flex-1 min-w-0 bg-transparent text-base font-semibold text-tea-text placeholder:text-tea-text-sec/40 outline-none focus:placeholder:text-tea-text-sec/20 transition-colors"
        />

        {/* Render-mode toggle, the single most important wire: choose the
            immersive scroll reader vs the 4:5 carousel. Persists via
            layout_template on save. Text-only segments per brand law. */}
        <div className="hidden md:flex items-center rounded-full border border-tea-border bg-tea-elevated p-0.5 shrink-0" role="group" aria-label="Article render mode">
          <button
            type="button"
            data-testid="render-mode-carousel"
            aria-pressed={!isImmersive}
            onClick={() => { setLayoutTemplate('default'); scheduleAutoSave(); }}
            className={`px-3 py-1 rounded-full text-ui-10 uppercase tracking-[0.12em] transition-colors ${
              !isImmersive ? 'cta-solid' : 'text-tea-text-sec hover:text-tea-text'
            }`}
          >
            Carousel
          </button>
          <button
            type="button"
            data-testid="render-mode-immersive"
            aria-pressed={isImmersive}
            onClick={() => { setLayoutTemplate(IMMERSIVE_TEMPLATE); scheduleAutoSave(); }}
            className={`px-3 py-1 rounded-full text-ui-10 uppercase tracking-[0.12em] transition-colors ${
              isImmersive ? 'cta-solid' : 'text-tea-text-sec hover:text-tea-text'
            }`}
          >
            Immersive
          </button>
        </div>

        {/* Status badge */}
        <span className={`text-ui-9 uppercase tracking-[0.15em] px-2 py-0.5 rounded-full font-medium shrink-0 ${STATUS_BADGE_STYLES[status] ?? STATUS_BADGE_STYLES.draft}`}>
          {pendingPublication ? 'Private changes' : status}
        </span>

        {/* Save state */}
        <span className="text-ui-10 text-tea-text-dim shrink-0 hidden sm:block">
          {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : ''}
        </span>

        {/* Keep withdrawal available while a replacement is still private. */}
        {status === 'published' && pendingPublication && (
          <button
            type="button"
            aria-label="Unpublish"
            title="Unpublish"
            onClick={() => { void setPublication(false); }}
            disabled={publishing}
            className="btn-quiet tap-target shrink-0"
          >
            <EyeOff size={12} />
            <span className="hidden sm:inline">Unpublish</span>
          </button>
        )}

        {/* Publish/Unpublish toggle */}
        <button
          onClick={() => { void setPublication(status !== 'published' || pendingPublication); }}
          disabled={publishing || savingClaims || !articleId}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors disabled:opacity-40 shrink-0 ${
            status === 'published' && !pendingPublication
              ? 'text-tea-text-sec hover:text-tea-text bg-tea-elevated'
              : 'cta-solid'
          }`}
          title={pendingPublication ? 'Publish changes' : status === 'published' ? 'Unpublish' : 'Publish'}
        >
          {publishing ? <Loader2 size={12} className="animate-spin" /> : status === 'published' && !pendingPublication ? <EyeOff size={12} /> : <Eye size={12} />}
          <span className="hidden sm:inline">{pendingPublication ? 'Publish changes' : status === 'published' ? 'Unpublish' : 'Publish'}</span>
        </button>

        {/* Manual save */}
        <button
          onClick={() => { void save(); }}
          aria-label="Save"
          disabled={saveState === 'saving' || publishing || !title.trim()}
          className="btn-primary flex shrink-0"
        >
          {saveState === 'saving' ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
          <span className="hidden sm:inline">Save</span>
        </button>
      </div>

      {/* ── Body ───────────────────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden">

        {/* Left panel: Block editor (55%) */}
        <div className="flex-1 lg:w-[55%] overflow-y-auto pb-nav-gap lg:pb-4">
          <div className="max-w-2xl mx-auto px-4 md:px-6 py-5 space-y-3">
            {sessionPhotoSlug && <PublicRecapPhoto eventSlug={sessionPhotoSlug} placement="essay" />}

            {blocks.length === 0 && (
              <div className="py-12 text-center text-tea-text-dim text-sm border border-dashed border-tea-border rounded-xl">
                No blocks yet. Add one below or paste from Claude.
              </div>
            )}

            <AnimatePresence initial={false}>
              {blocks.map((block, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                >
                  <BlockEditor
                    block={block}
                    index={i}
                    total={blocks.length}
                    onChange={updated => updateBlock(i, updated)}
                    onDelete={() => deleteBlock(i)}
                    onMoveUp={() => moveBlock(i, 'up')}
                    onMoveDown={() => moveBlock(i, 'down')}
                    showDials={isImmersive}
                  />
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Add block */}
            <div className="relative" ref={addBlockRef}>
              <button
                onClick={() => setAddBlockOpen(v => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-dashed border-tea-border text-tea-text-sec hover:text-tea-text hover:border-tea-text-sec transition-colors text-xs w-full justify-center"
              >
                <Plus size={13} />
                Add block
                <ChevronDown size={12} className={`ml-1 transition-transform ${addBlockOpen ? 'rotate-180' : ''}`} />
              </button>
              <AnimatePresence>
                {addBlockOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="absolute top-full left-0 right-0 mt-1 bg-tea-surface border border-tea-border rounded-xl shadow-lg z-10 overflow-hidden"
                  >
                    {ADD_BLOCK_OPTIONS.map(opt => (
                      <button
                        key={opt.type}
                        onClick={() => addBlock(opt.type)}
                        className="w-full text-left px-4 py-2.5 text-sm text-tea-text hover:bg-tea-elevated transition-colors"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Right panel: Metadata / Preview tabs (45%) */}
        <div className="hidden lg:flex flex-col w-[45%] max-w-sm border-l border-tea-border overflow-hidden">

          {/* Tab bar */}
          <div className="flex border-b border-tea-border shrink-0">
            <button
              onClick={() => setRightTab('metadata')}
              className={`px-4 py-2.5 text-ui-11 uppercase tracking-[0.15em] font-medium transition-colors ${
                rightTab === 'metadata'
                  ? 'text-tea-text border-b-2 border-tea-gold -mb-px'
                  : 'text-tea-text-sec hover:text-tea-text'
              }`}
            >
              Metadata
            </button>
            <button
              onClick={() => setRightTab('preview')}
              className={`px-4 py-2.5 text-ui-11 uppercase tracking-[0.15em] font-medium transition-colors ${
                rightTab === 'preview'
                  ? 'text-tea-text border-b-2 border-tea-gold -mb-px'
                  : 'text-tea-text-sec hover:text-tea-text'
              }`}
            >
              Preview
            </button>
            <button
              onClick={() => setRightTab('immersive')}
              className={`px-4 py-2.5 text-ui-11 uppercase tracking-[0.15em] font-medium transition-colors ${
                rightTab === 'immersive'
                  ? 'text-tea-text border-b-2 border-tea-gold -mb-px'
                  : 'text-tea-text-sec hover:text-tea-text'
              }`}
            >
              Reader
            </button>
            {articleId && (
              <button
                onClick={() => setRightTab('wisdom')}
                className={`px-4 py-2.5 text-ui-11 uppercase tracking-[0.15em] font-medium transition-colors ${
                  rightTab === 'wisdom'
                    ? 'text-tea-text border-b-2 border-tea-gold -mb-px'
                    : 'text-tea-text-sec hover:text-tea-text'
                }`}
              >
                Wisdom
              </button>
            )}
          </div>

          {/* Metadata tab */}
          {rightTab === 'metadata' && (
            <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">

              {/* ── Metadata ── */}
              <section>
                <h3 className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-dim font-medium mb-3">Metadata</h3>
                <div className="space-y-4">
                  <Field label="Subtitle">
                    <input
                      type="text"
                      value={subtitle}
                      onChange={e => { setSubtitle(e.target.value); scheduleAutoSave(); }}
                      placeholder="Short subtitle…"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Author">
                    <ContributorSelect label="Author" value={author} contributors={contributors} loading={contributorsQuery.isLoading} error={contributorsQuery.isError} onChange={value => { setAuthor(value); scheduleAutoSave(); }} />
                  </Field>

                  <Field label="Subject contributors">
                    <div className="space-y-1">{contributors.map(contributor => <label key={contributor.id} className="flex min-h-10 items-center gap-2 text-ui-12 text-tea-text-sec"><input type="checkbox" checked={subjectIds.includes(contributor.id)} onChange={event => { setSubjectIds(current => event.target.checked ? [...current, contributor.id] : current.filter(id => id !== contributor.id)); scheduleAutoSave(); }} />{contributor.display_name}</label>)}</div>
                  </Field>

                  <Field label="Pull quote subject">
                    <ContributorSelect label="Pull quote subject" value={pullQuoteSubject} contributors={contributors} loading={contributorsQuery.isLoading} error={contributorsQuery.isError} onChange={value => { setPullQuoteSubject(value); scheduleAutoSave(); }} />
                  </Field>

                  <Field label="Pull quote">
                    <textarea aria-label="Pull quote" value={pullQuote} onChange={event => { setPullQuote(event.target.value); scheduleAutoSave(); }} className={textareaClass} rows={3} />
                  </Field>

                  <Field label="Category">
                    <div className="relative">
                      <select
                        value={category}
                        onChange={e => { setCategory(e.target.value); scheduleAutoSave(); }}
                        className={selectClass}
                      >
                        {CATEGORIES.map(c => (
                          <option key={c} value={c} className="bg-tea-surface text-tea-text">
                            {c || 'Select category'}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={12} className="absolute right-0 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" />
                    </div>
                  </Field>

                  <Field label="Tags (comma-separated)">
                    <input
                      type="text"
                      value={tagsInput}
                      onChange={e => { setTagsInput(e.target.value); scheduleAutoSave(); }}
                      placeholder="oolong, taiwan, high mountain"
                      className={inputClass}
                    />
                    {tagsInput.trim() && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {tagsInput.split(',').map(t => t.trim()).filter(Boolean).map(tag => (
                          <span key={tag} className="text-ui-10 px-2 py-0.5 rounded-full bg-tea-elevated text-tea-text-sec">{tag}</span>
                        ))}
                      </div>
                    )}
                  </Field>

                  <Field label="Cover image URL">
                    <input
                      type="url"
                      value={coverImageUrl}
                      onChange={e => { setCoverImageUrl(e.target.value); scheduleAutoSave(); }}
                      placeholder="https://…"
                      className={inputClass}
                    />
                    {coverImageUrl && (
                      <img
                        src={coverImageUrl}
                        alt="Cover preview"
                        className="mt-2 w-full h-28 object-cover rounded-md border border-tea-border"
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                      />
                    )}
                  </Field>

                  <Field label="Layout template">
                    <div className="relative">
                      <select
                        value={layoutTemplate}
                        onChange={e => { setLayoutTemplate(e.target.value); scheduleAutoSave(); }}
                        className={selectClass}
                      >
                        {LAYOUT_TEMPLATES.map(t => (
                          <option key={t.value} value={t.value} className="bg-tea-surface text-tea-text">{t.label}</option>
                        ))}
                      </select>
                      <ChevronDown size={12} className="absolute right-0 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" />
                    </div>
                  </Field>
                </div>
              </section>

              {/* ── Smart Paste ── */}
              <section>
                <button
                  onClick={() => setPasteOpen(v => !v)}
                  className="flex items-center gap-2 w-full text-left"
                >
                  <h3 className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-dim font-medium flex-1">Paste from Claude</h3>
                  {pasteOpen ? <ChevronUp size={13} className="text-tea-text-dim" /> : <ChevronDown size={13} className="text-tea-text-dim" />}
                </button>

                <AnimatePresence initial={false}>
                  {pasteOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-3 space-y-3">
                        <p className="text-ui-10 text-tea-text-dim leading-relaxed">
                          Structure with AI first, then paste here. Use the block format:
                          <code className="ml-1 px-1 bg-tea-elevated rounded text-tea-text-sec">INTRO</code>,{' '}
                          <code className="px-1 bg-tea-elevated rounded text-tea-text-sec">SECTION:</code>,{' '}
                          <code className="px-1 bg-tea-elevated rounded text-tea-text-sec">QUOTE:</code> separated by{' '}
                          <code className="px-1 bg-tea-elevated rounded text-tea-text-sec">---</code>
                        </p>
                        <textarea
                          value={pasteText}
                          onChange={e => { setPasteText(e.target.value); setPasteWarnings([]); }}
                          placeholder={`TITLE: My Article\n---\nINTRO\nAn opening paragraph…\n---\nSECTION: First heading\nBody text here.\n---\nQUOTE: A memorable line\n---`}
                          className={`${textareaClass} min-h-[160px] text-xs font-mono`}
                          rows={10}
                        />
                        {pasteWarnings.length > 0 && (
                          <div className="rounded-md border border-tea-gold/30 bg-tea-gold/8 p-3 space-y-1.5">
                            {pasteWarnings.map((w, i) => (
                              <p key={i} className="text-ui-11 text-tea-text leading-relaxed">{w}</p>
                            ))}
                          </div>
                        )}
                        <button
                          onClick={handleParse}
                          disabled={!pasteText.trim()}
                          className="btn-primary btn-primary-lg w-full"
                        >
                          Parse into blocks
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>

            </div>
          )}

          {/* Preview tab */}
          {rightTab === 'preview' && (
            <div className="flex-1 overflow-y-auto">
              <PreviewPane
                title={title}
                subtitle={subtitle}
                author={author}
                blocks={blocks}
              />
            </div>
          )}

          {/* Wisdom tab: the claims this article cites, flagged when a claim moved on */}
          {rightTab === 'wisdom' && articleId && (
            <div className="flex-1 overflow-y-auto px-4 py-5">
              <ArticleWisdomClaims articleId={articleId} blocks={blocks} beforeOpen={flushBeforeLeaving} expectedAuth={expectedAuth} onEdit={editWisdomClaims} />
            </div>
          )}

          {/* Reader (immersive) tab: the real reader render, phone + desktop */}
          {rightTab === 'immersive' && (
            <div className="flex-1 overflow-hidden flex flex-col">
              {!isImmersive && (
                <div className="px-4 py-2.5 border-b border-tea-border bg-tea-gold/8">
                  <p className="text-ui-11 text-tea-text-sec leading-relaxed">
                    Previewing the immersive look. Switch this article to{' '}
                    <button
                      type="button"
                      onClick={() => { setLayoutTemplate(IMMERSIVE_TEMPLATE); scheduleAutoSave(); }}
                      className="text-tea-gold-lt underline underline-offset-2"
                    >
                      Immersive
                    </button>{' '}
                    to publish it this way.
                  </p>
                </div>
              )}
              <div className="flex-1 overflow-hidden">
                <ImmersivePreview blocks={blocks} onFrameKeyDown={event => {
                  if (event.key !== 'Escape') return;
                  event.preventDefault();
                  event.stopPropagation();
                  void handleClose();
                }} />
              </div>
            </div>
          )}

        </div>

      </div>

      {/* Mobile metadata panel (shown below blocks on mobile) */}
      {/* pb-nav: the shop's bottom bar stays over this modal below lg and covered the last rows. */}
      <div className="lg:hidden border-t border-tea-border bg-tea-surface/80 pb-nav">
        <details className="px-4">
          <summary className="py-3 text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec font-medium cursor-pointer list-none flex items-center justify-between">
            Article metadata
            <ChevronDown size={13} className="text-tea-text-dim" />
          </summary>
          <div className="pb-4 space-y-4">
            <Field label="Reader">
              <div className="flex items-center rounded-full border border-tea-border bg-tea-elevated p-0.5 w-fit" role="group" aria-label="Article render mode">
                <button
                  type="button"
                  data-testid="render-mode-carousel-mobile"
                  aria-pressed={!isImmersive}
                  onClick={() => { setLayoutTemplate('default'); scheduleAutoSave(); }}
                  className={`px-3 py-1 rounded-full text-ui-10 uppercase tracking-[0.12em] transition-colors ${!isImmersive ? 'cta-solid' : 'text-tea-text-sec'}`}
                >
                  Carousel
                </button>
                <button
                  type="button"
                  data-testid="render-mode-immersive-mobile"
                  aria-pressed={isImmersive}
                  onClick={() => { setLayoutTemplate(IMMERSIVE_TEMPLATE); scheduleAutoSave(); }}
                  className={`px-3 py-1 rounded-full text-ui-10 uppercase tracking-[0.12em] transition-colors ${isImmersive ? 'cta-solid' : 'text-tea-text-sec'}`}
                >
                  Immersive
                </button>
              </div>
            </Field>
            <Field label="Subtitle">
              <input type="text" value={subtitle} onChange={e => { setSubtitle(e.target.value); scheduleAutoSave(); }} placeholder="Short subtitle…" className={inputClass} />
            </Field>
            <Field label="Author">
              <ContributorSelect label="Author" value={author} contributors={contributors} loading={contributorsQuery.isLoading} error={contributorsQuery.isError} onChange={value => { setAuthor(value); scheduleAutoSave(); }} />
            </Field>
            <Field label="Subject contributors"><div className="space-y-1">{contributors.map(contributor => <label key={contributor.id} className="flex min-h-10 items-center gap-2 text-ui-12 text-tea-text-sec"><input type="checkbox" checked={subjectIds.includes(contributor.id)} onChange={event => { setSubjectIds(current => event.target.checked ? [...current, contributor.id] : current.filter(id => id !== contributor.id)); scheduleAutoSave(); }} />{contributor.display_name}</label>)}</div></Field>
            <Field label="Pull quote subject"><ContributorSelect label="Pull quote subject" value={pullQuoteSubject} contributors={contributors} loading={contributorsQuery.isLoading} error={contributorsQuery.isError} onChange={value => { setPullQuoteSubject(value); scheduleAutoSave(); }} /></Field>
            <Field label="Pull quote"><textarea aria-label="Pull quote" value={pullQuote} onChange={event => { setPullQuote(event.target.value); scheduleAutoSave(); }} className={textareaClass} rows={3} /></Field>
            <Field label="Category">
              <div className="relative">
                <select value={category} onChange={e => { setCategory(e.target.value); scheduleAutoSave(); }} className={selectClass}>
                  {CATEGORIES.map(c => (<option key={c} value={c} className="bg-tea-surface text-tea-text">{c || 'Select category'}</option>))}
                </select>
                <ChevronDown size={12} className="absolute right-0 top-1/2 -translate-y-1/2 text-tea-text-dim pointer-events-none" />
              </div>
            </Field>
            <Field label="Tags (comma-separated)">
              <input type="text" value={tagsInput} onChange={e => { setTagsInput(e.target.value); scheduleAutoSave(); }} placeholder="oolong, taiwan" className={inputClass} />
            </Field>
            <Field label="Cover image URL">
              <input type="url" value={coverImageUrl} onChange={e => { setCoverImageUrl(e.target.value); scheduleAutoSave(); }} placeholder="https://…" className={inputClass} />
            </Field>
          </div>
        </details>
        <details className="px-4 border-t border-tea-border">
          <summary className="py-3 text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec font-medium cursor-pointer list-none flex items-center justify-between">
            Paste from Claude
            <ChevronDown size={13} className="text-tea-text-dim" />
          </summary>
          <div className="pb-4 space-y-3">
            <textarea
              value={pasteText}
              onChange={e => { setPasteText(e.target.value); setPasteWarnings([]); }}
              placeholder="Paste structured content here…"
              className={`${textareaClass} min-h-[120px] text-xs font-mono`}
              rows={6}
            />
            {pasteWarnings.length > 0 && (
              <div className="rounded-md border border-tea-gold/30 bg-tea-gold/8 p-3 space-y-1.5">
                {pasteWarnings.map((w, i) => (
                  <p key={i} className="text-ui-11 text-tea-text leading-relaxed">{w}</p>
                ))}
              </div>
            )}
            <button onClick={handleParse} disabled={!pasteText.trim()} className="btn-primary btn-primary-lg w-full">
              Parse into blocks
            </button>
          </div>
        </details>
        <details className="px-4 border-t border-tea-border">
          <summary className="py-3 text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec font-medium cursor-pointer list-none flex items-center justify-between">
            Preview
            <ChevronDown size={13} className="text-tea-text-dim" />
          </summary>
          <div className="pb-4">
            <PreviewPane title={title} subtitle={subtitle} author={author} blocks={blocks} />
          </div>
        </details>
        {articleId && (
          <div className="px-4 py-3 border-t border-tea-border">
            <ArticleWisdomClaims articleId={articleId} blocks={blocks} beforeOpen={flushBeforeLeaving} expectedAuth={expectedAuth} onEdit={editWisdomClaims} />
          </div>
        )}
      </div>
      {rightTab === 'immersive' && blocks.length > 0 && (
        <button type="button" className="sr-only hidden lg:block" onFocus={() => closeControl.current?.focus()}>
          Return to editor controls
        </button>
      )}
    </div>
  );
};

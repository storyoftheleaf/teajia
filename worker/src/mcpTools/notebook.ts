/**
 * The notebook for assistants: `keep_this` and `list_kept` (worker/src/notebook.ts).
 *
 * Whatever a person shares with an assistant connected to Teajia (a story
 * told in a Claude thread, a decision about the site, a voice note's words, a
 * photograph or film link) is kept here whole, with what it is about, so it is
 * never lost in one chat and the site can later shape it into pieces. This is
 * how "the cloud chats" reach the site (Adrian, 2026-12-16).
 *
 * One step, no ticket: a keep changes nothing anyone else sees, the way Curate
 * suggestions and to-dos are one step. It is still audited, because it is not
 * read-only. Any signed-in token may keep and read its own person's notebook,
 * read-only tokens included, since keeping writes only to that person's private
 * notebook.
 */
import { ABOUT_KINDS, keepInNotebook, listNotebook, NOTEBOOK_KINDS, readNotebookInput } from '../notebook';
import type { ToolDefinition, ToolModule } from './registry';

const defs: ToolDefinition[] = [
  {
    name: 'keep_this',
    scope: 'signed-in',
    description: [
      'Keep something the person shared in their private notebook on Teajia (/account/notebook), whole, so it is never lost in one chat.',
      'Use it whenever they tell a story, describe a tea, a person, a space, a trip or a sit, decide how the site should feel, or share a photograph or film:',
      'keep their exact words (never a summary or your rewording) in words, kind "words";',
      'a passage of the conversation with you as kind "chat" (their lines, and yours only where needed to make sense of theirs, each line starting with who spoke);',
      'a photograph, film or page by its https link in media_url, kinds "photo", "film", "link".',
      'Tag what it is about in about (a tea by its name and T code or product id in ref, a person, a space, a sit, a place, teaware, or an idea).',
      'source_label names where it was said, e.g. the thread title. Nothing is shown to anyone else and nothing is published.',
    ].join(' '),
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...NOTEBOOK_KINDS], description: 'Default words.' },
        words: { type: 'string', description: 'Exactly what was said or written. Required for words and chat; a caption for a photo or film.' },
        media_url: { type: 'string', description: 'https link to the photograph, film or page.' },
        about: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: [...ABOUT_KINDS] },
              label: { type: 'string', description: 'As a person would say it, e.g. "Lao Zhang\'s 2019 Bulang" or "Enki".' },
              ref: { type: 'string', description: 'Optional: T code, product id, slug or other id.' },
            },
            required: ['kind', 'label'],
            additionalProperties: false,
          },
        },
        source_label: { type: 'string', description: 'Where it was said: a thread title, "voice note", an app name.' },
        source_url: { type: 'string', description: 'Optional https link back to where it was said.' },
        said_at: { type: 'string', description: 'When it was said, ISO date or time, if not now.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_kept',
    scope: 'signed-in',
    annotations: { readOnlyHint: true },
    description: 'Read the person\'s own notebook, newest first: everything kept with keep_this or on the notebook page. about finds entries tagged with, or mentioning, a tea, person, space or place; kind narrows to words, chat, photo, film or link. Use it before writing anything in their name, so their own words lead.',
    inputSchema: {
      type: 'object',
      properties: {
        about: { type: 'string', description: 'A name or ref to look for, e.g. "Enki" or "T13".' },
        kind: { type: 'string', enum: [...NOTEBOOK_KINDS] },
        limit: { type: 'number', description: 'Default 50, max 500.' },
        before: { type: 'string', description: 'Only entries kept before this time (to page back).' },
      },
      additionalProperties: false,
    },
  },
];

export const notebookTools: ToolModule = {
  area: 'notebook',
  defs,
  handlers: {
    keep_this: async (env, auth, args) => {
      const read = readNotebookInput({ ...(args ?? {}), source: 'assistant' });
      if ('error' in read) return read;
      const entry = await keepInNotebook(env.DB, { userId: auth.userId, accountId: auth.accountId, tokenId: auth.tokenId }, read.entry);
      return { kept: true, entry, where: '/account/notebook' };
    },
    list_kept: async (env, auth, args) => {
      const entries = await listNotebook(env.DB, auth.userId, {
        about: typeof args?.about === 'string' ? args.about : null,
        kind: typeof args?.kind === 'string' ? args.kind : null,
        before: typeof args?.before === 'string' ? args.before : null,
        limit: Number(args?.limit) || 50,
      });
      return { entries, count: entries.length, where: '/account/notebook' };
    },
  },
};

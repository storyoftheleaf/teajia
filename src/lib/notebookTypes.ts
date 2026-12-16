/** One thing a person shared, kept whole (worker/src/notebook.ts is the source of this shape). */
export type NotebookKind = 'words' | 'chat' | 'photo' | 'film' | 'link';
export type NotebookAboutKind = 'tea' | 'person' | 'space' | 'sit' | 'place' | 'teaware' | 'idea';

export interface NotebookAbout { kind: NotebookAboutKind; label: string; ref?: string }

export interface NotebookEntry {
  id: string;
  kind: NotebookKind;
  words: string | null;
  media_url: string | null;
  source: 'assistant' | 'voice' | 'phone' | 'site';
  source_label: string | null;
  source_url: string | null;
  about: NotebookAbout[];
  said_at: string | null;
  became: { kind: string; ref: string | null; at: string | null } | null;
  kept_at: string;
}

export type ArticleClaimUseKind = 'prose' | 'live_block';

/** As stored and as returned. snake_case like every other article field. */
export interface ArticleClaimUseRow {
  article_id: string;
  block_index: number;
  claim_id: string;
  rev_used: number;
  use_kind: ArticleClaimUseKind;
}

type StoredBlock = Record<string, unknown>;

function parseBlocks(blocks: unknown): StoredBlock[] {
  if (Array.isArray(blocks)) return blocks as StoredBlock[];
  try {
    const parsed = JSON.parse(String(blocks ?? '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const blockIdOf = (block: StoredBlock | undefined) =>
  typeof block?.blockId === 'string' && block.blockId ? block.blockId : null;

/**
 * IDs for saved blocks the editor opens before they have identities. Use the
 * ordinal of valid blocks so filtering damaged entries does not shift them.
 */
export function storedArticleBlockIds(value: unknown): (string | null)[] {
  const blocks = parseBlocks(value);
  const reserved = new Set(blocks.map(blockIdOf));
  const seen = new Set<string>();
  let ordinal = 0;
  return blocks.map(block => {
    if (typeof block?.type !== 'string') return null;
    ordinal += 1;
    const existing = blockIdOf(block);
    if (existing && !seen.has(existing)) {
      seen.add(existing);
      return existing;
    }
    const base = `legacy-block-${ordinal}`;
    let id = base;
    for (let suffix = 2; reserved.has(id); suffix += 1) id = `${base}-${suffix}`;
    reserved.add(id);
    return id;
  });
}

function contentOf(block: StoredBlock): string | null {
  if (!block || typeof block !== 'object' || Array.isArray(block)) return null;
  const { blockId: _id, ...rest } = block;
  return JSON.stringify(rest, Object.keys(rest).sort());
}

/** For each old block index, its index in the new blocks, or null when it was removed. */
export function remapBlockIndexes(oldBlocks: unknown, newBlocks: unknown): (number | null)[] {
  const before = parseBlocks(oldBlocks);
  const after = parseBlocks(newBlocks);
  const byId = new Map<string, number>();
  after.forEach((block, index) => { const id = blockIdOf(block); if (id && !byId.has(id)) byId.set(id, index); });
  const claimed = new Set<number>();
  const result: (number | null)[] = storedArticleBlockIds(before).map(id => {
    const index = id ? byId.get(id) : undefined;
    if (index === undefined) return null;
    claimed.add(index);
    return index;
  });
  // Blocks with no id yet (saved before ids existed): the first unclaimed block with the same content.
  before.forEach((block, oldIndex) => {
    if (result[oldIndex] !== null) return;
    if (blockIdOf(block) && byId.size > 0) return; // it had an id, and that id is gone: removed
    const content = contentOf(block);
    if (content === null) return;
    const match = after.findIndex((candidate, index) => !claimed.has(index) && contentOf(candidate) === content);
    if (match >= 0) { claimed.add(match); result[oldIndex] = match; return; }
    // An id-less block edited in the same save: it stays where it was, if that slot is still free.
    if (!blockIdOf(block) && oldIndex < after.length && !claimed.has(oldIndex) && !blockIdOf(after[oldIndex])) {
      claimed.add(oldIndex);
      result[oldIndex] = oldIndex;
    }
  });
  return result;
}

export function orderClaimUses(uses: ArticleClaimUseRow[]): ArticleClaimUseRow[] {
  return uses.sort((a, b) => a.block_index - b.block_index ||
    (a.claim_id === b.claim_id ? 0 : a.claim_id < b.claim_id ? -1 : 1));
}

export function remapClaimUses(
  uses: readonly ArticleClaimUseRow[], oldBlocks: unknown, newBlocks: unknown,
): ArticleClaimUseRow[] {
  if (uses.length === 0 || oldBlocks === newBlocks) return [...uses];
  const map = remapBlockIndexes(oldBlocks, newBlocks);
  const moved = new Map<string, ArticleClaimUseRow>();
  for (const use of uses) {
    const block_index = map[use.block_index];
    if (block_index == null) continue;
    const key = `${block_index}|${use.claim_id}`;
    if (!moved.has(key)) moved.set(key, { ...use, block_index });
  }
  return orderClaimUses([...moved.values()]);
}

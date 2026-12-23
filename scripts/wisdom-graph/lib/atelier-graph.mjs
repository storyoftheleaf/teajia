// One way to hand Teajia's Wisdom records to MNSTRY Atelier's graph builder.
// Atelier reads plain files, so each record becomes a small Markdown node in a
// throwaway workspace (identifiers, audience and relations only: the text stays
// in Teajia). Atelier then refuses a relation that names a missing node.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { buildGraph } from '@mnstry/atelier/graph';
import { resolveProjectConfig } from '@mnstry/atelier/project';

/**
 * @param {Array<{ id: string, title?: string, audience?: 'public' | 'private', status?: 'active' | 'draft',
 *   relations?: Partial<Record<'belongs_to' | 'depends_on' | 'related', string[]>> }>} nodes
 * @returns {Promise<{ nodes: object[], edges: Array<{ source: string, target: string, type: string }>, errors: unknown[] }>}
 */
export async function compileGraph(nodes) {
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), 'teajia-wisdom-graph-'));
  try {
    const content = path.join(workspace, 'content');
    await fs.mkdir(content);
    const config = path.join(workspace, 'atelier.project.json');
    await fs.writeFile(config, JSON.stringify({
      schema: 'mnstry.atelier-project-config@v1',
      name: 'teajia-wisdom',
      roots: { workspace: '.', repoOps: '.' },
      repos: [{ name: 'content', path: 'content', readBoundary: 'private' }],
    }));
    await Promise.all(nodes.map(({ id, title, audience = 'private', status = 'active', relations = {} }, index) => {
      const lines = Object.entries(relations).filter(([, targets]) => targets?.length)
        .map(([type, targets]) => `    ${type}: ${JSON.stringify([...new Set(targets)])}`);
      const frontMatter = [
        `title: ${JSON.stringify(title ?? id)}`,
        'kg:',
        `  id: ${JSON.stringify(id)}`,
        `  audience: ${audience}`,
        '  type: document',
        `  status: ${status}`,
        ...(lines.length ? ['  relations:', ...lines] : []),
      ].join('\n');
      return fs.writeFile(path.join(content, `${index}.md`), `---\n${frontMatter}\n---\n`);
    }));
    const project = resolveProjectConfig({ cwd: workspace, argv: ['--project=' + config] });
    return buildGraph(project);
  } finally {
    await fs.rm(workspace, { recursive: true, force: true });
  }
}

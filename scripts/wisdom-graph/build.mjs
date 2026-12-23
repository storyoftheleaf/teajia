#!/usr/bin/env node
// The Wisdom web: every Wisdom page, claim and tea entry as one checked graph,
// built with MNSTRY Atelier (Adrian, 2026-12-23: "every single tea that uses that
// term is interconnected ... so we can see and visualize this web").
//
//   node scripts/wisdom-graph/build.mjs          write src/wisdom/generated/wisdomGraph.json
//   node scripts/wisdom-graph/build.mjs --check  refuse if the file is stale or a rule breaks
//
// Ties, each a relation Atelier checks (a tie to a missing record fails):
//   page   belongs_to the page above it (Yiwu > Xishuangbanna > Yunnan), and a top place
//          page belongs_to its country, read from data/tea-wisdom-source/origins.csv
//   claim  belongs_to its page
//   tea    depends_on the claims its approved entry uses
// Rules on top:
//   - a public record never leans on a private one (a public page under a draft parent,
//     a public tea on a draft claim): the build refuses, so nothing private reaches the web;
//   - the chain is checked, not the depth (Adrian, 2026-12-23): a tea that only knows Yiwu
//     is never refused for lacking a narrower place.
// The written file holds public records only, and tea ids, never names or sellers: the map
// shows a tea only when the public shop lists it.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { compileGraph } from './lib/atelier-graph.mjs';
import { loadSourcePages } from '../tea-reference-markdown/lib/page-builder.mjs';
import { readEntries } from '../tea-wisdom-compose/lib/entries.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'src', 'wisdom', 'generated', 'wisdomGraph.json');
const check = process.argv.includes('--check');

/** The kinds that name a place, and so may sit in a country. */
const PLACE_KINDS = new Set(['major_region', 'tea_area', 'mountain', 'village', 'locality']);

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; } else if (char === '"') quoted = false; else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; } else if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (char !== '\r') cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter(cells => cells.length > 1).map(cells => Object.fromEntries(head.map((key, at) => [key, cells[at] ?? ''])));
}

/**
 * Where each country and page sits in the whole-web view, worked out once here so the
 * page draws at once. A radial tree: places grow out from their countries, kinds from
 * their families, and the words open to any tea sit in their own wedge, so a found-on
 * tie crosses the middle. Each wedge is as wide as the pages it holds. Every entry is
 * [x, y, angle in degrees] in a 1000 by 1000 box; the angle turns its label outward.
 */
function layoutWeb(countries, pages) {
  const byId = new Map(pages.map(page => [page.id, page]));
  const up = page => page.parent && byId.has(page.parent) ? `page:${page.parent}`
    : page.country ? `country:${page.country}`
    : page.kindOf && byId.has(page.kindOf) ? `page:${page.kindOf}`
    : page.open ? 'wedge:open' : 'wedge:kinds';
  const children = new Map();
  const add = (parent, child) => { if (!children.has(parent)) children.set(parent, []); children.get(parent).push(child); };
  for (const country of countries) add('wedge:places', `country:${country.id}`);
  for (const page of pages) add(up(page), `page:${page.id}`);
  const labelOf = id => id.startsWith('country:') ? id : byId.get(id.slice(5))?.label ?? id;
  for (const list of children.values()) list.sort((a, b) => labelOf(a).localeCompare(labelOf(b)));
  const leaves = new Map();
  const count = id => {
    if (leaves.has(id)) return leaves.get(id);
    const kids = children.get(id) ?? [];
    const total = kids.length ? kids.reduce((sum, kid) => sum + count(kid), 0) : 1;
    leaves.set(id, total);
    return total;
  };
  const wedges = ['wedge:places', 'wedge:kinds', 'wedge:open'].filter(id => children.has(id));
  const all = wedges.reduce((sum, id) => sum + count(id), 0);
  const depthOf = new Map();
  const walkDepth = (id, depth) => { depthOf.set(id, depth); for (const kid of children.get(id) ?? []) walkDepth(kid, depth + 1); };
  for (const wedge of wedges) walkDepth(wedge, 0);
  // Every leaf sits on the outer ring, so the words have the most room; the pages
  // that hold others sit on inner rings by depth.
  const deepest = Math.max(...depthOf.values());
  const step = 300 / Math.max(deepest - 1, 1);
  const out = {};
  const gap = 0.06; // radians left empty between wedges
  const usable = Math.PI * 2 - gap * wedges.length;
  let start = -Math.PI / 2;
  const place = (id, from, to) => {
    const depth = depthOf.get(id);
    if (depth > 0) {
      const angle = (from + to) / 2;
      const radius = children.has(id) ? 90 + (depth - 1) * step : 390;
      out[id] = [Math.round(500 + Math.cos(angle) * radius), Math.round(500 + Math.sin(angle) * radius), Math.round((angle * 180) / Math.PI)];
    }
    let at = from;
    for (const kid of children.get(id) ?? []) {
      const width = ((to - from) * count(kid)) / count(id);
      place(kid, at, at + width);
      at += width;
    }
  };
  for (const wedge of wedges) {
    const width = (usable * count(wedge)) / all;
    place(wedge, start, start + width);
    start += width + gap;
  }
  return out;
}

const slug = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function wisdomGraph() {
  const { sourcePages: pages } = await loadSourcePages({
    pagesDirectory: path.join(ROOT, 'data', 'tea-reference', 'pages'),
    translationsPath: path.join(ROOT, 'data', 'tea-reference', 'private', 'translations.json'),
  });
  const { claims } = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'tea-reference', 'claims.json'), 'utf8'));
  const origins = parseCsv(await fs.readFile(path.join(ROOT, 'data', 'tea-wisdom-source', 'origins.csv'), 'utf8'));
  const entries = await readEntries(path.join(ROOT, 'data', 'tea-reference', 'entries'));

  const countryOf = new Map();
  for (const row of origins) {
    for (const name of [row.name, row.region]) if (name && row.country && !countryOf.has(slug(name))) countryOf.set(slug(name), row.country);
  }
  const pagesById = new Map(pages.map(page => [page.id, page]));
  const nodes = [];
  const countries = new Map();
  for (const page of pages) {
    const country = !page.parentId && PLACE_KINDS.has(page.kind) ? (countryOf.get(slug(page.label)) ?? countryOf.get(page.id)) : undefined;
    if (country) countries.set(`country:${slug(country)}`, country);
    nodes.push({
      id: `page:${page.id}`, title: page.label, audience: page.visibility === 'public' ? 'public' : 'private',
      relations: {
        belongs_to: page.parentId ? [`page:${page.parentId}`] : country ? [`country:${slug(country)}`] : [],
        // "is a kind of": a grade or named tea that truly sits under one family or type.
        related: page.classOf && !['any', 'own'].includes(page.classOf) ? [`page:${page.classOf}`] : [],
      },
    });
  }
  for (const [id, name] of countries) nodes.push({ id, title: name, audience: 'public' });
  for (const claim of claims) {
    const pageId = claim.claim_id.split(':')[0];
    const page = pagesById.get(pageId);
    const isPublic = claim.status === 'approved' && page?.visibility === 'public';
    nodes.push({ id: `claim:${claim.claim_id}`, audience: isPublic ? 'public' : 'private', relations: { belongs_to: [`page:${pageId}`] } });
  }
  for (const { name, file } of entries) {
    const productId = path.basename(name, '.json');
    nodes.push({
      id: `tea:${productId}`, audience: file.status === 'approved' ? 'public' : 'private',
      relations: { depends_on: (file.claimUses ?? []).map(use => `claim:${use.claimId}`) },
    });
  }

  const graph = await compileGraph(nodes);
  const problems = graph.errors.map(error => (typeof error === 'string' ? error : JSON.stringify(error)));
  const audience = new Map(graph.nodes.map(node => [node.id, node.audience]));
  for (const edge of graph.edges) {
    if (audience.get(edge.source) === 'public' && audience.get(edge.target) === 'private') {
      problems.push(`public ${edge.source} ${edge.type} private ${edge.target}`);
    }
  }

  // The chain, not the depth: every place ends in a country (a mountain that sits nowhere is refused).
  const up = new Map(graph.edges.filter(edge => edge.type === 'belongs_to').map(edge => [edge.source, edge.target]));
  for (const page of pages) {
    if (!PLACE_KINDS.has(page.kind)) continue;
    let at = `page:${page.id}`;
    for (let guard = 0; up.has(at) && guard < 20; guard += 1) at = up.get(at);
    if (!at.startsWith('country:')) problems.push(`place page:${page.id} reaches ${at}, not a country: give it a parent, or its country in origins.csv`);
  }

  const isPublic = id => audience.get(id) === 'public';
  const prefixOf = id => id.slice(0, id.indexOf(':'));
  const typeKinds = new Set(['tea_type', 'tea_family']);
  const teas = entries.map(({ name }) => path.basename(name, '.json')).filter(id => isPublic(`tea:${id}`)).map(id => {
    const pageIds = new Set(graph.edges.filter(edge => edge.source === `tea:${id}` && edge.type === 'depends_on')
      .map(edge => edge.target.slice('claim:'.length).split(':')[0]).filter(pageId => isPublic(`page:${pageId}`)));
    return { id, pages: [...pageIds].sort() };
  });
  // "found on": a word open to any tea (class any or own) is found on the types of the teas that use it.
  const typeOfTea = tea => {
    const types = tea.pages.filter(pageId => pagesById.get(pageId)?.kind === 'tea_type');
    return types.length ? types : tea.pages.filter(pageId => typeKinds.has(pagesById.get(pageId)?.kind));
  };
  const foundOn = new Map();
  for (const tea of teas) {
    for (const pageId of tea.pages) {
      const page = pagesById.get(pageId);
      if (!page || !['any', 'own'].includes(page.classOf)) continue;
      if (!foundOn.has(pageId)) foundOn.set(pageId, new Set());
      for (const type of typeOfTea(tea)) foundOn.get(pageId).add(type);
    }
  }
  const publicPages = pages.filter(page => isPublic(`page:${page.id}`)).map(page => {
    const upEdge = graph.edges.find(edge => edge.source === `page:${page.id}` && edge.type === 'belongs_to');
    const kindOf = page.classOf && !['any', 'own'].includes(page.classOf) && isPublic(`page:${page.classOf}`) ? page.classOf : undefined;
    const found = [...(foundOn.get(page.id) ?? [])].filter(id => id !== page.id).sort();
    return {
      id: page.id, label: page.label, kind: page.kind,
      ...(upEdge ? { [prefixOf(upEdge.target) === 'country' ? 'country' : 'parent']: upEdge.target.slice(upEdge.target.indexOf(':') + 1) } : {}),
      ...(kindOf ? { kindOf } : {}),
      ...(page.classOf === 'any' || page.classOf === 'own' ? { open: page.classOf } : {}),
      ...(found.length ? { foundOn: found } : {}),
    };
  });
  const countryList = [...countries].filter(([id]) => isPublic(id)).map(([id, name]) => ({ id: id.slice('country:'.length), name }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const result = { countries: countryList, pages: publicPages, teas, layout: layoutWeb(countryList, publicPages) };
  return { result, problems };
}

const { result, problems } = await wisdomGraph();
if (problems.length) {
  console.error(`The Wisdom web has ${problems.length} broken tie(s):\n${problems.map(line => `  ${line}`).join('\n')}`);
  process.exit(1);
}
const text = `${JSON.stringify(result, null, 2)}\n`;
if (check) {
  let current = '';
  try { current = await fs.readFile(OUT, 'utf8'); } catch { /* missing */ }
  if (current !== text) {
    console.error('src/wisdom/generated/wisdomGraph.json is stale: run node scripts/wisdom-graph/build.mjs');
    process.exit(1);
  }
  console.log(`Wisdom web holds: ${result.pages.length} pages, ${result.teas.length} teas, ${result.countries.length} countries`);
} else {
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, text);
  console.log(`Wrote ${path.relative(ROOT, OUT)}: ${result.pages.length} pages, ${result.teas.length} teas, ${result.countries.length} countries`);
}

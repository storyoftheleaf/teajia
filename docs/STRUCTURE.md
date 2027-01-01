---
title: "Where every file in the repository lives"
kg:
  id: teajia:file-map
  type: document
  status: active
  audience: public
---

# Where things live

One map of the repository, so every file has one obvious home. When you add a file, put it where this page says. When a feature is retired, remove its code, routes and docs in the same change (deleting files waits for the owner's yes, see CLAUDE.md).

```
/                      configs, CLAUDE.md (AGENTS.md links to it), README.md, TODO.md,
                       CODING_STANDARDS.md, DESIGN.md + PRODUCT.md (design tools read them here)
docs/                  everything a person reads; INDEX.md routes to it
  PILLAR.md, CONSOLIDATED_DIRECTION.md, SECTIONS.md, COMPONENTS.md, ARCHITECTURE.md ...
                       one owner document per domain (contracts and operator guides)
  claude/              one file per rule area that CLAUDE.md links to
  agents/              step-by-step procedures an agent follows
  design/              design sources and before/after pictures
  intake/              supplier intake records
  audits/              dated evidence: YYYY-MM-DD-subject
  incidents/           dated incident write-ups
  plans/               pointers to retired plans and kept source material
  walkthroughs/        artifact sources
todo/                  plans/ (active), plans/archive/ (done), review/ (walk findings)
src/
  index.tsx, App.tsx   bootstrap and public routes
  pages/               one file or folder per route; the folder is named for its section
  components/          parts; shared/ holds anything used by two sections
  admin/               Manage: AdminApp.tsx, views/ (routed), components/, guards/, hooks/, lib/
  atlas/ wisdom/ samples/   feature modules that own pages and logic together
  lib/                 logic with no JSX
  hooks/ context/ styles/ data/ types.ts
worker/                the API: src/, tests/, migrations/, sandbox/
functions/             Cloudflare Pages functions
shared/                code used by both site and worker
scripts/               anything a package.json script, a workflow or a doc runs
tests/                 Playwright specs, helpers, fixtures; playbook/ journey walks (docs/agents/JOURNEY-WALKS.md)
data/                  the Wisdom Base records and pages, logistics lanes
public/                files served as they are
preview/               static design studies the browser tests open
ops/incidents/         the incident queue a workflow writes
ops/test-machine/      the Docker machines the tests run on at the owner's PC (docs/claude/test-machine.md)
```

## Naming

| Kind | Rule |
|---|---|
| Route | lower-kebab, the word the visitor reads. A changed route always leaves a redirect. |
| Page file | `PascalCase` + `Page.tsx`, named for its route, in `src/pages/` or its section folder. No version suffixes. |
| Component | `PascalCase.tsx`. Folder is the camelCase section name. |
| Hook / logic | `useThing.ts` in `hooks/`; `camelCase.ts` in `lib/`. |
| Test | beside its file: `.test.ts(x)` for vitest, `.behavior.test.ts` + `.behavior.harness.tsx` for browser-driven admin tests; `tests/*.spec.ts` for Playwright. |
| Owner doc | `docs/SCREAMING_SNAKE.md`, one per domain. |
| Rule or procedure doc | `docs/claude/kebab-case.md`, `docs/agents/...` |
| Dated evidence | `YYYY-MM-DD-subject` under `docs/audits/` or `docs/incidents/`. |
| Plan | `todo/plans/kebab-case.md`; when finished, `todo/plans/archive/`, or removed with a permalink in `docs/plans/README.md`. |
| Script | `scripts/kebab-case.*`, and something must call it or document it. |
| Spelling | British in new names (favourites). |
| Never tracked | `.DS_Store`, `__pycache__/`, test screenshots. |

## Old names still in code

Compass is the old name for Curate (`src/components/TeaCompass/`), whose parts now open inside Stock; `/admin/compass` forwards there. `MAGAZINE` is the code value for Read. The Offerings page is served by `StartHerePage.tsx` and `src/pages/start/`. A tea house holds tea spaces; its pages are under `/tea-houses` and `src/pages/teaHouses/`. A contributor is a person's public page.

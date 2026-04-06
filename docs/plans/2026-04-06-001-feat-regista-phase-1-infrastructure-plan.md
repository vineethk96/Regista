---
title: "feat: Regista Phase 1 — Infrastructure"
type: feat
status: active
date: 2026-04-06
origin: Regista_engineering_plan.md
---

# feat: Regista Phase 1 — Infrastructure

## Overview

Bootstrap the entire Regista PoC foundation from an empty repository: Docker Compose
orchestration, Express API skeleton, React client skeleton, the WikiStore file I/O
abstraction, the ClaudeService JSON extraction pipeline, and the WikiManager article
CRUD layer. This phase produces no user-visible features but makes every subsequent
phase straightforward to implement.

## Problem Frame

The repo is empty. Before any feature (education form, resume ingestion, resume
generation) can be built, the runtime environment, storage layer, LLM integration
layer, and article management layer must all be solid and individually verifiable.
A shaky foundation at this phase costs multiple days of rework in later phases.

## Requirements Trace

- R1. `docker compose up` boots both services with hot reload; API responds at `localhost:3001`, client at `localhost:5173`
- R2. WikiStore can create, read, update, list, and delete `.md` files on the filesystem
- R3. Directory scaffold auto-creates on API startup if absent
- R4. Frontmatter round-trips correctly through `gray-matter` (parse → serialize → parse)
- R5. ClaudeService can call the Anthropic API and extract valid JSON from Claude responses using a 3-strategy extractor
- R6. Zod schema validation rejects garbage but tolerates real-world resume variations (loose schemas)
- R7. `parseWithRetry` retries once with a stricter prompt on Zod failure and propagates a typed error on second failure
- R8. WikiManager can create articles with proper slugs, list by category, and rebuild `wiki/index.md` after every mutation
- R9. REST CRUD endpoints are wired up: `GET/PUT/DELETE /api/articles/:category/:slug`, `GET /api/articles`

## Scope Boundaries

- No user-facing features (no forms, no upload, no resume generation) — that is Phase 2+
- No authentication, multi-user support, or production deployment
- No in-memory caching (disk reads are fast enough at <100 articles)
- No `search()`, `findBySkill()`, or `backlinks()` on WikiStore — those belong in WikiManager
- No PDF/DOCX extraction — Phase 3
- No SSE streaming — Phase 6

## Context & Research

### Relevant Code and Patterns

All implementation patterns come from `Regista_engineering_plan.md` and `Regista_claude_code_prompt.md`.
The repo is empty — there are no existing files to follow conventions from.

Key patterns to implement as specified in the engineering plan:

- `WikiStore` interface: `read`, `write`, `delete`, `list`, `exists` — minimal CRUD only
- `LocalWikiStore`: Node `fs/promises` implementing the interface
- `ClaudeService.extractJSON`: 3-strategy extractor (full parse → fenced JSON → brace match)
- `ClaudeService.parseWithRetry`: retry with appended instruction on Zod failure
- `WikiManager.rebuildIndex`: concise index — one line per article, title + company + dates
- Docker: bind mount `./data/Regista:/data/Regista` in dev (so .md files are visible on host), named volume for prod

### Institutional Learnings

None yet — first session on this project.

### External References

- Anthropic SDK: `@anthropic-ai/sdk` — `messages.create` for non-streaming, `messages.stream` for SSE
- `gray-matter`: YAML frontmatter parse/serialize
- `zod`: schema validation with `.optional()` and `.default([])` for loose real-world tolerance
- `multer`: reserved for Phase 3 — do not add in Phase 1

## Key Technical Decisions

- **WikiStore is interface-only CRUD, not query**: Rationale: keeps `LocalWikiStore` trivially swappable with `S3WikiStore` in a future cloud version. Application-level queries (list by skill, relevance scoring) go in WikiManager.

- **`list()` returns full articles (metadata + content)**: Rationale: at <100 files, reading them all is fast. Simplifies all upstream consumers. If this becomes slow, add `readContent()` separately — don't over-engineer now.

- **Dev uses bind mount `./data/Regista`**: Rationale: developer can watch `.md` files appear in their editor as the API creates them. Aids debugging during prompt iteration. Named volume for production.

- **Model string: `claude-sonnet-4-6`**: Rationale: latest production Sonnet model. Higher quality than the original plan's `claude-sonnet-4-20250514`, same cost tier. Defined as a constant so swapping is one-line.

- **Zod schemas are deliberately loose**: Rationale: real resumes are wildly inconsistent. Use `.optional()` liberally; use `.default([])` for arrays. Schema must be strict enough to catch garbage but loose enough to handle real variation.

- **`extractJSON` does NOT use regex for nested objects**: Uses `text.match(/\{[\s\S]*\}/)` (greedy). This correctly handles multi-field JSON objects but would fail on responses with two top-level JSON objects. Acceptable for this use case — Claude returns exactly one JSON object per prompt.

- **TypeScript strict mode enabled**: Rationale: the project has a clean start; catch type errors early, especially around the `WikiArticle` shape flowing through multiple layers.

## Open Questions

### Resolved During Planning

- **Which Claude model?**: `claude-sonnet-4-6` — user confirmed (see R5 above and Unit 3)
- **Bind mount vs. named volume?**: Bind mount in dev for visibility, named volume for prod — confirmed per engineering plan
- **Should WikiManager expose `store` publicly?**: Yes — the streaming endpoint in Phase 6 writes directly to `generated/resumes/` via `wikiManager.store.write(...)` per engineering plan. Keep `store` a public property on WikiManager.

### Deferred to Implementation

- Exact slugify logic for edge cases (apostrophes, non-ASCII characters in company names) — implement and test during Unit 4
- Whether `list()` on WikiStore should recurse into subdirectories or stay flat — determine when implementing LocalWikiStore based on directory structure needs
- Exact error type names (e.g., `WikiStoreError`, `ClaudeParseError`) — decide during Unit 3 implementation

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification.*

```
┌─────────────────────────────────────────────────────────────┐
│  Docker Compose                                             │
│  ┌──────────────────────┐  ┌──────────────────────────┐   │
│  │  api (port 3001)     │  │  client (port 5173)       │   │
│  │  Node 20 + Express   │  │  React + Vite             │   │
│  │  TypeScript          │  │  TypeScript               │   │
│  └──────────┬───────────┘  └──────────────────────────┘   │
│             │ bind mount (dev) / named volume (prod)        │
│             ▼                                               │
│  /data/Regista/                                             │
│    raw/  wiki/{index,experience,stories,education,projects} │
│    generated/{resumes,analysis}                             │
└─────────────────────────────────────────────────────────────┘

API Layer Dependency Chain:
  routes/articles.ts
      └── WikiManager
              ├── WikiStore (interface)
              │       └── LocalWikiStore (fs/promises)
              └── utils/slugify.ts
                  utils/frontmatter.ts  (gray-matter)

  routes/ingest.ts (Phase 2+)
      └── ClaudeService
              ├── @anthropic-ai/sdk
              ├── utils/jsonExtractor.ts
              └── schemas/{resumeSchema, storySchema, jdSchema}.ts (Zod)
```

## Implementation Units

```
Unit 1 ──► Unit 2 ──► Unit 3 ──► Unit 4
 Docker     WikiStore   Claude    WikiManager
 scaffold   + fs        Service   + CRUD routes
```

---

- [ ] **Unit 1: Docker Compose + project scaffolds**

**Goal:** `docker compose up` boots both services with hot reload; `GET /api/health` returns 200; React renders a sidebar with placeholder pages.

**Requirements:** R1

**Dependencies:** None

**Files:**
- Create: `docker-compose.yml`
- Create: `api/Dockerfile`
- Create: `api/package.json`
- Create: `api/tsconfig.json`
- Create: `api/src/index.ts`
- Create: `api/src/routes/articles.ts` (stub)
- Create: `api/src/routes/ingest.ts` (stub)
- Create: `api/src/routes/generate.ts` (stub)
- Create: `client/Dockerfile`
- Create: `client/package.json`
- Create: `client/vite.config.ts`
- Create: `client/src/main.tsx`
- Create: `client/src/App.tsx`
- Create: `client/src/pages/WikiPage.tsx` (stub)
- Create: `client/src/pages/IngestPage.tsx` (stub)
- Create: `client/src/pages/GeneratePage.tsx` (stub)
- Create: `client/src/pages/SettingsPage.tsx` (stub)
- Create: `client/src/components/Layout.tsx`
- Create: `.env.example`
- Test: `api/src/__tests__/health.test.ts`

**Approach:**
- `docker-compose.yml`: two services (`api`, `client`). Dev uses bind mount for `./data/Regista:/data/Regista` with `user: "${UID}:${GID}"`. API env vars: `ANTHROPIC_API_KEY`, `WIKI_ROOT=/data/Regista`, `NODE_ENV=development`.
- API `Dockerfile`: Node 20 Alpine, `ts-node-dev` for hot reload in dev.
- Client `Dockerfile`: Node 20 Alpine, `vite --host 0.0.0.0` so the container port is reachable.
- `api/src/index.ts`: Express app, `cors()`, `express.json()`, mount route stubs, `GET /api/health` returns `{ status: 'ok' }`.
- Client `App.tsx`: React Router with routes for `/wiki`, `/ingest`, `/generate`, `/settings`. `Layout` component wraps all pages with sidebar nav links.
- Add `client/src/lib/api.ts` as a fetch wrapper stub (base URL: `http://localhost:3001`).

**Patterns to follow:**
- Engineering plan Docker Compose YAML (Days 1 section)
- Engineering plan directory structure for both `api/src/` and `client/src/`

**Test scenarios:**
- Happy path: `docker compose up` exits without errors, both ports are reachable, `/api/health` returns `{"status":"ok"}`
- Happy path: React app renders without console errors, sidebar has 4 nav items
- Edge case: `.env` missing `ANTHROPIC_API_KEY` — API still boots (key only needed at Claude call time, not startup)

**Verification:**
- `curl http://localhost:3001/api/health` → `{"status":"ok"}`
- Browser at `localhost:5173` shows sidebar with Wiki / Ingest / Generate / Settings links
- Editing `api/src/index.ts` triggers hot reload without container restart
- Editing `client/src/App.tsx` triggers HMR in the browser

---

- [ ] **Unit 2: WikiStore + LocalWikiStore + directory scaffold + frontmatter utils**

**Goal:** All file I/O is mediated through the WikiStore interface. The wiki directory structure auto-creates on API startup. Frontmatter round-trips cleanly.

**Requirements:** R2, R3, R4

**Dependencies:** Unit 1

**Files:**
- Create: `api/src/services/wikiStore.ts`
- Create: `api/src/utils/frontmatter.ts`
- Create: `api/src/utils/slugify.ts`
- Modify: `api/src/index.ts` (add startup scaffold call)
- Test: `api/src/__tests__/wikiStore.test.ts`
- Test: `api/src/__tests__/frontmatter.test.ts`

**Approach:**
- `wikiStore.ts`: Export `WikiArticle` type (`slug`, `path`, `metadata`, `content`) and `WikiStore` interface (`read`, `write`, `delete`, `list`, `exists`). Implement `LocalWikiStore` using `fs/promises`. `list(dir?)` reads all `.md` files recursively under `dir` (default: `wiki/`), parses each with `frontmatter.parse`, returns `WikiArticle[]`. On file-not-found, `read()` throws a typed error (not returns null).
- `frontmatter.ts`: Thin `gray-matter` wrappers: `parse(fileContent) → { metadata, content }` and `serialize(metadata, content) → string`.
- `slugify.ts`: Convert a title string to a safe filename: lowercase, spaces → hyphens, strip special chars. Handle edge cases: leading/trailing hyphens, multiple consecutive hyphens.
- Startup scaffold: `ensureDirectoryStructure(wikiRoot)` creates `raw/`, `wiki/experience/`, `wiki/stories/`, `wiki/education/`, `wiki/projects/`, `generated/resumes/`, `generated/analysis/`. Creates a minimal `wiki/index.md` if absent.

**Patterns to follow:**
- Engineering plan Day 2: `WikiStore` interface and `LocalWikiStore` implementation
- Engineering plan Day 2: initial `wiki/index.md` frontmatter shape

**Test scenarios:**
- Happy path: write a `.md` file with frontmatter, read it back — metadata and content match exactly
- Happy path: list a directory returns all `.md` files with parsed frontmatter
- Happy path: delete removes the file; subsequent `exists()` returns false
- Happy path: `parse(serialize(meta, content))` produces identical `meta` and `content` (round-trip)
- Edge case: `read()` on a non-existent path throws (not returns undefined)
- Edge case: `list()` on an empty directory returns `[]`
- Edge case: `slugify("Senior Engineer & Architect (2020–2023)")` produces a valid filename with no special chars
- Integration: startup scaffold creates all expected directories if `/data/Regista` is empty

**Verification:**
- Unit tests pass
- After `docker compose up` on a clean volume, `ls ./data/Regista/wiki/` shows `experience/`, `stories/`, `education/`, `projects/`, `index.md`
- Manually POST a `.md` via `LocalWikiStore`, then `GET` it back from the filesystem — content matches

---

- [ ] **Unit 3: ClaudeService — JSON extraction, Zod validation, retry**

**Goal:** ClaudeService can call the Anthropic API, extract JSON from any Claude response format, validate against a Zod schema, and retry with a stricter prompt on failure.

**Requirements:** R5, R6, R7

**Dependencies:** Unit 1

**Files:**
- Create: `api/src/services/claude.ts`
- Create: `api/src/utils/jsonExtractor.ts`
- Create: `api/src/schemas/resumeSchema.ts`
- Create: `api/src/schemas/storySchema.ts`
- Create: `api/src/schemas/jdSchema.ts`
- Test: `api/src/__tests__/jsonExtractor.test.ts`
- Test: `api/src/__tests__/claude.integration.test.ts`

**Approach:**
- `jsonExtractor.ts`: Export `extractJSON(text: string): unknown`. Strategy 1: `JSON.parse(text)`. Strategy 2: extract from ` ```json ``` ` fences. Strategy 3: `text.match(/\{[\s\S]*\}/)` greedy match. Throw `JsonExtractionError` if all three fail.
- `claude.ts`: `ClaudeService` class. Constructor reads `process.env.ANTHROPIC_API_KEY`. Model constant: `'claude-sonnet-4-6'`. Two methods:
  - `parse(system, user): Promise<unknown>` — non-streaming, calls `messages.create`, runs `extractJSON` on response text.
  - `stream(system, user): AsyncGenerator<string>` — calls `messages.stream`, yields `text_delta` chunks.
  - `parseWithRetry(system, user, schema: ZodSchema, maxRetries = 1): Promise<T>` — calls `parse`, validates with `schema.parse`. On `ZodError`, appends `'\n\nIMPORTANT: Return ONLY a JSON object...'` to `system` and retries. On second failure, throws a typed `ClaudeParseError` with the raw response and Zod issues attached.
- Zod schemas: Use `.optional()` on most fields. Arrays default to `[]`. Keep schemas in separate files per entity (`resumeSchema.ts`, `storySchema.ts`, `jdSchema.ts`). Schemas match the structures from `Regista_engineering_plan.md` Days 3 and 12.

**Patterns to follow:**
- Engineering plan Day 3: `ClaudeService` implementation, `extractJSON` logic, `parseWithRetry` wrapper
- Engineering plan Day 3: `ParsedResumeSchema` Zod definition (loose fields)

**Test scenarios:**
- Happy path (`jsonExtractor`): plain JSON string → correct object
- Happy path (`jsonExtractor`): response wrapped in ` ```json ``` ` fences → correct object
- Happy path (`jsonExtractor`): response with preamble text + `{ ... }` → correct object
- Error path (`jsonExtractor`): plain English prose with no JSON → throws `JsonExtractionError`
- Happy path (`parseWithRetry`): valid Claude response + matching Zod schema → returns typed object
- Error path (`parseWithRetry`): Zod failure on first attempt, valid on retry → returns typed object after 1 retry
- Error path (`parseWithRetry`): two consecutive Zod failures → throws `ClaudeParseError` (does not silently return partial data)
- Integration (`claude.integration.test.ts`): real Anthropic API call with resume parser prompt + real resume text → response passes `ParsedResumeSchema.parse()`. Mark slow (>5s) and skip in CI if `ANTHROPIC_API_KEY` absent.

**Verification:**
- All unit tests pass without an API key
- Integration test (run manually): `parseWithRetry` returns a valid `ParsedResume` object for a real resume snippet
- `ClaudeService.stream` yields at least one string chunk in integration test

---

- [ ] **Unit 4: WikiManager + CRUD REST routes**

**Goal:** WikiManager wraps WikiStore with article creation (slug generation, index rebuild), category listing, and update/delete. REST routes expose full CRUD to the client.

**Requirements:** R8, R9

**Dependencies:** Unit 2

**Files:**
- Create: `api/src/services/wikiManager.ts`
- Modify: `api/src/routes/articles.ts` (implement from stub)
- Modify: `api/src/index.ts` (instantiate WikiManager, inject into routes)
- Test: `api/src/__tests__/wikiManager.test.ts`
- Test: `api/src/__tests__/articles.routes.test.ts`

**Approach:**
- `WikiManager` class takes `WikiStore` in constructor. Exposes `store` as a public property (needed by Phase 6 streaming endpoint).
- `createArticle(category, title, metadata, content)`: generates slug from title, constructs path `wiki/{category}/{slug}.md`, merges `{ type: category, title, created, updated }` into metadata, calls `store.write`, calls `rebuildIndex()`, returns the written article.
- `listByCategory(category?)`: calls `store.list(category ? 'wiki/{category}' : 'wiki')`, filters out `index.md` and files starting with `_`.
- `rebuildIndex()`: calls `store.list('wiki')`, groups by `metadata.type`, writes a concise `wiki/index.md` — one line per article: `**title** — company (start–end)`. Frontmatter: `{ type: 'index', article_count, last_compiled }`.
- `updateArticle(category, slug, partialMetadata, content?)`: merges `partialMetadata` and updates `updated` timestamp. Content is optional — omit to update metadata only.
- `deleteArticle(category, slug)`: calls `store.delete`, then `rebuildIndex()`.
- REST routes in `articles.ts`:
  - `GET /api/articles` → `wikiManager.listByCategory()`, grouped by category in response
  - `GET /api/articles/:category` → `wikiManager.listByCategory(category)`
  - `GET /api/articles/:category/:slug` → `store.read(...)`
  - `PUT /api/articles/:category/:slug` → `wikiManager.updateArticle(...)`
  - `DELETE /api/articles/:category/:slug` → `wikiManager.deleteArticle(...)`

**Patterns to follow:**
- Engineering plan Day 4: `WikiManager` class and `rebuildIndex` logic
- Engineering plan Day 4: REST route structure

**Test scenarios:**
- Happy path: `createArticle('education', 'B.S. CS at MIT', ...)` → article exists on disk at `wiki/education/b-s-cs-at-mit.md`; `listByCategory('education')` returns it; `wiki/index.md` includes it
- Happy path: `updateArticle` with new content → `updated` timestamp changes, content changes, `created` timestamp unchanged
- Happy path: `deleteArticle` → article absent from `listByCategory`; `wiki/index.md` no longer includes it
- Edge case: `createArticle` with a title that slugifies to a collision with an existing file — append `-2` (or similar) to avoid overwriting
- Edge case: `rebuildIndex` on an empty wiki → creates valid `index.md` with `article_count: 0`
- Edge case: `listByCategory` filters out `index.md` itself
- Integration (routes): `POST /api/ingest/education` (stub call that directly uses WikiManager) → `GET /api/articles/education` returns the new article. Full HTTP round-trip via supertest.

**Verification:**
- All tests pass
- Manual curl: create an article via direct WikiManager call from a test script, then `GET /api/articles/education/:slug` returns it with correct metadata and content
- `wiki/index.md` reflects all articles after every create/delete operation
- `docker compose up` → API boots, creates directory scaffold, empty index.md present

## System-Wide Impact

- **Interaction graph:** All future route handlers (ingest, generate) will depend on WikiManager and ClaudeService being instantiated as singletons in `api/src/index.ts` and passed via dependency injection or module-level export. Decide the injection pattern in Unit 4 — it affects every Phase 2+ route.
- **Error propagation:** WikiStore errors (file not found, permission denied) should surface as 404 or 500 in REST routes. ClaudeParseError should surface as 422. Never let raw `Error` objects reach the HTTP response body.
- **State lifecycle risks:** `rebuildIndex()` is called after every create/delete. At <100 articles this is synchronous and fast, but it is not atomic — a crash between `store.write` and `rebuildIndex()` leaves the index stale. Acceptable for PoC; document as a known limitation.
- **API surface parity:** The client's `api.ts` fetch wrapper must match the REST route shapes defined in Unit 4. Establish the response envelope shape (`{ data, error }` or flat object) early and use it consistently across all routes.
- **Unchanged invariants:** The `WikiStore` interface must remain minimal CRUD. Nothing in Phase 1 adds query methods to the interface — all filtering logic stays in WikiManager.

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Docker bind mount UID/GID mismatch causes permission errors on Linux | Set `user: "${UID}:${GID}"` in compose; require `UID` and `GID` in `.env.example` |
| `pdf-parse` / `mammoth` are Phase 3 deps but appear in engineering plan Day 1 layout | Do NOT add these packages in Phase 1 — their presence in the directory structure diagram is illustrative only |
| `extractJSON` greedy brace match fails on responses with two JSON objects | Acceptable — Claude returns one JSON object per structured prompt. Document as known limitation |
| `rebuildIndex` is not atomic | Document as known limitation for PoC; not a blocker |
| Integration test requires a live `ANTHROPIC_API_KEY` | Gate integration tests behind env var check; all unit tests run without a key |
| `claude-sonnet-4-6` model ID may differ from engineering plan's `claude-sonnet-4-20250514` string | Use `claude-sonnet-4-6` as decided; define as a single `MODEL` constant in `claude.ts` |

## Documentation / Operational Notes

- Add `.env.example` with `ANTHROPIC_API_KEY=`, `UID=1000`, `GID=1000`
- Add `.gitignore` entries for `.env`, `data/`, `node_modules/`, `dist/`
- `CLAUDE.md` already documents the stack and architecture — update it only if Phase 1 implementation diverges from what is written there

## Sources & References

- **Engineering plan:** `Regista_engineering_plan.md` (Days 1–4)
- **Project brief:** `Regista_claude_code_prompt.md`
- **Project conventions:** `CLAUDE.md`
- Anthropic SDK docs: `@anthropic-ai/sdk` messages API
- `gray-matter` npm package for frontmatter
- `zod` for schema validation

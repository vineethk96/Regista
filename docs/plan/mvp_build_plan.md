---
title: "feat: Regista MVP — Full 7-Week Build Plan"
type: feat
status: active
date: 2026-04-04
origin: docs/plan/base_mvp_req.md
---

# Regista MVP — Full 7-Week Build Plan

## Overview

Build the Regista MVP: a Tauri v2 desktop application (Rust backend + React/TypeScript frontend) that lets users ingest career data through four input methods, maintain a local markdown wiki of their professional history, and generate tailored resumes on demand via a two-step LLM chain.

The core loop is: **Ingest → Compile to Wiki → Generate from Wiki**.

All data is stored locally as `.md` files under `~/Regista/`. Users supply their own LLM API keys (BYOK). No cloud, no auth, no database.

## Problem Frame

Job applications require custom resumes. Most people either blast a generic resume or spend hours tailoring each one manually. Regista eliminates that friction by maintaining a structured professional wiki (auto-written by an LLM) and synthesizing a tailored resume from it whenever a job description is provided.

The differentiating insight: the user never writes the wiki. The LLM writes everything from raw career data the user provides. Every addition compounds because all prior history is available at generation time.

## Requirements Trace

- **R1** — Users can ingest a resume (PDF/DOCX) and have it compiled into wiki articles
- **R2** — Users can enter impact stories that are analyzed via STAR method and saved as wiki articles
- **R3** — Users can connect GitHub and import selected repos as project articles
- **R4** — Users can enter education details via a structured form
- **R5** — The app maintains a wiki: a browsable, editable set of markdown articles grouped by category (experience, stories, projects, education, skills)
- **R6** — Users can generate a tailored resume from the wiki given a job description
- **R7** — All LLM calls go through a unified provider abstraction; users supply their own API key
- **R8** — All data is stored locally as `.md` files in `~/Regista/`
- **R9** — The app runs as a native desktop app on macOS and Windows via Tauri v2

## Scope Boundaries

- No cover letter generation (post-MVP)
- No PDF export for resumes (post-MVP)
- No LinkedIn import (post-MVP)
- No cloud hosting, auth, or billing (post-MVP)
- No gap analysis visualization (post-MVP)
- No application tracking or analytics dashboard (post-MVP)
- No multiple resume templates — one default markdown template in MVP
- No Obsidian sync or third-party wiki integrations
- Only Anthropic and OpenAI LLM providers in MVP (Google and Ollama are designed for but not implemented)

## Context & Research

### Relevant Code and Patterns

- `docs/plan/base_mvp_req.md` — Full feature specs, data models, LLM prompts, sprint plan, and acceptance criteria. This is the canonical technical specification.
- `docs/project_summary.md` — Product context, user workflow, and future vision

### Institutional Learnings

- None on record yet (fresh repo). Learnings will accumulate from `docs/solutions/` as development proceeds.

### Key Architectural Patterns from Spec

- **Data model:** Every `.md` file has YAML frontmatter + markdown body. Types: `experience`, `story`, `project`, `education`, `skill`, `index`
- **LLM calls always return JSON** — prompts require `Return ONLY valid JSON` + explicit schemas. Validation via Zod on the frontend.
- **Slug-based file naming:** Article filenames are URL-safe slugs derived from article titles
- **Master index:** `wiki/index.md` is auto-rebuilt after every CRUD operation by scanning all `.md` frontmatter
- **Backlinks:** `[[wikilinks]]` in article bodies are resolved and reflected in referenced articles' `referenced_by` frontmatter field
- **Streaming for user-facing LLM output** (resume generation), non-streaming for background tasks (ingestion)

## Key Technical Decisions

- **Tauri v2 + Rust backend for file I/O:** File operations (read/write markdown, PDF extraction, raw file storage) live in Tauri commands. The React frontend never touches the filesystem directly. This provides OS-level file access while keeping the frontend clean.
- **React/TypeScript frontend for all UI:** Vite-based build, component tree organized by feature area (`Ingest/`, `Wiki/`, `Generate/`, `Settings/`). Follows the spec's project structure exactly.
- **Provider abstraction in frontend `src/lib/llm/`:** All LLM calls go through a single `LLMProvider` interface. No direct SDK imports outside `src/lib/llm/`. This isolates provider churn and makes BYOK seamless.
- **Local markdown as the database:** No SQLite, no JSON database. Wiki state lives entirely in `.md` files. The `WikiManager` utility reads/writes these files via Tauri commands. Simplicity and user-owned data are non-negotiable for MVP.
- **Wiki context assembly with relevance scoring for generation:** At scale the wiki may exceed LLM context limits. Before generation, articles are scored by keyword overlap against the JD analysis output, and only the highest-relevance subset is included. Always includes: all experience, all education, top 5 skill articles, top 3 stories. Projects truncated to summary-only when context is tight.
- **Zod for LLM response validation:** Every structured LLM response is validated against a Zod schema before being written to the wiki. On failure: retry with stricter prompt (up to 3 retries), then surface error to user with a fallback manual-entry path.
- **Secure credential storage via Tauri's keychain API:** GitHub PAT and LLM API keys are stored in the OS keychain, not in `config.json` or localStorage.

## Open Questions

### Resolved During Planning

- **Which LLM provider ships first?** Anthropic (Claude). OpenAI added in Sprint 7. (see origin: `docs/plan/base_mvp_req.md` §6)
- **How are wiki conflicts handled when a user manually edits a file and then re-ingests?** Re-ingestion is diff-based: the LLM is given both old wiki content and new input, asked to return only changed fields. Manual edits to unchanged sections are preserved. (see origin: §3.1)
- **Is streaming required at MVP launch or post-MVP polish?** Streaming resume generation ships in Sprint 7 as part of the polish pass. All other LLM calls are non-streaming at launch.
- **PDF extraction library?** `pdf-extract` (Rust crate) for PDF; `docx-rs` for DOCX. Manual paste is offered as a fallback if extraction is garbled. (see origin: §3.1)

### Deferred to Implementation

- Exact Zod schema shapes for each LLM response type — to be finalized when prompts are being written
- Whether `pdf-extract` handles all common PDF encodings or needs a fallback — determine during Sprint 3 implementation
- Token counting approach per provider for usage display — research provider SDK capabilities during Sprint 1
- Exact rate-limiting UX for GitHub API (progress indicator vs. blocking error) — decide during Sprint 5

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

**Core data flow across all features:**

```
User Action
    │
    ▼
React Frontend (form / file picker / text area)
    │  invoke Tauri command
    ▼
Tauri Rust Backend
    │  file I/O: read PDF, read .md files, write .md files
    ▼
Frontend: LLM Provider (src/lib/llm/)
    │  HTTP call to LLM API (Anthropic / OpenAI)
    ▼
LLM Response (JSON string)
    │  Zod validation → parsed object
    ▼
WikiManager (src/lib/wiki/)
    │  create / update .md articles, rebuild index, sync skills
    ▼
~/Regista/ filesystem
    │
    ▼
React UI re-renders with updated wiki state
```

**Resume generation two-step chain:**

```
Job Description Text
    │
    ▼
[Step 1] LLM: JD Analyst
    │  returns: { company, role, required_skills, preferred_skills, keywords, … }
    ▼
WikiManager.assembleContext(jdAnalysis)
    │  relevance-scored article subset
    ▼
[Step 2] LLM: Resume Writer
    │  streaming output
    ▼
Markdown resume → saved to ~/Regista/generated/resumes/
    │
    ▼
Resume Viewer (editable, copyable)
```

## Implementation Units

```
Unit 1 ──► Unit 2 ──► Unit 3 ──┬──► Unit 4 ──► Unit 5
                                 │
                                 ├──► Unit 6 ──► Unit 9
                                 │
                                 ├──► Unit 7 ──► Unit 9
                                 │
                                 └──► Unit 8 ──► Unit 9

Unit 10 (Polish) ──► all prior units must be complete
```

---

- [ ] **Unit 1: Project Scaffold & App Shell** *(Sprint 1, Week 1)*

**Goal:** Working Tauri v2 + React + Vite project with sidebar navigation, routing, and first-run filesystem setup.

**Requirements:** R9, R8

**Dependencies:** None

**Files:**
- Create: `src-tauri/src/main.rs`
- Create: `src-tauri/src/lib.rs`
- Create: `src-tauri/src/commands/fs.rs` — directory setup command
- Create: `src-tauri/Cargo.toml`
- Create: `src/App.tsx`
- Create: `src/main.tsx`
- Create: `src/components/Layout/Sidebar.tsx`
- Create: `src/components/Layout/Shell.tsx`
- Create: `vite.config.ts`
- Create: `package.json`
- Test: `src/components/Layout/Shell.test.tsx`

**Approach:**
- Scaffold with `create-tauri-app` (TypeScript + React template)
- Sidebar has four nav items: Ingest, Wiki, Generate, Settings — all routing to placeholder pages initially
- On app start, a Tauri command checks whether `~/Regista/` directory tree exists; if not, creates the full structure as defined in the spec
- Keep routing simple: React Router with `<Route>` per section

**Patterns to follow:**
- Tauri v2 command pattern: `#[tauri::command] async fn name() -> Result<T, String>`
- React Router v6 layout routes for the shell

**Test scenarios:**
- Happy path: app launches, sidebar renders all four nav items, clicking each navigates to the correct placeholder page
- Happy path: first run creates `~/Regista/wiki/experience/`, `wiki/stories/`, `wiki/projects/`, `wiki/education/`, `wiki/skills/`, `raw/`, `generated/resumes/` directories
- Happy path: second run skips directory creation when structure already exists
- Edge case: `~/Regista/` exists but some subdirectories are missing — creates only the missing ones

**Verification:**
- App launches without errors
- All four sidebar routes are reachable
- `~/Regista/` directory structure is created on first run and is idempotent

---

- [ ] **Unit 2: Settings Page & LLM Provider Abstraction** *(Sprint 1, Week 1)*

**Goal:** Settings UI for API key entry and provider selection. Working `LLMProvider` interface with a complete Anthropic implementation. Secure credential storage via Tauri keychain.

**Requirements:** R7

**Dependencies:** Unit 1

**Files:**
- Create: `src/components/Settings/SettingsPage.tsx`
- Create: `src/lib/llm/provider.ts` — `LLMProvider` interface, `ChatParams`, `Message`
- Create: `src/lib/llm/anthropic.ts`
- Create: `src/lib/llm/factory.ts` — `createProvider(config)`
- Create: `src/lib/prompts/` (directory; prompt template files added per-feature)
- Create: `src-tauri/src/commands/keychain.rs`
- Test: `src/lib/llm/anthropic.test.ts`
- Test: `src/components/Settings/SettingsPage.test.tsx`

**Approach:**
- `LLMProvider` interface: `chat(params): AsyncGenerator<string>` (streaming) and `complete(params): Promise<string>` (non-streaming)
- Settings page: provider dropdown (Anthropic selected; OpenAI, Google, Ollama listed but disabled with "coming soon"), API key text input (masked), save button
- On save: API key stored in OS keychain via Tauri keychain command; provider choice stored in `~/Regista/config.json`
- Anthropic implementation wraps the Anthropic SDK; retry logic (3 attempts, exponential backoff) is baked into the base class
- Token counting: capture `usage` from Anthropic response, expose via a `lastUsage()` method on the provider

**Patterns to follow:**
- Interface/factory pattern from `docs/plan/base_mvp_req.md` §4

**Test scenarios:**
- Happy path: entering an Anthropic API key, selecting Anthropic, saving — key appears in keychain, config.json updated
- Happy path: `AnthropicProvider.complete()` returns a string response for a simple prompt
- Edge case: empty API key blocked at form validation — save button disabled
- Error path: invalid API key returns a typed `AuthError`, surfaced to user as "Invalid API key"
- Error path: network failure triggers 3 retries with exponential backoff, then surfaces `NetworkError`
- Integration: `createProvider({ provider: 'anthropic', apiKey })` returns an `AnthropicProvider` instance

**Verification:**
- API key stored securely (not in localStorage or config.json plaintext)
- `AnthropicProvider.complete()` successfully returns a parsed response
- Settings UI shows masked key after save

---

- [ ] **Unit 3: Wiki Manager & File System Utilities** *(Sprint 1, Week 1)*

**Goal:** Core `WikiManager` utilities for reading, writing, listing, and indexing wiki articles. Slug generation, frontmatter parsing, backlink management, and index rebuild all live here.

**Requirements:** R5, R8

**Dependencies:** Unit 1

**Files:**
- Create: `src/lib/wiki/manager.ts` — `WikiManager` class
- Create: `src/lib/wiki/slugify.ts`
- Create: `src/lib/wiki/frontmatter.ts` — parse/serialize YAML frontmatter
- Create: `src/lib/wiki/types.ts` — `WikiArticle`, `ArticleData`, `IndexArticle` types
- Create: `src-tauri/src/commands/wiki.rs` — Tauri commands: `read_article`, `write_article`, `list_articles`, `delete_article`
- Test: `src/lib/wiki/manager.test.ts`
- Test: `src/lib/wiki/slugify.test.ts`

**Approach:**
- All file I/O goes through Tauri commands; `WikiManager` is a TypeScript class that composes them
- Frontmatter parsing: split on `---` delimiters, parse YAML block, return `{ frontmatter, body }`
- Slug generation: lowercase, replace spaces/special chars with `-`, deduplicate `-`
- `rebuildIndex()`: scan all `.md` files in `wiki/`, extract frontmatter, write new `wiki/index.md` in the canonical format from the spec
- `syncSkills(skills[], sourceArticle)`: for each skill, upsert a skill article; increment `mentioned_in` count; add backlink to source in `where_used`
- Backlink writes are synchronous and happen inside `createArticle` / `updateArticle`

**Patterns to follow:**
- `WikiManager` interface from `docs/plan/base_mvp_req.md` §5

**Test scenarios:**
- Happy path: `createArticle('experience', data)` writes a properly-formatted `.md` file with YAML frontmatter and markdown body
- Happy path: `listArticles('experience')` returns all articles in `wiki/experience/`
- Happy path: `rebuildIndex()` produces a valid `index.md` reflecting current article set
- Happy path: `slugify('Senior Software Engineer at Acme Corp')` → `'senior-software-engineer-at-acme-corp'`
- Edge case: article with duplicate slug appends `-2`, `-3`, etc.
- Edge case: `listArticles()` with empty directory returns `[]`
- Edge case: malformed frontmatter logs a parse warning and returns article with empty metadata rather than throwing
- Integration: creating an article with `[[wikilink]]` in body adds the source slug to the referenced article's `referenced_by` frontmatter

**Verification:**
- Articles round-trip cleanly: write then read returns identical content
- Index stays consistent after create, update, and delete operations

---

- [ ] **Unit 4: Education Ingestion** *(Sprint 2, Week 2)*

**Goal:** Structured form for entering education entries. Direct save to `wiki/education/` (no LLM for basic fields). Optional LLM enrichment for free-form accomplishments text.

**Requirements:** R4, R5

**Dependencies:** Unit 2, Unit 3

**Files:**
- Create: `src/components/Ingest/EducationForm.tsx`
- Create: `src/lib/prompts/education.ts` — accomplishments enrichment prompt
- Test: `src/components/Ingest/EducationForm.test.tsx`

**Approach:**
- Form fields: institution (required), degree type dropdown, field of study (required), start year (required), end year (required or "Present"), GPA (optional), accomplishments (optional textarea)
- On submit with no accomplishments: write article directly via `WikiManager.createArticle()`
- On submit with accomplishments text: call `LLMProvider.complete()` with the accomplishments prompt to extract bullets and skills, then write article with enriched content
- Edit and delete: wire through `WikiManager.updateArticle()` / `WikiManager.deleteArticle()`
- Multiple entries are fully supported (each saves its own `.md`)

**Patterns to follow:**
- Form spec from `docs/plan/base_mvp_req.md` §3.4
- Education article frontmatter schema from §2

**Test scenarios:**
- Happy path: submitting required fields only creates a valid education article in `wiki/education/`
- Happy path: accomplishments text triggers LLM enrichment and the article includes extracted bullets
- Happy path: editing an existing entry updates the article and rebuilds the index
- Happy path: deleting an entry removes the file and rebuilds the index
- Edge case: "Present" selected for end year is stored as `null` or the string `"present"` consistently (decide at implementation)
- Edge case: missing required fields — form shows inline validation errors, no API call made
- Error path: LLM call fails during accomplishments enrichment — offer "Save without enrichment" fallback

**Verification:**
- Education article appears in the wiki list after save
- Article frontmatter matches the schema from the spec

---

- [ ] **Unit 5: Wiki List View & Article Viewer** *(Sprint 2, Week 2)*

**Goal:** Browse the full wiki grouped by category. Expand an article to read it. Edit mode for inline content editing. Delete with confirmation.

**Requirements:** R5

**Dependencies:** Unit 3, Unit 4 (education entries provide initial content to view)

**Files:**
- Create: `src/components/Wiki/WikiPage.tsx`
- Create: `src/components/Wiki/ArticleList.tsx`
- Create: `src/components/Wiki/ArticleViewer.tsx`
- Create: `src/components/Wiki/ArticleEditor.tsx`
- Test: `src/components/Wiki/ArticleList.test.tsx`
- Test: `src/components/Wiki/ArticleViewer.test.tsx`

**Approach:**
- `WikiPage` renders grouped categories: Experience, Stories, Projects, Education, Skills
- Each article shows title, type badge, and a summary line from frontmatter
- Click to expand: renders markdown body + frontmatter display (role, company, dates, skills tags)
- Edit mode: textarea over the markdown body + editable frontmatter fields; save via `WikiManager.updateArticle()`
- Delete: confirmation dialog, then `WikiManager.deleteArticle()`
- Markdown rendering: use `react-markdown` with a clean stylesheet
- `[[wikilinks]]` rendered as clickable links that navigate to the referenced article within the viewer

**Patterns to follow:**
- Article data model schemas from `docs/plan/base_mvp_req.md` §2

**Test scenarios:**
- Happy path: wiki page renders all categories with correct article counts
- Happy path: clicking an article expands the viewer showing frontmatter and body
- Happy path: entering edit mode, modifying content, saving — persisted to disk and viewer reflects changes
- Happy path: delete with confirmation removes article from list
- Edge case: empty category shows a "No entries yet" placeholder with a CTA to the relevant ingest form
- Edge case: `[[wikilink]]` referencing a non-existent article renders as plain text (no broken link)

**Verification:**
- Education articles created in Unit 4 are visible and editable in this view
- Edit-save-view round trip preserves all content

---

- [ ] **Unit 6: Resume Ingestion** *(Sprint 3, Week 3)*

**Goal:** Upload PDF or DOCX resume, extract text via Tauri, send to LLM for structured parsing, create experience + education + skill wiki articles from the output.

**Requirements:** R1, R5

**Dependencies:** Unit 2, Unit 3, Unit 5

**Files:**
- Create: `src/components/Ingest/ResumeUpload.tsx`
- Create: `src/lib/prompts/resume.ts` — parsing prompt + re-ingestion diff prompt
- Create: `src-tauri/src/commands/parse_resume.rs` — PDF/DOCX text extraction
- Modify: `src-tauri/Cargo.toml` — add `pdf-extract`, `docx-rs` dependencies
- Test: `src/components/Ingest/ResumeUpload.test.tsx`
- Test: `src-tauri/src/commands/parse_resume_test.rs`

**Approach:**
- File picker via Tauri dialog API; accepted types: `.pdf`, `.docx`
- Raw file copied to `~/Regista/raw/` immediately on selection
- Tauri command extracts text: `pdf-extract` for PDF, `docx-rs` for DOCX; returns plain text
- If extraction produces garbled text (detect via heuristic: <10 words or >50% non-ASCII), offer a "Paste text manually" fallback
- LLM prompt from spec §3.1 extracts structured JSON; validated via Zod schema
- `WikiManager` creates one experience article per role, one education article per entry, skill articles for all extracted skills
- Re-ingestion: if articles exist from a prior upload, the LLM is given old wiki + new text and returns a diff; only affected articles are updated, preserving manual edits

**Patterns to follow:**
- Resume parsing prompt schema from `docs/plan/base_mvp_req.md` §3.1
- Zod validation pattern established in Unit 2

**Test scenarios:**
- Happy path: uploading a well-formed PDF creates experience, education, and skill articles matching the resume content
- Happy path: re-uploading a revised resume updates only the changed role and preserves unchanged articles
- Edge case: DOCX file with complex formatting still produces usable extracted text (or gracefully falls back)
- Edge case: resume with no explicitly listed skills still creates skill articles from technologies mentioned in role descriptions
- Error path: garbled extraction triggers manual paste fallback flow
- Error path: LLM returns malformed JSON → 3 retries → error modal with manual entry CTA
- Integration: skills extracted from resume appear in `wiki/skills/` with correct `mentioned_in` counts and backlinks

**Verification:**
- After upload, wiki list shows new experience articles for each role
- Skill articles are auto-created and linked back to the experience articles

---

- [ ] **Unit 7: Story Ingestion** *(Sprint 4, Week 4)*

**Goal:** Free-form text input for impact stories. LLM performs STAR analysis. Creates story wiki article with cross-references to matching experience entries. Edit flow re-analyzes on re-save.

**Requirements:** R2, R5

**Dependencies:** Unit 2, Unit 3, Unit 5

**Files:**
- Create: `src/components/Ingest/StoryInput.tsx`
- Create: `src/lib/prompts/story.ts`
- Test: `src/components/Ingest/StoryInput.test.tsx`

**Approach:**
- Single large textarea with helpful placeholder text from the spec
- On submit: `LLMProvider.complete()` with story analysis prompt; validate via Zod
- `WikiManager.createArticle('stories', parsedStory)` writes the article
- Cross-reference logic: if `company` in the story output matches a company in any experience article, add a `[[wikilink]]` in each direction
- Skill sync: all skills in the story's `skills[]` are upserted via `WikiManager.syncSkills()`
- Edit: "Edit original" button re-opens the textarea with original text; on save triggers full re-analysis; or "Edit fields" allows direct frontmatter/body editing without re-analysis

**Patterns to follow:**
- Story article schema and prompt from `docs/plan/base_mvp_req.md` §3.2

**Test scenarios:**
- Happy path: submitting a story creates a well-structured STAR article with title, situation, action, result, skills
- Happy path: story mentioning "Acme Corp" (existing in wiki) gets bidirectional wikilinks to the Acme experience article
- Happy path: editing the original text and re-saving replaces the article with freshly-analyzed content
- Edge case: story with no quantified result still creates article; `quantified_impact` is `null`
- Edge case: company in story doesn't match any existing experience — no cross-reference added, no error
- Error path: LLM fails after 3 retries — story text preserved in textarea, user shown retry option

**Verification:**
- Story article visible in wiki under Stories category
- Skills from the story appear in `wiki/skills/` with correct backlinks
- Bidirectional cross-references work when company matches

---

- [ ] **Unit 8: GitHub Projects Ingestion** *(Sprint 5, Week 5)*

**Goal:** GitHub PAT storage. Fetch and display user's repos. Multi-select for import. Per-repo fetch (languages, commit count, README). LLM summarizes each into a project article. Refresh/re-sync for changed repos.

**Requirements:** R3, R5

**Dependencies:** Unit 2, Unit 3, Unit 5

**Files:**
- Create: `src/components/Ingest/GitHubImport.tsx`
- Create: `src/lib/github/client.ts` — GitHub API wrapper
- Create: `src/lib/prompts/github.ts`
- Modify: `src/components/Settings/SettingsPage.tsx` — add GitHub PAT field
- Test: `src/lib/github/client.test.ts`
- Test: `src/components/Ingest/GitHubImport.test.tsx`

**Approach:**
- GitHub PAT stored in OS keychain (same pattern as LLM API key from Unit 2)
- `GitHubClient`: wraps the five API calls from the spec (list repos, languages, contributors, README); handles pagination and rate limit headers
- Rate limit guard: check `X-RateLimit-Remaining` before each batch; if <50 remaining, pause and show a countdown to the user
- Repo selection UI: list with name, description, stars, last updated; checkbox per repo; "Import selected" button
- Per selected repo: fetch languages + contributor stats + README in parallel; pass to LLM with the project summarization prompt
- `WikiManager.createArticle('projects', summary)` per repo
- Re-sync: compare stored `last_updated` against API response; only re-fetch repos where timestamp differs; LLM re-summarizes, preserving manual edits to unchanged fields

**Patterns to follow:**
- GitHub API call sequence and LLM prompt from `docs/plan/base_mvp_req.md` §3.3

**Test scenarios:**
- Happy path: connecting a valid PAT fetches the repo list and displays it correctly
- Happy path: selecting 3 repos and importing creates 3 project articles with LLM-generated summaries
- Happy path: clicking Refresh after updating a repo re-fetches only that repo and updates the article
- Edge case: repo with no README — skip README field in prompt, article still created
- Edge case: repo where user has 0 commits — `commit_count: 0` in the article, no error
- Error path: invalid PAT returns a clear "Authentication failed" error with link to settings
- Error path: rate limit exceeded — user sees remaining time and a clear message, no silent failure
- Integration: languages detected from GitHub repos appear as skill articles with the project as backlink

**Verification:**
- Project articles visible in wiki under Projects category
- Skills from GitHub repos sync to `wiki/skills/`
- Re-sync correctly identifies changed vs. unchanged repos

---

- [ ] **Unit 9: Resume Generation** *(Sprint 6, Week 6)*

**Goal:** Job description input. Two-step LLM chain (JD analysis → resume generation). Context assembly with relevance scoring. Resume viewer with edit, save, copy, and history.

**Requirements:** R6, R5

**Dependencies:** Unit 2, Unit 3, Units 4–8 (wiki content needed for meaningful generation)

**Files:**
- Create: `src/components/Generate/GeneratePage.tsx`
- Create: `src/components/Generate/JDInput.tsx`
- Create: `src/components/Generate/ResumeViewer.tsx`
- Create: `src/components/Generate/ResumeHistory.tsx`
- Create: `src/lib/prompts/jd-analysis.ts`
- Create: `src/lib/prompts/resume-generation.ts`
- Modify: `src/lib/wiki/manager.ts` — add `assembleContext(jdAnalysis?)` method
- Test: `src/components/Generate/GeneratePage.test.tsx`
- Test: `src/lib/wiki/manager.test.ts` (add context assembly tests)

**Approach:**
- Step 1: paste JD text → `LLMProvider.complete()` with JD analysis prompt → Zod-validated `JDAnalysis` object
- Context assembly: score each wiki article by overlap with `required_skills` + `preferred_skills` + `keywords`; apply the inclusion rules from the spec (all experience, all education, top 5 skills, top 3 stories, project summaries if space allows)
- Step 2: `LLMProvider.complete()` with assembled context + JD analysis → tailored resume markdown
- Streaming added in Unit 10 (polish); in this unit, non-streaming complete() is fine
- Resume viewer: `react-markdown` renderer; "Edit" button toggles to a textarea; "Copy" copies markdown to clipboard
- Save: written to `~/Regista/generated/resumes/YYYY-MM-DD-{company-slug}.md` with metadata frontmatter (which JD, date, company, role)
- History: list of past generated resumes loaded from `generated/resumes/`; click to view or re-edit

**Patterns to follow:**
- Two-step LLM chain, prompts, and context assembly strategy from `docs/plan/base_mvp_req.md` §3.5

**Test scenarios:**
- Happy path: pasting a JD and generating produces a valid markdown resume that references experience from the wiki
- Happy path: generated resume is saved to `generated/resumes/` and appears in history
- Happy path: editing a generated resume in-app and saving persists the changes
- Happy path: copy-to-clipboard puts the markdown on the clipboard
- Edge case: empty wiki (no articles ingested yet) — generation blocked with a helpful message directing user to ingest first
- Edge case: wiki content exceeds context limit — relevance scoring selects the correct subset; generation still succeeds
- Edge case: JD in a domain the user has no experience in — resume still generates without fabricating experience; irrelevant sections omitted
- Error path: Step 1 LLM call fails — error surfaces before Step 2 is attempted
- Error path: Step 2 LLM call fails — user shown error with option to retry

**Verification:**
- Generated resume is visible in the viewer and in history
- Resume content reflects wiki articles, not hallucinated data
- Context assembly correctly filters when wiki is large

---

- [ ] **Unit 10: Polish, Streaming, Second Provider & Onboarding** *(Sprint 7, Week 7)*

**Goal:** OpenAI provider implementation. Streaming output for resume generation. Error states and retry UI across all LLM calls. Loading skeletons. Backlink rendering. First-run onboarding flow. Bug fixes.

**Requirements:** R7, R9

**Dependencies:** All prior units complete

**Files:**
- Create: `src/lib/llm/openai.ts`
- Modify: `src/lib/llm/factory.ts` — enable OpenAI in the provider factory
- Modify: `src/components/Settings/SettingsPage.tsx` — enable OpenAI option
- Modify: `src/components/Generate/GeneratePage.tsx` — replace `complete()` with `chat()` for streaming
- Create: `src/components/Onboarding/OnboardingFlow.tsx`
- Modify: `src/components/Wiki/ArticleViewer.tsx` — clickable `[[wikilinks]]`

**Approach:**
- `OpenAIProvider`: same interface as `AnthropicProvider`; streaming via `chat()` returns an `AsyncGenerator<string>`
- Resume generation updated to consume the async generator: tokens appended to the viewer in real time
- Error states: every LLM-backed action that currently fails silently gets a user-visible error modal with a "Retry" button and a "Cancel" option
- Loading skeletons: all list views show skeleton cards during async loads
- Onboarding: first-run flow (triggered by empty wiki on first launch): steps guide user to (1) add API key in Settings, (2) choose an ingestion method, (3) generate their first resume. Dismissable and re-openable from Settings
- `[[wikilink]]` rendering: in `ArticleViewer`, detect `[[slug]]` patterns and render as clickable links that call `WikiManager.getArticle(slug)` and open it in the viewer

**Test scenarios:**
- Happy path: switching provider to OpenAI in Settings, generating a resume — succeeds with the same flow
- Happy path: resume generation shows tokens streaming into the viewer in real-time
- Happy path: first-run onboarding displays on empty wiki and guides through setup steps
- Happy path: `[[wikilink]]` in article body is clickable and opens the correct article
- Error path: any LLM call failure shows retry/cancel modal — user can retry and succeed
- Edge case: mid-stream generation failure — partial output shown, error modal appears, user can retry from scratch

**Verification:**
- OpenAI provider passes the same prompt/response contract as Anthropic
- Resume generation page shows streaming output
- Onboarding only appears on first run (or when triggered from Settings)

---

## System-Wide Impact

- **Interaction graph:** `WikiManager` is the central write path. Every ingest feature (Units 4–8) writes through it. `rebuildIndex()` runs after every write — this is synchronous and fast at MVP scale (<100 articles) but will need to become async if article count grows significantly.
- **Error propagation:** LLM errors propagate from the provider layer to the calling component. All errors are typed (`AuthError`, `NetworkError`, `ValidationError`, `RateLimitError`). The component layer decides whether to show a modal, a toast, or an inline error. No raw exceptions bubble to the user.
- **State lifecycle risks:** `rebuildIndex()` and `syncSkills()` must be atomic with the article write they accompany. If the app crashes between article write and index rebuild, the index will be stale. Mitigation: always rebuild index on app launch from the filesystem state (ground truth), not from cached state.
- **API surface parity:** The `LLMProvider` interface must be fully implemented by all providers. OpenAI `chat()` streaming semantics differ from Anthropic's — the adapter must normalize these to the same `AsyncGenerator<string>` contract.
- **Integration coverage:** Cross-references (Unit 7) and skill sync (Units 3, 6, 7, 8) involve reads and writes across multiple articles in one operation. These need integration tests that exercise the full write path, not just mock `WikiManager`.
- **Unchanged invariants:** `~/Regista/` directory structure is established in Unit 1 and is never modified by later units. Article slug uniqueness is enforced by `WikiManager.slugify()` with deduplication — no later unit bypasses this.

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| `pdf-extract` can't parse all PDF encodings (scanned PDFs, non-standard encodings) | Offer "Paste text manually" fallback in Unit 6 UI. Log extraction failures for diagnostics. |
| LLM returns malformed JSON despite explicit schema instructions | Zod validation on every LLM response. On failure: retry up to 3x with a stricter prompt variant. After 3 failures: surface typed `ValidationError` with a manual entry fallback path. |
| Wiki grows beyond LLM context window before relevance scoring is complete | Context assembly (Unit 9) implements relevance scoring from day one. Inclusion rules from the spec are the safety valve. Test with 50+ articles. |
| GitHub API rate limit (5000 req/hr with PAT) exhausted during large imports | Rate limit header check before each request batch. Pause with countdown UI. Cache repo metadata locally. |
| Tauri v2 API differences from v1 (breaking changes) | Build against Tauri v2 from day one. Reference Tauri v2 migration guide for keychain and file dialog APIs. |
| OpenAI streaming response format differs from Anthropic's | Normalize in the `OpenAIProvider` adapter to the same `AsyncGenerator<string>` contract. Unit test streaming output specifically. |
| User manually edits a wiki `.md` file and breaks YAML frontmatter | Validate frontmatter on every `getArticle()` read. On parse failure: log warning and return article with empty frontmatter rather than throwing. Optionally offer LLM-assisted frontmatter repair. |

## Documentation / Operational Notes

- `CLAUDE.md` should be updated after Unit 1 scaffold is complete with: build command (`npm run tauri dev`), test command, and the `~/Regista/` data directory path.
- Prompts in `src/lib/prompts/` should be treated as first-class code: versioned, tested for output contract (Zod schemas), and reviewed when provider behavior changes.
- The `~/Regista/raw/` directory stores original uploaded files and should never be automatically deleted. Users may want to re-ingest from originals.
- No secrets should be committed; `config.json` stores non-sensitive preferences only (provider choice, theme). API keys live in OS keychain only.

## Sources & References

- **Origin document:** [docs/plan/base_mvp_req.md](docs/plan/base_mvp_req.md)
- **Project context:** [docs/project_summary.md](docs/project_summary.md)
- External: Tauri v2 docs — https://v2.tauri.app
- External: Anthropic API docs — https://docs.anthropic.com

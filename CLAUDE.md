# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What Regista Is

A web app "second brain" for job seekers. Users feed career data (resumes, accomplishments, education) once; the system compiles it into a wiki of `.md` files. When a job description is pasted, Claude reads the entire wiki and streams a tailored resume to the UI in real time.

**The architectural core:** All career data lives as `.md` files with YAML frontmatter on the filesystem — not in a database. The LLM reads these files directly as context. There is no query layer, no ORM, no serialization. This is intentional and permanent for the PoC.

## Stack

- **API:** Node 20 + Express + TypeScript — runs at `localhost:3001`
- **Client:** React + Vite + TypeScript — runs at `localhost:5173`
- **LLM:** `@anthropic-ai/sdk`, model `claude-sonnet-4-20250514`, key from `ANTHROPIC_API_KEY` env var
- **Storage:** Filesystem at `/data/Regista/` (Docker named volume or bind mount to `./data/Regista/` in dev)
- **Frontmatter:** `gray-matter` npm package for YAML frontmatter parsing/serializing
- **Schema validation:** `zod` for all Claude JSON responses
- **No database.** No MongoDB, SQLite, Postgres — ever.

## Development Commands

```bash
# Start both services with hot reload
docker compose up

# Start only one service
docker compose up api
docker compose up client

# Rebuild after Dockerfile/package.json changes
docker compose up --build

# View wiki data files (when using bind mount)
ls ./data/Regista/wiki/

# Copy files from named volume for inspection
docker cp regista_api_1:/data/Regista ./data-dump/
```

The `.env` file at the repo root must contain:
```
ANTHROPIC_API_KEY=sk-ant-...
UID=1000
GID=1000
```

## Project Structure

```
api/src/
├── index.ts              # Express app, middleware, route mounting
├── routes/
│   ├── ingest.ts         # POST /api/ingest/resume, /api/ingest/story, /api/ingest/education, /api/ingest/job
│   ├── articles.ts       # GET/PUT/DELETE /api/articles
│   └── generate.ts       # POST /api/generate/analyze-jd, SSE /api/generate/resume
├── services/
│   ├── claude.ts         # ClaudeService: parse(), stream(), parseWithRetry()
│   ├── wikiStore.ts      # WikiStore interface + LocalWikiStore (fs-based)
│   └── wikiManager.ts    # createArticle(), listByCategory(), rebuildIndex()
├── prompts/              # One file per LLM prompt; each exports a function returning {system, user}
│   ├── resumeParser.ts
│   ├── storyAnalyzer.ts
│   ├── jdAnalyzer.ts
│   └── resumeWriter.ts
├── schemas/              # Zod schemas for Claude JSON output
│   ├── resumeSchema.ts
│   ├── storySchema.ts
│   └── jdSchema.ts
└── utils/
    ├── frontmatter.ts    # gray-matter parse/serialize wrappers
    ├── slugify.ts        # title → filename slug
    └── jsonExtractor.ts  # Extract JSON from Claude responses (3 strategies)

client/src/
├── App.tsx               # Router + layout
├── pages/
│   ├── WikiPage.tsx      # Article list + detail view
│   ├── IngestPage.tsx    # Resume upload, story input, education form, job form
│   ├── GeneratePage.tsx  # JD input + streaming resume output
│   └── SettingsPage.tsx
├── components/
│   └── StreamingText.tsx # SSE consumer — this is the "wow" moment of the demo
├── hooks/
│   ├── useArticles.ts
│   └── useStream.ts      # SSE hook
└── lib/
    └── api.ts            # Fetch wrapper
```

## Wiki Data Model

```
/data/Regista/
├── raw/                  # Original uploaded files (PDF, DOCX)
├── wiki/
│   ├── index.md          # Master index — one line per article; LLM reads this first
│   ├── experience/       # One .md per job role
│   ├── stories/          # One .md per STAR accomplishment story
│   ├── education/        # One .md per degree/institution
│   └── projects/
└── generated/
    ├── resumes/          # Saved generated resumes
    └── analysis/         # Saved JD analyses
```

Every `.md` file has YAML frontmatter (type, title, skills[], dates, source, timestamps) and a human/LLM-readable markdown body.

The `wiki/index.md` is critical — it's the LLM's entry point into the wiki. Keep it concise: one line per article with title, company, and dates. It rebuilds automatically after every create/delete operation.

## Key Architectural Patterns

### WikiStore Interface
All file I/O goes through `WikiStore`: `read()`, `write()`, `delete()`, `list()`, `exists()`. The PoC uses `LocalWikiStore` (Node `fs`). This interface exists so a future cloud version can swap in `S3WikiStore` with zero application code changes. Do not add `search()` or `findBySkill()` to this interface — those belong in `WikiManager`.

### Claude JSON Extraction
Claude responses go through a 3-strategy extractor before Zod validation:
1. Parse the full response as JSON
2. Find JSON inside ` ```json ``` ` fences
3. Find the first `{ ... }` block via regex

On Zod failure, retry once with an appended instruction: `"Return ONLY a JSON object with no other text."` On second failure, log the raw response and return an error to the user.

Make Zod schemas loose: use `.optional()` liberally and `.default([])` for arrays. Real resumes are wildly inconsistent.

### SSE Streaming
Resume generation streams via Server-Sent Events. The `ClaudeService.stream()` method is an async generator. The Express route pipes chunks to the SSE connection. `StreamingText.tsx` consumes via `useStream` hook. This is the primary demo moment — word-by-word resume generation is the core UX.

### Prompts Are Code
Every LLM prompt lives in `src/prompts/` as a TypeScript file that exports a function accepting variables and returning `{ system: string; user: string }`. Never inline prompts in route handlers.

## Build Phases (Current Status)

The PoC is built in 7 phases. **Start at Phase 1 and stop after each phase for verification.**

| Phase | Scope | Key checkpoint |
|-------|-------|----------------|
| 1 | Docker + WikiStore + ClaudeService | `docker compose up` boots; API creates/reads .md files; Claude returns validated JSON |
| 2 | Education form + wiki list view | Full stack round-trip without LLM |
| 3 | Resume PDF/DOCX upload + parsing | Articles created from real resume |
| 4 | Story ingestion + STAR analysis | Stories stored and editable |
| 5 | Manual job entry + AI enhance | Jobs alongside resume-imported roles |
| 6 | Resume generation + SSE streaming | Tailored resume streams from real JD |
| 7 | Polish + error handling + prod build | Clean demo from cold start |

See `Regista_engineering_plan.md` for the complete day-by-day build plan, all prompt templates, and detailed implementation patterns.

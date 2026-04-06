# Regista — Claude Code Development Prompt

You are building a proof of concept for **Regista**, a web application that acts as a professional "second brain" for job seekers.

## What this project does

Regista builds a living knowledge base (a "wiki") from a user's career history — their work experience, impact stories, education, and accomplishments — and uses that knowledge base to generate tailored resumes on demand for any job they want to apply to.

The core insight: instead of maintaining a static resume and manually tailoring it for every application, users feed their career data into the system once (and update it over time). An LLM compiles this raw data into structured markdown articles — one per job, one per story, one per education entry. When the user pastes a job description, the LLM reads the entire wiki, analyzes the job requirements, and generates a resume that prioritizes the most relevant experience and mirrors the job posting's language for ATS optimization.

The key architectural principle is that the wiki is stored as plain `.md` files on the filesystem, not in a database. The LLM reads these files directly as context — there is no query layer, no ORM, no serialization. The files ARE the knowledge representation. This is inspired by Andrej Karpathy's pattern of using LLMs to compile and maintain personal knowledge bases from raw research data.

## What the PoC needs to prove

This proof of concept validates one question: **can an LLM-compiled wiki of career data produce meaningfully better tailored resumes than a generic resume?**

The PoC is a web application (not a desktop app — we're using the MERN stack minus MongoDB) running in Docker. There is no database. The Express API reads and writes `.md` files through a `WikiStore` interface. A single user operates it locally with their own Claude API key provided via `.env`.

The PoC must support these flows:

1. **Resume ingestion** — Upload a PDF or DOCX resume. The system extracts text, sends it to Claude for structured parsing, and creates wiki articles for each role and education entry. If text extraction fails, fall back to a paste-text textarea.

2. **Story ingestion** — User writes a free-form narrative about a professional accomplishment. Claude analyzes it using the STAR method (Situation, Task, Action, Result), extracts quantified impact and skills, and creates a story article. Users can re-analyze or directly edit the parsed fields.

3. **Education entry** — Structured form (institution, degree, field, years, GPA, accomplishments). Saves directly as a `.md` article with no LLM needed.

4. **Manual job entry** — Structured form for adding work experience (role, company, dates, summary, accomplishments, skills). Saves directly as `.md`. Optional "Enhance with AI" button to polish bullet points.

5. **Article management** — Browse all wiki articles in a list grouped by category. Expand to view rendered markdown. Edit any article's fields or content. Delete with confirmation.

6. **Resume generation** — Paste a job description. Step 1: Claude analyzes the JD and extracts requirements, skills, and keywords. Step 2: The system assembles the wiki content as context, and Claude generates a tailored markdown resume that prioritizes relevant experience and mirrors JD language. The resume streams to the UI in real time via SSE. User can edit the result and save it. Previously generated resumes are accessible in a history view.

## Technical constraints

- **Stack:** Node 20 + Express + TypeScript (API), React + Vite + TypeScript (client), Docker Compose (2 services, no database)
- **Storage:** Local filesystem. All wiki data lives as `.md` files with YAML frontmatter in a directory mounted as a Docker volume at `/data/Regista/`
- **LLM:** Claude API via `@anthropic-ai/sdk`. Model: `claude-sonnet-4-20250514`. API key from `ANTHROPIC_API_KEY` in `.env`
- **No database.** No MongoDB, no SQLite, no Postgres. The filesystem is the data layer.
- **WikiStore interface:** All file I/O goes through a `WikiStore` TypeScript interface (`read`, `write`, `delete`, `list`, `exists`). The PoC implements `LocalWikiStore` using Node's `fs` module. This interface exists so a future cloud version can swap in `S3WikiStore` with zero application code changes.
- **Frontmatter:** Every `.md` file uses YAML frontmatter (via `gray-matter` npm package) for structured metadata (type, title, skills, dates, source, timestamps). The markdown body contains the human/LLM-readable content.
- **No skill articles, no backlinks, no in-memory cache.** Skills are tags in article frontmatter. The LLM finds connections by reading article content. Disk reads are fast enough at <100 articles.

## Engineering plan

Read the file `Regista_engineering_plan.md` in this project directory. It contains the complete engineering development plan written by the engineering lead, including:

- Project structure (API and client directory layout)
- Wiki directory structure and article data model with example `.md` files
- WikiStore interface specification
- Claude service implementation with JSON extraction and retry logic
- Zod schemas for validating Claude responses
- All LLM prompt templates (resume parser, story analyzer, JD analyzer, resume writer)
- WikiManager service for article CRUD and index rebuilding
- SSE streaming implementation for resume generation
- Detailed day-by-day build plan across 4 phases (21 days)

**Use that plan as your primary reference for implementation details, prompt templates, code patterns, and architecture decisions.**

## How to approach building this

Plan the development in incremental phases, where each phase produces a testable, working state. After each phase, I should be able to run the application and verify specific functionality works before moving on. Do NOT try to build everything all at once. Build one phase at a time, and stop. I will request when to move on.

Follow this phasing:

### Phase 1: Infrastructure
Get Docker Compose running with Express and React. Implement the WikiStore interface and LocalWikiStore. Build the directory scaffold that auto-creates on startup. Wire up the Claude service with JSON extraction and Zod validation. Verify by creating and reading `.md` files through the API.

**Test checkpoint:** `docker compose up` boots cleanly. API can create, read, list, and delete `.md` files. Claude service can call the API and return validated JSON.

### Phase 2: First ingestion path (Education)
Build the education form and the wiki list view. This is the simplest path — no LLM, no file upload — and validates the entire stack end-to-end: React form → API → WikiStore → filesystem → read back in UI.

**Test checkpoint:** Fill out education form, submit, see article in wiki list, click to view rendered markdown, edit the article, delete it. Index.md rebuilds after each operation.

### Phase 3: Resume ingestion
Add file upload (multer), PDF/DOCX text extraction, and the resume parsing LLM prompt. Create articles from parsed data. Add the paste-text fallback for failed extractions.

**Test checkpoint:** Upload a real PDF resume. Verify articles are created for each role and education entry. View them in the wiki list. Test with at least 2 different resume formats.

### Phase 4: Story ingestion
Build the story textarea input and STAR analysis prompt. Store original text in frontmatter. Implement both edit paths (re-analyze and direct field edit).

**Test checkpoint:** Write a story, see STAR breakdown in wiki. Edit the original text and re-analyze. Directly edit parsed fields without re-running Claude.

### Phase 5: Manual job entry
Build the job entry form. Implement optional "Enhance with AI" for polishing bullet points.

**Test checkpoint:** Add a job manually. Verify it appears alongside resume-imported jobs. Use "Enhance with AI" and verify the polished version is reasonable.

### Phase 6: Resume generation
Build the JD analysis prompt, wiki context assembly, resume generation prompt, and SSE streaming endpoint. Build the streaming UI, edit mode, and resume history.

**Test checkpoint:** Paste a real job description. Watch the resume stream in. Verify it references actual wiki content (not fabricated). Edit and save. Find it in history. Test with at least 2 different JDs against the same wiki.

### Phase 7: Polish
Error handling on every endpoint. Loading states and empty states in the UI. Docker production build. README with setup instructions.

**Test checkpoint:** Full end-to-end demo from `docker compose up` on a clean state through resume generation. No unhandled errors, no blank screens, no confusing states.

## Important notes for development

- **Prompts are the most important code in this project.** Spend time iterating on them with real data. The engineering plan contains starter prompts — treat them as starting points, not final versions.
- **Always validate Claude's JSON output.** Use the `extractJSON` utility from the engineering plan (tries full parse, then fenced code blocks, then brace matching). Then validate with Zod. Then retry on failure.
- **Test with real resumes, not lorem ipsum.** Synthetic data hides the problems you'll hit with real users.
- **The index.md file is critical.** It's what the LLM reads first to understand the wiki's scope. Keep it concise — one line per article with title, company, and dates.
- **SSE streaming for resume generation is the demo moment.** Users watching their tailored resume appear word-by-word is the "wow" factor. Get this working and looking good.
- **Do not add a database.** If you feel the urge to add MongoDB or SQLite, resist it. The filesystem IS the data layer. This is a deliberate architectural decision, not a shortcut.

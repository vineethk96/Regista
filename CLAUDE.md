# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**jobCraft** is an AI-powered, self-hosted job application tool. Users ingest their profile once (resume, GitHub repos, portfolio, stories) and generate tailored resumes and cover letters for specific job descriptions using RAG + Claude.

Stack: Python · FastAPI (backend) · Streamlit (UI) · ChromaDB (vector store) · SQLite (structured metadata) · LiteLLM (multi-provider LLM) · Docker

Full roadmap and design decisions are in `docs/plans/jobcraft_roadmap.md`.

---

## Commands

> The project is in early development. Update this section as the stack is wired up.

```bash
# Start the full stack
docker-compose up

# Backend only (FastAPI)
uvicorn app.api.main:app --reload --port 8000

# Frontend only (Streamlit)
streamlit run app/ui/main.py

# Run tests
pytest app/tests/

# Run a single test file
pytest app/tests/path/to/test_file.py

# Lint / format
ruff check .
ruff format .
```

---

## Directory Layout

```
app/
├── api/          # FastAPI app — all business logic lives here
├── ingestion/    # Parsers: resume (PDF/DOCX), GitHub, portfolio URL, stories
├── generation/   # RAG retrieval + resume/cover letter generation
├── storage/      # Chroma client, SQLite client, shared persistence helpers
├── ui/           # Streamlit pages — thin UI layer, calls FastAPI only
└── tests/        # Mirrors source structure; pytest suite

data/             # User data (gitignored) — bind-mounted in Docker
├── chroma_db/    # ChromaDB vector store
└── sqlite/       # SQLite metadata DB

docker/           # Dockerfiles and compose config
docs/plans/       # Product roadmap and architectural decisions
```

Streamlit is a **thin UI layer only** — no business logic in `app/ui/`. All logic belongs in the FastAPI backend.

---

## Architecture

### Ingestion Pipeline

All ingestion sources share one pipeline:
1. Extract raw text from source (PDF/DOCX parser, HTTP fetch, GitHub API)
2. Send to Claude with a structured extraction prompt → JSON output
3. Chunk text (512 tokens, 50-token overlap) → embed via Claude embedding endpoint → upsert to ChromaDB with source metadata
4. Store structured JSON (skills, titles, dates, company names) in SQLite for filtered retrieval

**Embeddings are always Claude.** Using a different model corrupts the Chroma vector space. LiteLLM is used for generation LLMs only.

### Generation Pipeline

1. User pastes/fetches job description → Claude extracts structured JD analysis (role, skills, seniority)
2. Embed JD → query ChromaDB for top-k (12–15) most relevant profile chunks
3. Assemble context block: profile chunks + JD analysis + optional company research
4. Generate resume or cover letter via Claude (or user-selected LiteLLM provider)
5. Output is Markdown; export options: copy to clipboard, download `.md`, stretch: DOCX

### Storage

- **ChromaDB** — vector embeddings, queried by semantic similarity
- **SQLite** — structured metadata, used for pre-filtering before vector search
- Both are persisted via Docker bind mounts at `./data/` — this directory is the user's personal data, not part of the repo

### FastAPI Structure

Versioned routes under `/api/v1/`. Chroma and SQLite clients are initialized on startup. Expose `/health` (liveness) and `/ready` (dependency checks for DB/Chroma connectivity).

---

## Key Design Decisions

- **LiteLLM for generation, Claude-only for embeddings.** Mixing embedding models in one Chroma collection breaks similarity search.
- **No JS-rendered portfolio sites in v1.** `httpx` + `BeautifulSoup` for portfolio scraping; warn users on blank results. Playwright is post-v1.
- **GitHub PAT is required** (not optional) to avoid the 60 req/hr unauthenticated rate limit. Make this prominent in the README.
- **Streamlit calls FastAPI over HTTP** — never imports backend modules directly. This keeps the backend independently usable (e.g., future CLI).
- **`./data/` is the user's data dir.** It's gitignored and bind-mounted. Users back it up by copying the folder.

---

## Environment

Copy `.env.example` to `.env` before starting. Required keys:
- `ANTHROPIC_API_KEY` — required for Claude (default LLM + embeddings)
- `GITHUB_TOKEN` — required for GitHub repo ingestion
- Optional keys for alternative LLM providers (Gemini, OpenAI) configured via the Settings UI

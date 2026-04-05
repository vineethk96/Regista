# JobCraft — v1.0 Implementation Plan

> Supersedes: v2.0 roadmap (2026-04-04). See `~/.gstack/projects/vineethk96-jobCraft/vineeth-main-design-20260404-110458.md` for the full design doc.

**Build:** Solo · **Target:** 4 weeks to v1 · **Stack:** Python · Typer (CLI) · FastAPI (week 3-4) · Streamlit (week 3-4)
**Architecture:** Wiki-based profile store (flat markdown files) — no vector DB, no embeddings
**Distribution:** `pip install jobcraft` or `uvx jobcraft` — Docker optional

---

## Approach: Progressive Enhancement

CLI first (weeks 1-2), FastAPI + Streamlit second (weeks 3-4). Same core library. Thesis validated before UI investment.

### Week 2 Go/No-Go Gate
At end of week 2:
1. Generate a tailored resume with `jobcraft generate resume [real-jd.txt]`
2. Generate the same resume by pasting raw PDF text into ChatGPT with "tailor this"
3. Show both outputs to 2-3 different people (2-3 different JD+profile combos)

**Go:** jobCraft output is identifiably more specific and targeted. Continue to weeks 3-4.
**No-go:** Outputs are indistinguishable. Rework `compile_wiki.md` before building UI.

---

## The Prompt Set

Seven prompts, located in `prompts/`:

| Prompt | Input | Output |
|--------|-------|--------|
| `extract_resume.md` | Raw PDF text | Typed JSON (`jobs[]`, `education[]`, `skills_raw[]`) |
| `extract_story.md` | `story.md` template file | Story dataclass (STAR + metadata) |
| `extract_github_repo.md` | Repo metadata + README (first 500 words) + contribution role | Structured JSON: `slug`, `description`, `technologies[]`, `skills[]`, `highlights[]`, `role` |
| `compile_wiki.md` | `raw/resume.json` + `profile/stories/index.md` | XML-delimited: `<experience>`, `<skills>`, `<profile_summary>` (no `<projects>`) |
| `skills_append.md` | New item(s) + existing `skills.md` | Updated `skills.md` (add-only; never removes existing skills) |
| `generate_ats.md` | Profile wiki + JD | ATS-optimized resume (standard headers, quantified bullets, keyword-matched) |
| `generate_human.md` | Profile wiki + JD | Human-readable resume (relevance-ordered, story-integrated, authentic voice) |

### No Fabrication Rule

Enforced in every generation prompt:

> "Every claim, achievement, and skill in the output MUST correspond to content in the profile. If the profile does not contain relevant experience for a requirement in the job description, either omit it or describe it as a growth area. Do not invent metrics, titles, dates, or achievements."

---

## Data Layout

```
~/.jobcraft/                       # default JOBCRAFT_DATA_DIR
  raw/
    resume.json                    # typed extraction from extract_resume.md
    github/
      registry.json                # repo state: [{slug, full_name, status, last_fetched, last_compiled}]
      {repo-slug}.json             # raw GitHub API response per repo
    stories/                       # original story.md files (source backup)
  profile/
    profile.md                     # master index + one-paragraph summaries
    experience.md
    projects/
      index.md                     # one-line summary per project, auto-maintained
      {repo-slug}.md               # full extraction: description, tech stack, highlights, role
    skills.md
    stories/
      index.md                     # one-line summary per story, auto-maintained
      {company-slug}-{title-slug}.md
  applications/
    {company-slug}/                # one dir per company (slugified)
      company_research.md          # optional; single authoritative copy, reused across all roles
      {company-slug}-{role-slug}-{date}/
        job_description.md
        resume_tailored.md
        cover_letter.md
```

**Compile vs. Append vs. Recompile:**

| Mode | Trigger | Token cost | Scope |
|------|---------|-----------|-------|
| First compile | Initial setup | High (~20-40K tokens) | All `raw/` → all `profile/` |
| Incremental append | Adding one item | Low (~2-5K tokens + 1K for skills) | One item → relevant section + skills.md |
| Full recompile | Explicit user action | High (~20-40K tokens) | All `raw/` → all `profile/`, respecting `EDITED` markers |

**Skills append batching:** For multi-item ingest (e.g., GitHub batch), all items are collected first, then `skills_append.md` is called once. Single-item ingest calls skills_append.md immediately after the primary section write.

**Stories pipeline:** `extract_story.md` validates and normalizes the story template, then writes compiled output directly to `profile/stories/{slug}.md`. `raw/stories/` stores the original input files as backup.

**GitHub pipeline:** `extract_github_repo.md` reads repo metadata + README and writes compiled output directly to `profile/projects/{slug}.md`. The index at `profile/projects/index.md` is updated after each repo write (one line per project). `raw/github/registry.json` tracks selection state and timestamps. `skills_append.md` is called once per batch (multi-repo ingest) or once per repo (single refresh). Skills are add-only — removing a skill from one repo does not remove it from `skills.md`, since the skill may still be valid from other experience. Full skills re-synthesis from scratch is a v1.1 feature.

**Company research compounding:** When `generate cover-letter` triggers company research, the result is written once to `applications/{company-slug}/company_research.md`. On a subsequent application to the same company, the CLI detects the existing file and prompts: "Research for Acme Corp exists from 2026-03-15. Use existing or refresh?" Zero additional token cost when reusing. Browsing `applications/{company-slug}/` shows all research and every role applied to at that company.

---

## CLI Commands

```bash
jobcraft ingest resume ~/my-resume.pdf
jobcraft ingest story --file story.md
jobcraft story template > my-story.md    # generates blank template
jobcraft story edit {slug}               # opens story in $EDITOR
jobcraft ingest github                   # first run: fetch all owned non-fork repos, interactive selection → registry
jobcraft github list                     # show registry: slug, full_name, status, last_fetched
jobcraft github refresh {slug}           # re-fetch from GitHub API + re-extract + overwrite profile + skills update
jobcraft github ignore {slug}            # set status=ignored in registry.json
jobcraft github add                      # interactive pick from repos on GitHub not yet in registry
jobcraft profile                         # prints compiled wiki summary
jobcraft generate resume ~/jd.txt --mode ats
jobcraft generate resume ~/jd.txt --mode human
jobcraft generate cover-letter ~/jd.txt
jobcraft compile                         # explicit full recompile (with token cost warning)
```

**GitHub discovery:** Fetches repos where user is owner, excluding forks. Includes private repos. Override with `--include-forks` or `--username [other]`.

**GitHub incremental flow** (same for initial ingest and refresh):
```
1. GitHub API call → raw/github/{slug}.json
2. extract_github_repo.md → structured JSON (slug, description, technologies, skills, highlights, role)
3. write profile/projects/{slug}.md
4. update profile/projects/index.md (append or replace one line)
5. skills_append.md (add-only, one call per batch or per single repo)
6. update raw/github/registry.json → last_fetched + last_compiled
```

**`ingest github` on subsequent runs:** Reads `registry.json`. Shows current repo list with statuses. Detects new repos on GitHub not yet in registry and offers to add them. Does not re-fetch already-included repos unless `--refresh-all` flag is passed.

---

## Package Layout

```
jobcraft/
  cli.py                # typer-based entry point
  config.py             # JOBCRAFT_DATA_DIR, API keys, model settings
  prompts/              # markdown prompt files (system.md + user.md pattern)
    extract_resume.md
    extract_story.md
    extract_github_repo.md  # repo metadata + README → structured project JSON
    compile_wiki.md         # raw/resume.json + stories index → <experience>, <skills>, <profile_summary>
    skills_append.md        # add-only skills update; never removes existing entries
    generate_ats.md
    generate_human.md
  ingestion/
    resume.py           # PDF/DOCX → raw text → extract_resume.md → raw/resume.json
    story.py            # story.md → extract_story.md → profile/stories/{slug}.md
    github.py           # GitHub API → owned non-fork repos → raw/github/{slug}.json + registry.json
                        # subcommands: ingest, list, refresh, ignore, add
  compiler/
    compiler.py         # All raw/ → compile_wiki.md → profile/ (XML delimiter parsing)
    append.py           # Single-item append + skills_append.md call
  generation/
    resume.py           # profile/ + JD → generate_ats.md or generate_human.md
    cover_letter.py     # profile/ + JD + company_research → cover letter
  storage/
    wiki.py             # read/write profile/ (documented: generation reads profile/ only)
```

---

## Week 1-2: CLI Core

1. Write all 7 prompts in `prompts/`. Start with `compile_wiki.md` — most critical. Write `extract_github_repo.md` before touching `github.py`.
2. Build `ingestion/resume.py` — PDF/DOCX extraction + `extract_resume.md` call.
3. Build `ingestion/story.py` — template validation + `extract_story.md` call.
4. Build `ingestion/github.py`:
   - `ingest`: fetch owned non-fork repos from GitHub API, interactive selection, write `raw/github/registry.json` + per-repo JSON files
   - `extract_one(slug)`: run `extract_github_repo.md` → write `profile/projects/{slug}.md` + update `profile/projects/index.md`
   - `list`: print registry with status and timestamps
   - `refresh(slug)`: re-fetch API + call `extract_one` + `skills_append.md`
   - `ignore(slug)` / `add()`: registry state mutations
5. Build `compiler/compiler.py` — XML delimiter parsing, writes `experience.md`, `skills.md`, `profile.md` (no `<projects>` section).
6. Build `compiler/append.py` — incremental append with batched skills update.
7. Build `generation/resume.py` — context budget loading + mode routing.
8. Wire together in `cli.py`.
9. Run week 2 validation gate.

---

## Week 3-4: FastAPI + Streamlit Layer

Same generation functions exposed over HTTP.

```
app/
  api/
    main.py           # FastAPI app, /api/v1/ versioned routes
    routes/           # ingest, compile, generate, profile endpoints
  ui/
    main.py           # Streamlit entry point
    pages/            # Ingest, Profile, Generate, Settings
```

Streamlit calls FastAPI over HTTP only — no direct library imports. CLI and API use the same `jobcraft` core.

```bash
jobcraft serve        # starts FastAPI + Streamlit, opens browser
docker-compose up     # optional self-host path
```

---

## Eval Framework

```
eval/
  fixtures/
    profiles/
      junior/    # ~3 years, 2 jobs, 5 stories
      mid/       # ~7 years, 4 jobs, 10 stories
      senior/    # ~15 years, 6 jobs, 20 stories
    jds/
      startup-swe.txt
      big-tech-em.txt
      consulting-data.txt
  judge.md       # scores output on: specificity, fabrication, ATS keyword coverage
  run_eval.py    # 3 profiles x 3 JDs = 9 test cases, prints score matrix + deltas
```

Run `python eval/run_eval.py` after any prompt change to catch regressions.

---

## Context Window Overflow Handling (Generation)

For large profiles (15+ years, 50+ stories), story loading is budget-constrained:

1. Load `profile.md`, `experience.md`, `projects.md`, `skills.md` always (~12-18K tokens).
2. Load `stories/index.md` always (~2K tokens).
3. Extract keywords from JD. Match against story tags. Load top N story files by tag overlap.
4. If stories are omitted, print: "Loading 12 of 23 stories (context budget). Run `jobcraft profile stories --jd [file]` to see which were omitted."

No recency truncation — relevance over recency.

---

## Distribution

- **Primary:** `pip install jobcraft` (PyPI) or `uvx jobcraft`
- **Secondary:** Docker-compose for persistent server mode
- **CI/CD:** GitHub Actions — pytest on every PR, PyPI publish on tagged release
- **OSS launch:** Show HN, r/Python, r/jobsearchhacks

---

## Split-Brain Prevention

On startup (CLI and server), if `JOBCRAFT_DATA_DIR` is empty but `~/.jobcraft/profile/` contains data:

```
Warning: No profile found in [JOBCRAFT_DATA_DIR].
Your CLI profile is at ~/.jobcraft/. 
Set JOBCRAFT_DATA_DIR=~/.jobcraft/ or re-ingest.
```

---

## NOT in Scope for v1

| Feature | Reason deferred |
|---------|----------------|
| DOCX export | v1 outputs Markdown only; users paste into Google Docs |
| Playwright headless browser | httpx + BeautifulSoup covers most job sites |
| Post-generation citation check | Prompt-only enforcement sufficient for v1 |
| Compile overflow handling (60K+ tokens) | Most initial profiles won't hit this |
| Application history dashboard | Post-v1 backlog |
| Skill gap analysis | Career strategist reframe is a v2 feature |
| A/B generation variants | Post-v1 backlog |
| Synthetic fine-tuning data | Post-v1 backlog |
| Skills subtraction on repo refresh | skills_append.md is add-only in v1; full re-synthesis from all sources is v1.1 |

---

## ADR-001: Wiki over RAG

**Decision:** Flat markdown wiki compiled by Claude at ingest time. No vector DB.

**Reasoning:** A medium user profile (~20-40K tokens) fits in Claude's context window. Full-context loading produces better generation than retrieved fragments. The retrieval problem RAG solves doesn't exist at this scale.

## ADR-002: Single compile call with XML delimiters (updated)

**Decision:** `compile_wiki.md` produces three sections: `<experience>`, `<skills>`, `<profile_summary>`. Python parses and splits. Projects are excluded from this call.

**Reasoning:** Skills synthesis requires seeing experience simultaneously. Per-section calls would require context threading. One call is cheaper and produces more coherent skills synthesis. Projects are excluded because they are owned entirely by `extract_github_repo.md` — each repo is extracted incrementally, not as part of the compile step. Merging projects into compile_wiki.md would require reading all raw/github/*.json files at compile time, ballooning input size with no benefit (the extraction is identical either way).

## ADR-003: Incremental append as default

**Decision:** Single-item ingest triggers targeted append, not full recompile.

**Reasoning:** Full recompile costs 20-40K tokens. Adding one story should cost ~3K tokens. Append keeps daily use fast and cheap.

## ADR-004: LiteLLM for generation, no embedding lock-in

**Decision:** All generation calls wrapped in LiteLLM. No embedding dependency.

**Reasoning:** Any LLM can read markdown. Provider switching is a config change with no data migration cost.

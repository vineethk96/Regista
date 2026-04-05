# Regista MVP — Technical Plan

## Overview

**Goal:** A Tauri v2 desktop app where users build a professional "second brain" wiki by ingesting career data, then generate tailored resumes from that wiki on demand.

**Core loop:** Ingest → Compile to Wiki → Generate from Wiki

**Stack:** Tauri v2 (Rust) + React + TypeScript + Vite. LLM via BYOK (Anthropic, OpenAI, Google, Ollama). All data stored as local `.md` files.

---

## 1. Project structure

```
Regista/
├── src-tauri/          # Rust backend (Tauri commands)
│   ├── src/
│   │   ├── main.rs
│   │   ├── commands/   # File I/O, GitHub API, PDF parsing
│   │   └── lib.rs
│   └── Cargo.toml
├── src/                # React frontend
│   ├── components/
│   │   ├── Layout/         # Shell, sidebar, nav
│   │   ├── Wiki/           # List view, article viewer, editor
│   │   ├── Ingest/         # Resume, Story, GitHub, Education forms
│   │   ├── Generate/       # Resume generation UI
│   │   └── Settings/       # API keys, provider selection
│   ├── lib/
│   │   ├── llm/            # Provider abstraction layer
│   │   │   ├── provider.ts     # Unified interface
│   │   │   ├── anthropic.ts
│   │   │   ├── openai.ts
│   │   │   ├── google.ts
│   │   │   └── ollama.ts
│   │   ├── wiki/           # Wiki read/write utilities
│   │   ├── prompts/        # All LLM prompt templates
│   │   └── github/         # GitHub API client
│   ├── hooks/
│   ├── App.tsx
│   └── main.tsx
├── package.json
└── vite.config.ts
```

### User data directory (`~/Regista/`)

```
~/Regista/
├── raw/                    # Original uploaded files (PDFs, DOCX)
├── wiki/
│   ├── index.md            # Auto-maintained master index
│   ├── experience/
│   │   ├── _index.md       # Experience summary + skill tags
│   │   ├── senior-eng-acme-corp.md
│   │   └── frontend-dev-startup-x.md
│   ├── stories/
│   │   ├── _index.md
│   │   ├── reduced-deploy-time-40-percent.md
│   │   └── led-migration-to-microservices.md
│   ├── projects/
│   │   ├── _index.md
│   │   ├── Regista.md
│   │   └── personal-blog-engine.md
│   ├── education/
│   │   ├── _index.md
│   │   └── bs-computer-science-vcu.md
│   └── skills/
│       ├── _index.md       # Master skill list with proficiency levels
│       ├── typescript.md
│       └── react.md
├── generated/
│   ├── resumes/
│   │   └── 2026-04-04-acme-corp-senior-eng.md
│   └── analysis/
│       └── 2026-04-04-acme-corp-gap-report.md
└── config.json             # API keys, preferences, defaults
```

---

## 2. Wiki article data model

Every `.md` file follows the same structure: YAML frontmatter for metadata, markdown body for content.

### Experience article

```markdown
---
type: experience
role: Senior Software Engineer
company: Acme Corp
start_date: 2022-03
end_date: 2024-11
skills: [TypeScript, React, AWS, PostgreSQL, CI/CD]
source: resume      # or "manual"
created: 2026-04-04
updated: 2026-04-04
---

# Senior Software Engineer — Acme Corp

## Summary
Led frontend architecture for the core product team, managing 3 direct reports
and driving a migration from Angular to React that improved page load times by 62%.

## Key accomplishments
- Architected and shipped the React migration across 47 routes in 6 months
- Reduced CI pipeline time from 22 minutes to 8 minutes
- Mentored 3 junior engineers, 2 of whom were promoted within 18 months

## Technologies used
TypeScript, React, Next.js, AWS Lambda, PostgreSQL, GitHub Actions

## Links
- [[reduced-deploy-time-40-percent]] — related story
- [[typescript]] — skill article
- [[react]] — skill article
```

### Story article

```markdown
---
type: story
title: Reduced deployment time by 40%
company: Acme Corp
date: 2023-06
skills: [CI/CD, Docker, GitHub Actions]
impact_type: efficiency     # efficiency | revenue | quality | leadership | cost
quantified_impact: "40% reduction in deploy time"
source: manual
created: 2026-04-04
updated: 2026-04-04
---

# Reduced deployment time by 40%

## Situation
Deployments at Acme Corp took 45+ minutes due to monolithic build pipeline
with no caching. Team was deploying only twice per week due to friction.

## Action
Redesigned the CI/CD pipeline using Docker layer caching and parallel test
runners. Introduced GitHub Actions matrix builds and artifact caching.

## Result
Deploy time dropped from 45 minutes to 27 minutes (40% reduction).
Team moved to daily deploys, catching bugs faster and shipping features sooner.

## Key deliverables
- Docker multi-stage build configuration
- GitHub Actions workflow with matrix strategy
- Deployment runbook and rollback procedure

## Links
- [[senior-eng-acme-corp]] — related experience
- [[ci-cd]] — skill article
```

### Project article (from GitHub)

```markdown
---
type: project
name: Regista
repo: https://github.com/user/Regista
languages: { TypeScript: 68, Rust: 22, CSS: 10 }
stars: 142
forks: 23
last_updated: 2026-03-28
total_commits: 347
source: github
created: 2026-04-04
updated: 2026-04-04
---

# Regista

## Summary
A desktop application that builds a professional "second brain" wiki from
career data, then generates tailored resumes using LLM intelligence.

## Technical highlights
- Built with Tauri v2 (Rust) + React + TypeScript
- Multi-provider LLM abstraction layer (Claude, GPT, Gemini, Ollama)
- Local-first architecture with .md wiki storage

## Languages
- TypeScript: 68%
- Rust: 22%
- CSS: 10%

## Contribution stats
- 347 total commits
- 142 stars, 23 forks

## Links
- [[typescript]] — primary language
- [[react]] — frontend framework
```

### Education article

```markdown
---
type: education
institution: Virginia Commonwealth University
degree: Bachelor of Science
field: Computer Science
start_year: 2016
end_year: 2020
gpa: 3.7
source: manual
created: 2026-04-04
updated: 2026-04-04
---

# B.S. Computer Science — Virginia Commonwealth University

## Details
- **Years:** 2016–2020
- **GPA:** 3.7 / 4.0
- **Program:** Bachelor of Science in Computer Science

## Key accomplishments
- Dean's List: Fall 2018, Spring 2019, Fall 2019
- Senior capstone: Built a real-time collaborative code editor using WebSockets
- Teaching assistant for Data Structures (CS 310)
```

### Skill article (auto-generated from cross-references)

```markdown
---
type: skill
name: TypeScript
proficiency: expert     # beginner | intermediate | advanced | expert
years_used: 5
last_used: 2026-03
mentioned_in: 4         # count of articles referencing this skill
created: 2026-04-04
updated: 2026-04-04
---

# TypeScript

## Proficiency: Expert (5 years)

## Where I've used it
- [[senior-eng-acme-corp]] — Primary language for frontend migration
- [[frontend-dev-startup-x]] — Built component library in TypeScript
- [[Regista]] — Core language (68% of codebase)
- [[reduced-deploy-time-40-percent]] — CI/CD tooling scripts

## Context
Extensive experience with TypeScript across frontend (React, Next.js),
backend (Node.js, Express), and tooling (build scripts, CLI tools).
Strong understanding of the type system, generics, and utility types.
```

### Master index (`wiki/index.md`)

```markdown
---
type: index
article_count: 12
last_compiled: 2026-04-04
---

# Regista Wiki Index

## Experience (3 articles)
- [[senior-eng-acme-corp]] — Senior Software Engineer at Acme Corp (2022–2024)
- [[frontend-dev-startup-x]] — Frontend Developer at Startup X (2020–2022)
- [[intern-big-tech]] — Software Engineering Intern at BigTech (Summer 2019)

## Stories (2 articles)
- [[reduced-deploy-time-40-percent]] — 40% deploy time reduction (CI/CD)
- [[led-migration-to-microservices]] — Led monolith-to-microservices migration

## Projects (2 articles)
- [[Regista]] — Professional wiki + resume generator (TypeScript, Rust)
- [[personal-blog-engine]] — Static site generator (Go)

## Education (1 article)
- [[bs-computer-science-vcu]] — B.S. Computer Science, VCU (2016–2020)

## Skills (4 articles)
- [[typescript]] — Expert, 5 years, 4 references
- [[react]] — Advanced, 4 years, 3 references
- [[aws]] — Intermediate, 2 years, 2 references
- [[ci-cd]] — Advanced, 3 years, 2 references
```

---

## 3. Feature specifications

### Feature 1: Resume ingestion

**Flow:** Upload PDF/DOCX → Tauri reads file → send text to LLM → LLM returns structured JSON → app creates wiki articles → update index

**Tauri command:**
```rust
#[tauri::command]
async fn parse_resume(file_path: String) -> Result<String, String> {
    // Use pdf-extract (Rust) for PDF, or docx-rs for DOCX
    // Return raw text content
}
```

**LLM prompt strategy:**
```
System: You are a resume parser. Extract structured data from the following
resume text. Return ONLY valid JSON with no other text.

Expected JSON schema:
{
  "contact": { "name", "email", "phone", "location", "linkedin", "portfolio" },
  "experience": [
    {
      "role", "company", "start_date", "end_date",
      "summary", "accomplishments": [], "skills": []
    }
  ],
  "education": [
    { "institution", "degree", "field", "start_year", "end_year", "gpa", "accomplishments": [] }
  ],
  "skills": [ { "name", "proficiency_guess" } ],
  "certifications": [ { "name", "issuer", "date" } ]
}

Resume text:
{resume_text}
```

**Re-ingestion logic:**
When user uploads a new resume, the LLM is given both the new resume text AND the existing wiki articles. Prompt asks it to identify what changed and return only the diffs. App updates affected articles, preserving any manual edits the user made to non-changed sections.

**Acceptance criteria:**
- [ ] Upload PDF or DOCX file via file picker
- [ ] Raw file saved to `~/Regista/raw/`
- [ ] LLM parses into structured JSON
- [ ] Wiki articles created for each role, plus education entries
- [ ] Skill articles auto-generated from extracted skills
- [ ] Master index updated
- [ ] Re-upload detects changes and updates only affected articles
- [ ] Loading state with streaming progress indicator

---

### Feature 2: Story ingestion

**Flow:** User writes or pastes a story → LLM analyzes it → extracts STAR structure (Situation, Action, Result) → identifies skills + quantified impact → creates wiki article

**UI:** Single text area with placeholder prompts. Examples shown:
> "Tell us about a time you improved something at work. What was the situation?
> What did you do? What was the result?"

**LLM prompt strategy:**
```
System: You are a career coach analyzing a professional impact story.
Break this story down using the STAR method (Situation, Task, Action, Result).
Extract quantified impact where possible. Identify relevant skills demonstrated.
Return ONLY valid JSON.

Expected JSON schema:
{
  "title": "short descriptive title, e.g. 'Reduced API latency by 3x'",
  "company": "company name if mentioned, or null",
  "date": "approximate date if mentioned, or null",
  "situation": "the context or challenge",
  "action": "what the user specifically did",
  "result": "the outcome, ideally quantified",
  "key_deliverables": ["concrete thing 1", "concrete thing 2"],
  "skills": ["skill1", "skill2"],
  "impact_type": "efficiency | revenue | quality | leadership | cost",
  "quantified_impact": "e.g. '40% reduction' or null"
}

User's story:
{story_text}
```

**Edit flow:**
User can view the parsed story in the wiki list, click to expand, and see the STAR breakdown. An "Edit" button opens the original text for re-editing. On save, the LLM re-analyzes and updates the article. User can also directly edit the generated wiki article fields.

**Acceptance criteria:**
- [ ] Free-form text input with helpful placeholder
- [ ] LLM extracts STAR structure and returns structured data
- [ ] Wiki article created in `wiki/stories/`
- [ ] Skills mentioned are cross-referenced with existing skill articles (or new ones created)
- [ ] Backlinks added to related experience articles if company matches
- [ ] Edit button re-opens original text, re-analyze on save
- [ ] Direct field editing (change title, add/remove skills, tweak wording)
- [ ] Index updated

---

### Feature 3: GitHub projects ingestion

**Flow:** User enters GitHub personal access token → app fetches repo list → user selects repos → app fetches details (languages, stats, README) → LLM summarizes each → creates wiki articles

**GitHub API calls (per selected repo):**
```typescript
// 1. List user repos
GET /user/repos?sort=updated&per_page=100
Headers: Authorization: Bearer {token}

// 2. Per repo - repo details (already in list response)
// name, description, html_url, language, stargazers_count,
// forks_count, updated_at, topics

// 3. Per repo - languages breakdown
GET /repos/{owner}/{repo}/languages

// 4. Per repo - contributor stats (user's commits)
GET /repos/{owner}/{repo}/contributors
// Filter for authenticated user, get commit count

// 5. Per repo - README content
GET /repos/{owner}/{repo}/readme
Accept: application/vnd.github.raw+json
```

**LLM prompt strategy:**
```
System: You are a technical writer summarizing a software project for a
professional portfolio. Given the repo metadata and README, write a concise
project summary. Return ONLY valid JSON.

Expected JSON schema:
{
  "summary": "2-3 sentence project description in professional tone",
  "technical_highlights": ["highlight 1", "highlight 2", "highlight 3"],
  "skills": ["language1", "framework1", "tool1"],
  "category": "web_app | api | library | cli_tool | data | mobile | devops | other"
}

Repo metadata:
- Name: {name}
- Description: {description}
- Languages: {languages}
- Stars: {stars}, Forks: {forks}
- Topics: {topics}
- My commits: {commit_count}

README content (truncated to 3000 chars):
{readme}
```

**Re-sync logic:**
Each project article stores the repo's `updated_at` timestamp. When user clicks "Refresh projects," app checks the API and only re-fetches repos where `updated_at` has changed. LLM re-summarizes with new data, preserving any manual edits the user made.

**Acceptance criteria:**
- [ ] GitHub PAT entry in settings (stored securely in OS keychain via Tauri)
- [ ] Fetch and display repo list with name, description, stars, last updated
- [ ] Multi-select repos to import (checkboxes)
- [ ] Per-repo: fetch languages, contributor stats, README
- [ ] LLM summarizes each repo into a project article
- [ ] Skill articles created/updated from detected languages and frameworks
- [ ] "Refresh" button checks for updates and re-syncs changed repos only
- [ ] Rate limiting handling (GitHub API: 5000 req/hr with PAT)
- [ ] Index updated

---

### Feature 4: Education ingestion

**Flow:** Structured form entry → saved directly as wiki article (no LLM needed for basic entry, LLM used only for enrichment if user adds accomplishments)

**Form fields:**
- Institution name (required)
- Degree type: dropdown (B.S., B.A., M.S., M.A., M.B.A., Ph.D., Associate, Bootcamp, Certificate, Other)
- Field of study (required)
- Start year (required)
- End year (required, or "Present")
- GPA (optional)
- Key accomplishments (optional, free-form text area)

**Why minimal LLM usage:** Education entries are structured enough that a form captures them accurately. The LLM is only invoked if the user adds free-form accomplishments text, in which case it extracts bullet points and identifies any skills.

**Acceptance criteria:**
- [ ] Form with all fields above
- [ ] Direct save to `wiki/education/` as .md article
- [ ] Optional LLM enrichment for accomplishments text
- [ ] Edit and delete functionality
- [ ] Index updated
- [ ] Multiple entries supported (undergrad + grad + certs, etc.)

---

### Feature 5: Resume creation

**Flow:** User pastes job description → LLM analyzes JD → LLM cross-references wiki → generates tailored resume in markdown → user can edit → future PDF export

**This is a two-step LLM chain:**

**Step 1 — Job description analysis:**
```
System: Analyze this job description. Extract the key requirements,
preferred qualifications, and important keywords. Return ONLY valid JSON.

Expected JSON schema:
{
  "company": "company name",
  "role": "job title",
  "seniority": "junior | mid | senior | lead | principal | director",
  "required_skills": ["skill1", "skill2"],
  "preferred_skills": ["skill1", "skill2"],
  "responsibilities": ["resp1", "resp2"],
  "keywords": ["keyword1", "keyword2"],
  "industry": "tech | finance | healthcare | ...",
  "culture_signals": ["remote-friendly", "fast-paced", ...]
}

Job description:
{jd_text}
```

**Step 2 — Resume generation:**
```
System: You are an expert resume writer. Using the candidate's professional
wiki and the analyzed job description, create a tailored resume in markdown.

Rules:
- Prioritize experience and skills that match the job requirements
- Mirror keywords from the job description naturally (for ATS optimization)
- Quantify accomplishments wherever possible (numbers, percentages, metrics)
- Keep to 1 page equivalent (~500-600 words)
- Use strong action verbs
- Order sections by relevance to this specific role
- Do not fabricate experience — only use data from the wiki
- If the candidate lacks a required skill, omit it (do not fake it)

Candidate wiki:
{full_wiki_content}

Job analysis:
{step_1_output}

Output format:
Return a complete resume in clean markdown with these sections:
# {Name}
{contact line}

## Professional summary
{2-3 sentences tailored to this role}

## Experience
### {Role} — {Company} ({dates})
- {accomplishment matching JD}
- {accomplishment matching JD}

## Projects
### {Project name}
- {relevant detail}

## Education
### {Degree} — {School} ({years})

## Skills
{comma-separated list, ordered by relevance to JD}
```

**Wiki content assembly for context:**
The app reads ALL wiki articles and concatenates them into a single context block for the LLM. At ~100 articles / ~400K words this might exceed context limits, so the app implements a relevance filter:
1. Read the JD analysis output (Step 1)
2. Score each wiki article by keyword overlap with required_skills + preferred_skills
3. Include all articles above a relevance threshold
4. Always include: all experience, all education, top 5 skill articles, top 3 stories
5. Truncate project articles to summary only if context is tight

**Output handling:**
- Generated resume saved to `~/Regista/generated/resumes/` with date + company slug
- Displayed in the app with a markdown renderer
- "Edit" mode lets user tweak the markdown directly
- "Copy" button copies markdown to clipboard
- Future: "Export PDF" button (post-MVP)

**Acceptance criteria:**
- [ ] Text area to paste job description (or URL — stretch goal)
- [ ] Step 1: JD analyzed, keywords and requirements extracted
- [ ] Step 2: Tailored resume generated from wiki content
- [ ] Resume displayed in clean markdown viewer
- [ ] Edit mode for manual tweaks
- [ ] Save to `generated/resumes/` with metadata (which JD, date, company)
- [ ] Copy to clipboard button
- [ ] History: list of previously generated resumes, viewable and re-editable
- [ ] Loading state with streaming output (user sees resume being written)

---

## 4. LLM provider abstraction

```typescript
// src/lib/llm/provider.ts

interface LLMProvider {
  id: string;
  name: string;
  chat(params: ChatParams): AsyncGenerator<string>; // streaming
  complete(params: ChatParams): Promise<string>;     // non-streaming
}

interface ChatParams {
  system: string;
  messages: Message[];
  maxTokens?: number;
  temperature?: number;
  responseFormat?: 'text' | 'json';
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

// Factory
function createProvider(config: ProviderConfig): LLMProvider {
  switch (config.provider) {
    case 'anthropic': return new AnthropicProvider(config.apiKey);
    case 'openai':    return new OpenAIProvider(config.apiKey);
    case 'google':    return new GoogleProvider(config.apiKey);
    case 'ollama':    return new OllamaProvider(config.baseUrl);
  }
}
```

**Key design decisions:**
- All LLM calls go through this abstraction — no direct SDK imports elsewhere
- Streaming by default for user-facing outputs (resume generation, story analysis)
- Non-streaming for background tasks (index compilation, skill extraction)
- Token counting per provider for usage tracking
- Retry logic with exponential backoff (3 retries)
- All prompts stored in `src/lib/prompts/` as template functions, not inline strings

---

## 5. Wiki management utilities

```typescript
// src/lib/wiki/manager.ts

interface WikiManager {
  // Read
  listArticles(category?: string): Promise<WikiArticle[]>;
  getArticle(slug: string): Promise<WikiArticle>;
  getIndex(): Promise<IndexArticle>;
  searchArticles(query: string): Promise<WikiArticle[]>;

  // Write
  createArticle(category: string, data: ArticleData): Promise<WikiArticle>;
  updateArticle(slug: string, data: Partial<ArticleData>): Promise<WikiArticle>;
  deleteArticle(slug: string): Promise<void>;

  // Index
  rebuildIndex(): Promise<void>;           // Full recompile
  updateIndex(changed: string[]): Promise<void>;  // Incremental

  // Skills
  syncSkills(mentionedSkills: string[], sourceArticle: string): Promise<void>;

  // Context assembly
  assembleContext(relevantTo?: JDAnalysis): Promise<string>;
}
```

**Slug generation:** Article filenames are URL-safe slugs derived from the title.
`"Senior Software Engineer at Acme Corp"` → `senior-software-engineer-at-acme-corp.md`

**Backlink management:** When an article is created or updated, the wiki manager scans for `[[wikilinks]]` in the body and updates the referenced articles' frontmatter with a `referenced_by` field. This is done synchronously on write — no background jobs needed at this scale.

**Index rebuild:** The master index is rebuilt by scanning all `.md` files, reading their frontmatter, and generating a new `index.md`. This runs after any article CRUD operation. At <100 articles, this takes milliseconds.

---

## 6. Build order (sprint plan)

### Sprint 1 — Skeleton (Week 1)
- [ ] Tauri v2 + React + Vite project scaffold
- [ ] Sidebar navigation (Ingest, Wiki, Generate, Settings)
- [ ] Settings page: API key entry, provider dropdown
- [ ] LLM provider abstraction with one working provider (Anthropic)
- [ ] Wiki manager: create, read, list articles
- [ ] File system setup: create `~/Regista/` directory structure on first run

### Sprint 2 — Education + Wiki viewer (Week 2)
- [ ] Education form (simplest ingestion — no LLM needed)
- [ ] Wiki list view: show all articles grouped by category
- [ ] Article detail view: render markdown with frontmatter display
- [ ] Edit mode: modify article content inline
- [ ] Delete with confirmation
- [ ] Master index auto-generation

### Sprint 3 — Resume ingestion (Week 3)
- [ ] File upload component (PDF/DOCX)
- [ ] Tauri command for text extraction (pdf-extract / docx-rs)
- [ ] LLM prompt for resume parsing
- [ ] Article creation from parsed data
- [ ] Skill article auto-generation
- [ ] Re-ingestion: detect changes, update only diffs
- [ ] Save raw file to `raw/`

### Sprint 4 — Story ingestion (Week 4)
- [ ] Story text input UI with placeholder guidance
- [ ] LLM prompt for STAR analysis
- [ ] Article creation from analyzed story
- [ ] Edit flow: re-open original text, re-analyze
- [ ] Cross-reference: link stories to matching experience articles
- [ ] Skill sync from story analysis

### Sprint 5 — GitHub ingestion (Week 5)
- [ ] GitHub PAT entry in settings (secure storage via Tauri keychain)
- [ ] Fetch repo list from GitHub API
- [ ] Repo selection UI with multi-select checkboxes
- [ ] Per-repo data fetch (languages, contributors, README)
- [ ] LLM prompt for project summarization
- [ ] Article creation from summaries
- [ ] Refresh/re-sync for updated repos
- [ ] Error handling: rate limits, auth failures, private repos

### Sprint 6 — Resume generation (Week 6)
- [ ] Job description input UI (paste text)
- [ ] Step 1 LLM chain: JD analysis
- [ ] Context assembly: gather relevant wiki articles
- [ ] Step 2 LLM chain: resume generation
- [ ] Resume viewer with markdown rendering
- [ ] Edit mode for generated resume
- [ ] Save to `generated/resumes/`
- [ ] Resume history list
- [ ] Copy to clipboard

### Sprint 7 — Polish + second provider (Week 7)
- [ ] Add OpenAI provider to abstraction layer
- [ ] Streaming output for resume generation (show it being written)
- [ ] Error states and retry logic across all LLM calls
- [ ] Loading skeletons for all async operations
- [ ] Backlink rendering (clickable `[[wikilinks]]` in article view)
- [ ] Onboarding: first-run flow guiding user through setup
- [ ] Bug fixes and edge cases from internal testing

---

## 7. Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| LLM returns malformed JSON | Blocks ingestion | Retry with stricter prompt; fallback to regex extraction; validate with Zod schema |
| Resume PDF text extraction is garbled | Bad wiki data | Support manual paste as fallback; try multiple extraction libs |
| GitHub API rate limiting | Blocks project import | Batch requests; cache responses; show remaining rate limit in UI |
| Wiki grows beyond context window | Resume gen fails | Relevance scoring to select subset; summarize verbose articles |
| User edits wiki manually, breaks frontmatter | App crashes | Validate frontmatter on read; auto-repair with LLM if invalid |
| Multiple LLM providers behave differently | Inconsistent output | Standardize prompts with explicit JSON schemas; provider-specific prompt tweaks if needed |

---

## 8. Out of scope for MVP

These are explicitly deferred to keep the MVP tight:

- Cover letter generation
- Company research / web search
- Gap analysis visualization
- PDF export for resumes
- LinkedIn import
- Obsidian integration / sync
- Cloud version / auth / billing
- Application tracking
- Analytics dashboard
- Multiple resume templates (one default template in MVP)
- Collaborative / team features
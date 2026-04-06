# Regista PoC — Engineering Development Plan

**Author:** Engineering Lead
**Status:** Ready for development
**Estimated timeline:** 21 working days (solo developer)
**Stack:** Node 20 + Express + TypeScript (API), React + Vite + TypeScript (client), Docker Compose
**LLM:** Claude API via @anthropic-ai/sdk (BYOK via .env)
**Storage:** Local filesystem (.md files), Docker volume for persistence

---

## Engineering principles for this build

Before writing any code, internalize these. They'll save you days of rework.

**1. Prompts are code, not strings.**
Every LLM prompt lives in its own file under `src/prompts/`. Each prompt is a function that accepts variables and returns a system/user message pair. You will iterate on these more than any other code in the project. Version them, comment them, and test them against real resume data before wiring them into endpoints. The single biggest time sink in this project will be getting Claude to return clean, consistent JSON from messy real-world input.

**2. Validate everything Claude returns.**
Claude will return malformed JSON, extra commentary before/after the JSON block, missing fields, and occasionally hallucinated fields. Every Claude response goes through: (a) extract JSON from the response (strip markdown fences, preamble, postscript), (b) parse with JSON.parse in a try/catch, (c) validate against a Zod schema, (d) on failure, retry once with a stricter prompt, (e) on second failure, log the raw response and return a meaningful error to the user.

**3. Don't build what the LLM can read.**
Every feature you're tempted to build as application logic (skill aggregation, cross-referencing, backlinks, relevance scoring), ask: "Can the LLM just read the files and figure this out?" At <100 articles, the answer is almost always yes. The LLM doesn't need a backlink engine to know your CI/CD story relates to your Acme Corp experience — it reads both articles and makes the connection. Build infrastructure; let the LLM do intelligence.

**4. Test with real data from day one.**
Find 2-3 real resumes (your own, friends', or public samples). Use them for every test. Synthetic test data hides the problems you'll hit in production: unusual date formats, inconsistent section headers, multi-page layouts, non-standard fonts that garble text extraction.

**5. The demo moment is resume generation.**
Every architectural decision should optimize for this: user pastes a job description, watches a tailored resume stream onto the screen in real time, and it's actually good. If this works, the PoC succeeds. If it doesn't, nothing else matters.

---

## Phase 1: Infrastructure (Days 1–4)

Everything before this phase works needs to be solid. Resist the temptation to
start building features. A shaky foundation will cost you days later.

### Day 1: Docker + Express + React scaffold

**Morning — Docker Compose:**

Create `docker-compose.yml` with two services:

```yaml
services:
  api:
    build: ./api
    ports: ["3001:3001"]
    volumes:
      - ./api/src:/app/src          # hot reload
      - wiki-data:/data/Regista    # persistent wiki storage
    environment:
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
      - WIKI_ROOT=/data/Regista
    depends_on: []

  client:
    build: ./client
    ports: ["5173:5173"]
    volumes:
      - ./client/src:/app/src       # hot reload
```

**Important nuance:** Use a named Docker volume (`wiki-data`), not a bind mount, for the wiki data. Bind mounts have permission issues on Mac/Linux where the container's node user can't write to the host directory. Named volumes are managed by Docker and avoid this entirely. You can still inspect the data with `docker volume inspect` and `docker cp`.

However, during active development you may WANT a bind mount so you can see the .md files being created in real time from your host machine. If so, use a bind mount to a local directory like `./data/Regista` and set the container user to match your host UID:

```yaml
    user: "${UID}:${GID}"  # set in .env as UID=1000, GID=1000
    volumes:
      - ./data/Regista:/data/Regista
```

This lets you watch files appear in your editor as the API creates them. Switch to a named volume for production/demo.

**Afternoon — Express API scaffold:**

```
api/
├── Dockerfile
├── package.json
├── tsconfig.json
└── src/
    ├── index.ts              # Express app, middleware, route mounting
    ├── routes/
    │   ├── ingest.ts         # POST /api/ingest/resume, /api/ingest/story
    │   ├── articles.ts       # GET/PUT/DELETE /api/articles
    │   └── generate.ts       # POST /api/generate/analyze-jd, /api/generate/resume
    ├── services/
    │   ├── claude.ts         # Claude API wrapper
    │   ├── wikiStore.ts      # WikiStore interface + LocalWikiStore
    │   └── wikiManager.ts    # Higher-level wiki operations (list, create, update, rebuild index)
    ├── prompts/
    │   ├── resumeParser.ts   # Resume ingestion prompt
    │   ├── storyAnalyzer.ts  # STAR analysis prompt
    │   ├── jdAnalyzer.ts     # Job description analysis prompt
    │   └── resumeWriter.ts   # Resume generation prompt
    ├── schemas/
    │   ├── resumeSchema.ts   # Zod schema for parsed resume
    │   ├── storySchema.ts    # Zod schema for STAR analysis
    │   └── jdSchema.ts       # Zod schema for JD analysis
    └── utils/
        ├── frontmatter.ts    # gray-matter wrapper
        ├── slugify.ts        # Title → filename slug
        └── jsonExtractor.ts  # Extract JSON from Claude responses
```

**Afternoon — React client scaffold:**

```
client/
├── Dockerfile
├── package.json
├── vite.config.ts
└── src/
    ├── main.tsx
    ├── App.tsx               # Router + layout
    ├── pages/
    │   ├── WikiPage.tsx      # List + detail view
    │   ├── IngestPage.tsx    # Resume upload, story input, education form
    │   ├── GeneratePage.tsx  # JD input + resume output
    │   └── SettingsPage.tsx  # API key display (read-only in PoC)
    ├── components/
    │   ├── Layout.tsx        # Sidebar nav + main content area
    │   ├── ArticleList.tsx
    │   ├── ArticleDetail.tsx
    │   ├── ArticleEditor.tsx
    │   ├── FileUpload.tsx
    │   ├── StoryForm.tsx
    │   ├── EducationForm.tsx
    │   ├── JobForm.tsx
    │   ├── ResumeViewer.tsx
    │   └── StreamingText.tsx # SSE consumer for streaming Claude output
    ├── hooks/
    │   ├── useArticles.ts
    │   └── useStream.ts     # SSE hook for streaming responses
    └── lib/
        └── api.ts            # Fetch wrapper for API calls
```

**End of day 1 checkpoint:** `docker compose up` boots both services. Express responds to `GET /api/health`. React renders a sidebar with placeholder pages. Hot reload works for both.

---

### Day 2: WikiStore + directory scaffold

**Morning — WikiStore interface and LocalWikiStore:**

```typescript
// src/services/wikiStore.ts

export interface WikiArticle {
  slug: string;
  path: string;        // relative path from wiki root
  metadata: Record<string, any>;  // parsed frontmatter
  content: string;     // markdown body
}

export interface WikiStore {
  read(relativePath: string): Promise<WikiArticle>;
  write(relativePath: string, metadata: Record<string, any>, content: string): Promise<void>;
  delete(relativePath: string): Promise<void>;
  list(directory?: string): Promise<WikiArticle[]>;
  exists(relativePath: string): Promise<boolean>;
}
```

**Important nuance on the WikiStore interface:** Keep it minimal. The temptation is to add `search()`, `findBySkill()`, `getBacklinks()`. Don't. Those are application-level concerns that belong in `wikiManager.ts`, not the storage interface. The WikiStore only does CRUD on files. This keeps the S3 migration trivial — S3 can do CRUD, it can't do queries.

The `list()` method returns full articles (metadata + content) because at <100 files, reading them all is fast and simplifies everything upstream. If this ever becomes slow, `list()` can return metadata-only and you add a separate `readContent()` method. Don't optimize for that now.

**Afternoon — Directory scaffold and startup routine:**

On API startup, check if the wiki directory exists. If not, create the full structure:

```
/data/Regista/
├── raw/                    # Original uploaded files
├── wiki/
│   ├── index.md            # Master index (auto-generated)
│   ├── experience/
│   ├── stories/
│   ├── education/
│   └── projects/
└── generated/
    ├── resumes/
    └── analysis/
```

Create a minimal `index.md`:

```markdown
---
type: index
article_count: 0
last_compiled: 2026-04-06T00:00:00Z
---

# Regista Wiki Index

No articles yet. Upload a resume or add your experience to get started.
```

**Afternoon — Frontmatter utilities:**

```typescript
// src/utils/frontmatter.ts
import matter from 'gray-matter';

export function parse(fileContent: string) {
  const { data, content } = matter(fileContent);
  return { metadata: data, content: content.trim() };
}

export function serialize(metadata: Record<string, any>, content: string): string {
  return matter.stringify(content, metadata);
}
```

**End of day 2 checkpoint:** WikiStore can read, write, list, and delete .md files. Directory auto-creates on startup. Write a quick test: create an article, read it back, verify frontmatter and content match.

---

### Day 3: Claude service + JSON extraction

**This is the most important utility in the entire project.** Get this right and every feature is straightforward. Get it wrong and you'll debug JSON parsing errors for the rest of the build.

**Morning — Claude API wrapper:**

```typescript
// src/services/claude.ts
import Anthropic from '@anthropic-ai/sdk';

export class ClaudeService {
  private client: Anthropic;

  constructor() {
    this.client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
  }

  async parse(systemPrompt: string, userContent: string): Promise<any> {
    // Non-streaming, for structured extraction (resume, story, JD analysis)
    const response = await this.client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }],
    });

    const text = response.content
      .filter(block => block.type === 'text')
      .map(block => block.text)
      .join('');

    return this.extractJSON(text);
  }

  async *stream(systemPrompt: string, userContent: string): AsyncGenerator<string> {
    // Streaming, for resume generation
    const stream = this.client.messages.stream({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }],
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield event.delta.text;
      }
    }
  }

  private extractJSON(text: string): any {
    // Strategy 1: Try parsing the whole response
    try { return JSON.parse(text); } catch {}

    // Strategy 2: Find JSON between ```json fences
    const fenced = text.match(/```json\s*([\s\S]*?)\s*```/);
    if (fenced) {
      try { return JSON.parse(fenced[1]); } catch {}
    }

    // Strategy 3: Find first { ... } or [ ... ] block
    const braceMatch = text.match(/\{[\s\S]*\}/);
    if (braceMatch) {
      try { return JSON.parse(braceMatch[0]); } catch {}
    }

    throw new Error('Could not extract valid JSON from Claude response');
  }
}
```

**Critical nuance on model selection:** Use `claude-sonnet-4-20250514` for the PoC, not Opus. Sonnet is faster, cheaper, and more than capable for structured extraction and resume writing. You'll burn through tokens during prompt iteration — Sonnet keeps costs manageable. The model string is a constant defined once, so swapping later is trivial.

**Afternoon — JSON extraction hardening + Zod schemas:**

```typescript
// src/schemas/resumeSchema.ts
import { z } from 'zod';

export const ExperienceSchema = z.object({
  role: z.string(),
  company: z.string(),
  start_date: z.string(),
  end_date: z.string().or(z.literal('Present')),
  summary: z.string(),
  accomplishments: z.array(z.string()),
  skills: z.array(z.string()),
});

export const ParsedResumeSchema = z.object({
  contact: z.object({
    name: z.string(),
    email: z.string().optional(),
    phone: z.string().optional(),
    location: z.string().optional(),
    linkedin: z.string().optional(),
    portfolio: z.string().optional(),
  }),
  experience: z.array(ExperienceSchema),
  education: z.array(z.object({
    institution: z.string(),
    degree: z.string(),
    field: z.string(),
    start_year: z.string().or(z.number()),
    end_year: z.string().or(z.number()),
    gpa: z.string().optional(),
    accomplishments: z.array(z.string()).optional(),
  })),
  skills: z.array(z.object({
    name: z.string(),
    category: z.string().optional(),
  })),
  certifications: z.array(z.object({
    name: z.string(),
    issuer: z.string().optional(),
    date: z.string().optional(),
  })).optional(),
});
```

**Important nuance on Zod schemas:** Make most fields optional or have fallbacks. Real resumes are wildly inconsistent. Some have no phone number. Some list education without GPAs. Some don't separate skills from tools. Your schema should be strict enough to catch garbage but loose enough to handle real variation. Use `.optional()` liberally and `.default([])` for arrays.

**Build a retry wrapper:**

```typescript
async parseWithRetry(
  systemPrompt: string,
  userContent: string,
  schema: z.ZodSchema,
  maxRetries = 2
): Promise<any> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await this.parse(systemPrompt, userContent);
      return schema.parse(result);
    } catch (error) {
      if (attempt === maxRetries) throw error;
      // On retry, append a stricter instruction
      systemPrompt += '\n\nIMPORTANT: Your previous response was not valid JSON. Return ONLY a JSON object with no other text, no markdown fences, no explanation.';
    }
  }
}
```

**End of day 3 checkpoint:** Claude service can call the API, extract JSON, and validate against Zod schemas. Test it manually: send a resume extraction prompt with real resume text, verify the parsed output matches the schema. This is your integration test — if this works, everything downstream will work.

---

### Day 4: Wiki manager + index rebuilder

**Morning — WikiManager service:**

This is the higher-level service that sits on top of WikiStore and handles application logic: creating articles with proper slugs, listing by category, rebuilding the index.

```typescript
// src/services/wikiManager.ts

export class WikiManager {
  constructor(private store: WikiStore) {}

  async createArticle(
    category: string,  // 'experience' | 'stories' | 'education' | 'projects'
    title: string,
    metadata: Record<string, any>,
    content: string
  ): Promise<WikiArticle> {
    const slug = slugify(title);
    const path = `wiki/${category}/${slug}.md`;

    const fullMetadata = {
      ...metadata,
      type: category,
      title,
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
    };

    await this.store.write(path, fullMetadata, content);
    await this.rebuildIndex();
    return this.store.read(path);
  }

  async listByCategory(category?: string): Promise<WikiArticle[]> {
    const dir = category ? `wiki/${category}` : 'wiki';
    const articles = await this.store.list(dir);
    // Filter out index files
    return articles.filter(a => !a.slug.startsWith('_') && a.slug !== 'index');
  }

  async rebuildIndex(): Promise<void> {
    const allArticles = await this.store.list('wiki');
    const filtered = allArticles.filter(a =>
      a.slug !== 'index' && !a.slug.startsWith('_')
    );

    const grouped = this.groupBy(filtered, a => a.metadata.type);
    const count = filtered.length;

    let indexContent = `# Regista Wiki Index\n\n`;
    for (const [type, articles] of Object.entries(grouped)) {
      indexContent += `## ${this.capitalize(type)} (${articles.length})\n`;
      for (const a of articles) {
        indexContent += `- **${a.metadata.title || a.slug}**`;
        if (a.metadata.company) indexContent += ` — ${a.metadata.company}`;
        if (a.metadata.start_date) indexContent += ` (${a.metadata.start_date}–${a.metadata.end_date || 'Present'})`;
        indexContent += `\n`;
      }
      indexContent += `\n`;
    }

    await this.store.write('wiki/index.md', {
      type: 'index',
      article_count: count,
      last_compiled: new Date().toISOString(),
    }, indexContent);
  }
}
```

**Important nuance on the index:** The index.md file serves two audiences. The LLM reads it to understand the scope of the wiki before deciding which articles to read in full. The frontend can also read it for a quick overview. Keep the index concise — one line per article with title, company, and dates. Don't put full summaries in the index; the LLM will read the full articles when it needs detail.

**Afternoon — Article CRUD endpoints:**

Wire up the REST routes:

```
GET    /api/articles              → list all, grouped by category
GET    /api/articles/:category    → list by category
GET    /api/articles/:category/:slug  → get single article
PUT    /api/articles/:category/:slug  → update article
DELETE /api/articles/:category/:slug  → delete article
```

**End of day 4 checkpoint:** You can create articles programmatically, list them by category, read individual articles, update them, and delete them. The index auto-rebuilds on every mutation. Test this by manually creating a few .md files and verifying the API returns them correctly.

---

## Phase 2: Ingestion features (Days 5–11)

Now you build the four ways data enters the wiki. The order is deliberate:
education first (simplest, no LLM), then resume (most complex), then stories
(medium complexity, builds on patterns from resume), then manual job entry.

### Day 5: Education form (no LLM, validates full stack)

**Why this is first:** Education entry is the simplest ingestion path — a form that writes directly to a .md file. No file upload, no LLM call, no parsing. This validates your entire stack end-to-end (React form → API endpoint → WikiStore → filesystem → read back in UI) before you add complexity.

**Morning — Backend endpoint:**

```
POST /api/ingest/education
Body: { institution, degree, field, startYear, endYear, gpa?, accomplishments? }
```

Endpoint validates input, constructs frontmatter + markdown body, calls `wikiManager.createArticle('education', ...)`.

**Afternoon — React form + wiki list:**

Build the education form with all fields. On submit, call the API, then navigate to the wiki page where the new article appears. This forces you to build the basic wiki list view — just a simple grouped list where each item shows title and metadata.

**End of day 5 checkpoint:** Fill out the education form, submit, see the article appear in the wiki list, click to view the rendered markdown. Edit the article, verify changes persist. This is your "hello world" for the entire system.

---

### Day 6–7: Resume ingestion

**This is the hardest feature and the one most likely to eat extra time.** Budget two full days.

**Day 6 morning — File upload endpoint + text extraction:**

```
POST /api/ingest/resume
Content-Type: multipart/form-data
Body: resume file (PDF or DOCX)
```

Use multer for file handling. Save the original to `raw/`. Extract text:

```typescript
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';

async function extractText(filePath: string, mimeType: string): Promise<string> {
  if (mimeType === 'application/pdf') {
    const buffer = await fs.readFile(filePath);
    const result = await pdfParse(buffer);
    return result.text;
  } else if (mimeType.includes('wordprocessing') || filePath.endsWith('.docx')) {
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value;
  }
  throw new Error('Unsupported file type. Upload a PDF or DOCX file.');
}
```

**Critical nuance on PDF extraction:** Test with at least 3 different real resumes before moving on. Common problems:
- Multi-column layouts extract as interleaved gibberish. pdf-parse reads left-to-right across the full page width, so a two-column resume produces sentences that alternate between columns.
- Headers and footers repeat on every page, cluttering the output.
- Some PDFs are image-based (scanned documents) and extract as empty strings.

For the PoC, handle these with a fallback: if extracted text is less than 100 characters, show a textarea and ask the user to paste their resume text manually. Don't try to solve OCR in a PoC.

**Day 6 afternoon — Resume parsing prompt:**

This is the prompt you'll iterate on most. Start with something like:

```typescript
export function resumeParserPrompt(): string {
  return `You are a resume parser. Extract structured information from the
following resume text. Return ONLY a valid JSON object matching this exact schema.
Do not include any text before or after the JSON.

{
  "contact": {
    "name": "string",
    "email": "string or null",
    "phone": "string or null",
    "location": "string or null",
    "linkedin": "string or null",
    "portfolio": "string or null"
  },
  "experience": [
    {
      "role": "exact job title",
      "company": "company name",
      "start_date": "YYYY-MM or YYYY format",
      "end_date": "YYYY-MM, YYYY, or Present",
      "summary": "1-2 sentence role summary",
      "accomplishments": ["bullet point 1", "bullet point 2"],
      "skills": ["skill1", "skill2"]
    }
  ],
  "education": [
    {
      "institution": "school name",
      "degree": "degree type (B.S., M.S., etc.)",
      "field": "field of study",
      "start_year": "YYYY",
      "end_year": "YYYY",
      "gpa": "GPA or null",
      "accomplishments": ["accomplishment 1"]
    }
  ],
  "skills": [
    { "name": "skill name", "category": "languages|frameworks|tools|platforms|soft_skills" }
  ],
  "certifications": [
    { "name": "cert name", "issuer": "issuing org", "date": "YYYY-MM or null" }
  ]
}

Rules:
- Extract ONLY what is explicitly stated. Do not infer or fabricate.
- If a field is not present in the resume, use null.
- For dates, normalize to YYYY-MM where possible. Use just YYYY if month is unclear.
- Skills should be specific technologies, not vague categories.
- Each accomplishment should be a single bullet point, preserving quantified metrics.`;
}
```

**Day 7 morning — Article creation from parsed data:**

Once Claude returns the parsed JSON, create wiki articles:

```typescript
async function createArticlesFromResume(parsed: ParsedResume): Promise<string[]> {
  const createdSlugs: string[] = [];

  // Create experience articles
  for (const exp of parsed.experience) {
    const article = await wikiManager.createArticle('experience', `${exp.role} at ${exp.company}`, {
      role: exp.role,
      company: exp.company,
      start_date: exp.start_date,
      end_date: exp.end_date,
      skills: exp.skills,
      source: 'resume',
    }, formatExperienceMarkdown(exp));
    createdSlugs.push(article.slug);
  }

  // Create education articles
  for (const edu of parsed.education) {
    const article = await wikiManager.createArticle('education', `${edu.degree} ${edu.field} at ${edu.institution}`, {
      institution: edu.institution,
      degree: edu.degree,
      field: edu.field,
      start_year: edu.start_year,
      end_year: edu.end_year,
      gpa: edu.gpa,
      source: 'resume',
    }, formatEducationMarkdown(edu));
    createdSlugs.push(article.slug);
  }

  return createdSlugs;
}
```

**Important nuance on re-ingestion:** The PM's roadmap mentions re-uploading a resume and diffing against existing articles. Skip this for the PoC. If the user uploads a new resume, show a warning: "This will replace your existing resume-sourced articles. Manual edits will be preserved in a backup." Then archive the old articles (move to a `wiki/_archive/` directory) and create fresh ones. Diffing is complex, error-prone, and not needed to validate the concept.

**Day 7 afternoon — Upload UI with fallback:**

Build the file upload component. Show a progress indicator with stages: "Uploading file... Extracting text... Analyzing with AI... Creating articles..." If text extraction fails or returns too little text, show the paste-text fallback textarea.

**End of day 7 checkpoint:** Upload a real resume PDF → see articles created in the wiki list → click each one to verify the content is accurate. Test with at least 2 different resumes.

---

### Day 8–9: Story ingestion

**Day 8 — Backend + prompt:**

```
POST /api/ingest/story
Body: { text: "user's story text" }
```

The STAR analysis prompt:

```typescript
export function storyAnalyzerPrompt(): string {
  return `You are a career coach analyzing a professional impact story.
Break this down using the STAR method and extract key information.
Return ONLY valid JSON matching this schema:

{
  "title": "short action-oriented title, e.g. 'Reduced API latency by 3x'",
  "company": "company name if mentioned, or null",
  "date": "approximate date if mentioned, or null",
  "situation": "the context, challenge, or problem (2-3 sentences)",
  "action": "what the person specifically did (2-3 sentences)",
  "result": "the outcome with quantified metrics where possible (1-2 sentences)",
  "key_deliverables": ["concrete deliverable 1", "concrete deliverable 2"],
  "skills": ["skill1", "skill2"],
  "impact_type": "efficiency | revenue | quality | leadership | cost",
  "quantified_impact": "e.g. '40% reduction in deploy time' or null"
}

Rules:
- The title should be specific and metric-driven when possible.
- Extract skills that were DEMONSTRATED, not just mentioned.
- If the user doesn't provide quantified results, set quantified_impact to null.
- Keep situation/action/result concise but complete.`;
}
```

**Important nuance:** Store the user's original text in the frontmatter as `original_text`. This is critical for the edit flow — when the user clicks "re-analyze," you send the original text back to Claude, not the previously parsed STAR structure. Without this, edits compound errors across re-analyses.

**Day 9 — Story UI + edit flow:**

Two paths for editing:
1. "Re-analyze" button: reopens the original text in a textarea. User edits the raw story, submits, Claude re-analyzes from scratch. Full article replacement.
2. "Edit fields" button: shows the parsed STAR fields as a form. User tweaks title, adjusts skills, refines the result statement. Saves directly without re-running Claude.

Both paths call `PUT /api/articles/stories/:slug`.

**End of day 9 checkpoint:** Write a story in the text area → see STAR breakdown in wiki → edit the story text and re-analyze → verify the article updates correctly. Test with a vague story ("I improved some stuff at work") and verify Claude still produces something reasonable.

---

### Day 10: Manual job entry

**This should be fast** — it's structurally identical to the education form but with different fields.

**Form fields:**
- Role title (required)
- Company (required)
- Start date (month/year picker, required)
- End date (month/year picker, or "Present" checkbox)
- Summary (textarea)
- Accomplishments (multi-line textarea, one per line)
- Skills (tag input)

On save, creates an experience article. No LLM needed for the basic entry.

**Optional: "Enhance with AI" button.** Takes the user's summary and accomplishments, sends to Claude with a prompt like "Polish these bullet points. Make them more action-oriented, add quantification where implied, and use strong action verbs. Preserve all factual content." Shows the enhanced version for the user to accept or reject.

**End of day 10 checkpoint:** Add a job manually, see it in the wiki alongside resume-imported jobs. Edit it. Delete it. Verify the index updates correctly.

---

### Day 11: Edit and delete polish across all article types

**Spend this day making sure CRUD is solid across all article types.** This is the "boring" day that prevents demo-killing bugs.

- Edit any article type: experience, education, story. Verify metadata and content both update correctly.
- Delete any article type. Verify it disappears from the list and the index rebuilds.
- Test edge cases: very long stories, resumes with 10+ jobs, education with no GPA, special characters in titles (apostrophes, ampersands).
- Verify that manually-added articles and resume-imported articles coexist cleanly in the same wiki.

---

## Phase 3: Resume generation (Days 12–16)

This is the payoff. Everything before this exists to make this work well.

### Day 12: JD analysis (Step 1)

```
POST /api/generate/analyze-jd
Body: { description: "full job description text" }
```

**JD analysis prompt:**

```typescript
export function jdAnalyzerPrompt(): string {
  return `Analyze this job description and extract structured requirements.
Return ONLY valid JSON matching this schema:

{
  "company": "company name",
  "role": "job title",
  "seniority": "junior | mid | senior | lead | staff | principal | director",
  "required_skills": ["skill1", "skill2"],
  "preferred_skills": ["skill1", "skill2"],
  "responsibilities": ["key responsibility 1", "key responsibility 2"],
  "keywords": ["important keyword for ATS matching"],
  "industry": "tech | finance | healthcare | retail | ...",
  "culture_signals": ["remote-friendly", "fast-paced", "collaborative", ...]
}

Rules:
- Distinguish between REQUIRED and PREFERRED skills carefully.
- Keywords should include specific technologies, methodologies, and domain terms
  that an ATS system would scan for.
- Culture signals are inferred from language in the posting.`;
}
```

Save the analysis as a .md file in `generated/analysis/` with a date-company slug. This is reusable for future cover letter generation.

**End of day 12 checkpoint:** Paste a real job description → see structured analysis → verify required vs. preferred skills are correctly distinguished. Test with 3 different JDs.

---

### Day 13–14: Wiki context assembly + resume generation (Step 2)

**Day 13 — Context assembly:**

This is the function that decides what the LLM reads when generating a resume. It's not trivial.

```typescript
async function assembleWikiContext(
  jdAnalysis: JDAnalysis,
  wikiManager: WikiManager
): Promise<string> {
  const allArticles = await wikiManager.listByCategory();

  // Always include: all experience, all education
  const experience = allArticles.filter(a => a.metadata.type === 'experience');
  const education = allArticles.filter(a => a.metadata.type === 'education');

  // Score stories by skill overlap with JD
  const stories = allArticles.filter(a => a.metadata.type === 'stories');
  const scoredStories = stories
    .map(s => ({
      article: s,
      score: countOverlap(s.metadata.skills || [], [
        ...jdAnalysis.required_skills,
        ...jdAnalysis.preferred_skills,
      ]),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);  // Top 5 most relevant stories

  // Include projects if they exist
  const projects = allArticles.filter(a => a.metadata.type === 'projects');

  // Assemble context
  let context = '# Candidate Professional Wiki\n\n';
  context += '## Experience\n\n';
  for (const a of experience) context += a.content + '\n\n---\n\n';
  context += '## Education\n\n';
  for (const a of education) context += a.content + '\n\n---\n\n';
  if (scoredStories.length > 0) {
    context += '## Impact Stories\n\n';
    for (const s of scoredStories) context += s.article.content + '\n\n---\n\n';
  }
  if (projects.length > 0) {
    context += '## Projects\n\n';
    for (const a of projects) context += a.content + '\n\n---\n\n';
  }

  return context;
}
```

**Critical nuance on token budgeting:** Count the characters in your assembled context and divide by 4 for a rough token estimate. Claude Sonnet supports 200K input tokens, so you have plenty of room for a personal wiki. But don't be lazy — if the context is 50K+ characters, you're wasting money on every generation. Log the context size so you can monitor it.

**Day 14 — Resume generation prompt + streaming endpoint:**

```typescript
export function resumeWriterPrompt(jdAnalysis: string, wikiContext: string): { system: string, user: string } {
  return {
    system: `You are an expert resume writer. Using the candidate's professional
wiki and the analyzed job description, create a tailored resume in clean markdown.

Rules:
- Prioritize experience and skills that match the job requirements.
- Mirror keywords from the job description naturally for ATS optimization.
- Quantify accomplishments with numbers, percentages, and metrics.
- Keep to approximately 500-600 words (1 page equivalent).
- Use strong action verbs (Led, Architected, Reduced, Shipped, Mentored).
- Order sections by relevance to THIS specific role.
- Do NOT fabricate experience. Only use information from the wiki.
- If the candidate lacks a required skill, simply omit it.
- Format as clean markdown with clear section headers.

Output format:
# [Candidate Name]
[email] | [phone] | [location] | [linkedin/portfolio if available]

## Professional summary
[2-3 sentences tailored to this specific role]

## Experience
### [Role] — [Company] ([start]–[end])
- [accomplishment matching JD, quantified]
- [accomplishment matching JD, quantified]

## Projects (if relevant to JD)
### [Project name]
- [relevant technical detail]

## Education
### [Degree] — [School] ([years])

## Skills
[comma-separated, ordered by relevance to JD]`,

    user: `## Job Description Analysis
${jdAnalysis}

## Candidate Wiki
${wikiContext}

Generate the tailored resume now.`
  };
}
```

**Streaming endpoint:**

```typescript
router.post('/api/generate/resume', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const jdAnalysis = req.body.jdAnalysis;
    const wikiContext = await assembleWikiContext(jdAnalysis, wikiManager);
    const { system, user } = resumeWriterPrompt(
      JSON.stringify(jdAnalysis),
      wikiContext
    );

    let fullResponse = '';
    for await (const chunk of claude.stream(system, user)) {
      fullResponse += chunk;
      res.write(`data: ${JSON.stringify({ type: 'chunk', text: chunk })}\n\n`);
    }

    // Save the generated resume
    const slug = slugify(`${jdAnalysis.company}-${jdAnalysis.role}`);
    const datestamp = new Date().toISOString().split('T')[0];
    await wikiManager.store.write(
      `generated/resumes/${datestamp}-${slug}.md`,
      {
        type: 'generated_resume',
        company: jdAnalysis.company,
        role: jdAnalysis.role,
        generated: new Date().toISOString(),
        source_jd: jdAnalysis,
      },
      fullResponse
    );

    res.write(`data: ${JSON.stringify({ type: 'done', slug: `${datestamp}-${slug}` })}\n\n`);
    res.end();
  } catch (error) {
    res.write(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`);
    res.end();
  }
});
```

**End of day 14 checkpoint:** Paste a job description → watch a tailored resume stream onto the screen → verify it references actual wiki content, not fabricated experience.

---

### Day 15–16: Resume generation frontend + edit + history

**Day 15 — Streaming UI:**

Build the `StreamingText` component that consumes SSE events and renders markdown progressively:

```typescript
// src/hooks/useStream.ts
export function useStream(url: string) {
  const [text, setText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async (body: any) => {
    setText('');
    setIsStreaming(true);
    setError(null);

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    // Parse SSE events from the stream
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = JSON.parse(line.slice(6));
          if (data.type === 'chunk') setText(prev => prev + data.text);
          if (data.type === 'error') setError(data.message);
          if (data.type === 'done') setIsStreaming(false);
        }
      }
    }
    setIsStreaming(false);
  };

  return { text, isStreaming, error, start };
}
```

**Important nuance on the streaming UX:** Don't render the markdown on every single chunk — it causes flickering as react-markdown re-parses incomplete markdown (e.g., a half-finished bold tag). Instead, debounce the markdown rendering to every 100ms, or render as plain text during streaming and switch to formatted markdown once streaming completes.

**Day 16 — Edit mode + history:**

After generation, the user can toggle edit mode to modify the markdown directly. A split-pane view (editor on left, preview on right) works well here. Save writes back to `generated/resumes/` via a PUT endpoint.

Resume history is a simple list page that reads from `generated/resumes/` and displays each resume with company, role, and date. Click to view or re-edit.

**End of day 16 checkpoint:** Full flow works end-to-end: ingest resume → add stories → paste JD → streaming resume → edit → save → find it in history.

---

## Phase 4: Polish + demo readiness (Days 17–21)

### Day 17: Error handling

- Every API endpoint wrapped in try/catch with meaningful error responses
- Claude failures: retry 2x, then return `{ error: 'AI processing failed. Please try again.' }`
- File upload: validate MIME type and size (<10MB) before processing
- Frontend: toast notifications for errors, not raw error dumps

### Day 18: Loading states + empty states

- Skeleton loaders for wiki list
- Streaming cursor animation during resume generation
- Step-by-step progress for resume ingestion: "Uploading → Extracting text → Analyzing → Creating articles"
- Empty states with guidance: "No articles yet" with buttons pointing to ingest flows

### Day 19: Docker production build

- Multi-stage Dockerfile for API (compile TS → slim runtime image)
- React production build served by Express `express.static`
- Verify: `docker compose up` from a clean clone with only `.env` works first try
- Test on a second machine if possible

### Day 20: README + documentation

- Clear setup instructions (prerequisites, clone, .env, docker compose up)
- Architecture overview with directory structure
- Feature walkthrough with expected behavior
- Known limitations and future work

### Day 21: End-to-end testing + bug fixes

Run through the complete flow 3 times with different data:
1. Your own resume + your own stories + a real job posting you'd apply to
2. A friend's resume + different job posting
3. Edge case: minimal resume (one job, no projects) + senior role JD

Fix any bugs found. Prioritize: if it breaks the demo flow, fix it. If it's cosmetic, log it and move on.

---

## What's explicitly NOT in this PoC

- Skill articles and proficiency scoring (the LLM reads skills from article frontmatter — good enough)
- Backlinks and wikilinks (the LLM finds connections by reading content — no linking engine needed)
- In-memory article caching (disk reads are fast enough at this scale)
- Resume re-ingestion with diffing (archive and re-create is simpler)
- GitHub integration (cut from PoC to keep scope tight; add in v0.2)
- Cover letter generation
- PDF export
- Company research / web search
- Any authentication or multi-user support

---

## Summary of deviations from PM roadmap

| PM proposed | Engineering decision | Rationale |
|---|---|---|
| 14 days | 21 days | Realistic for solo dev including prompt iteration and Docker debugging |
| MongoDB | Local filesystem | Aligns with wiki architecture; LLM reads .md files directly |
| In-memory cache | Read from disk | Premature optimization at <100 articles |
| Skill aggregation service | Skills as frontmatter tags | LLM doesn't need separate skill articles to generate resumes |
| Backlink engine | No backlinks in PoC | LLM finds connections by reading content, not following links |
| Resume re-ingestion diff | Archive and re-create | Diffing is complex and error-prone; not needed for PoC validation |
| GitHub integration in MVP | Deferred to v0.2 | Reduces scope; can validate core loop without it |
| 5 sprints | 4 phases | Cleaner grouping: infra → ingestion → generation → polish |

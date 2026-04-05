# TODOS.md

Deferred work captured during engineering review (2026-04-04).

---

## v1.1

### T-001: Post-generation citation check

**What:** After generating a resume or cover letter, run a verification pass that maps each bullet/claim in the output back to a specific source in the profile.

**Why:** The v1 "no fabrication" guarantee is prompt-only — Claude is instructed not to fabricate, but nothing verifies the output at runtime. A citation check would catch hallucinated metrics, invented titles, or unsourced achievements. Could also become a UI feature: "every bullet is sourced" with inline attribution.

**Pros:** Strengthens the trust guarantee from aspirational to architectural. Differentiates from every other AI resume tool.

**Cons:** Complex to implement correctly. May produce false positives (paraphrased claims that are semantically faithful but textually different). Requires the profile to have enough structure for source matching.

**Context:** Start with: after generation, pass the output + full profile to a `verify_citations.md` prompt. Prompt returns a structured list: `[{claim, source_file, source_excerpt, verdict: match|paraphrase|unsourced}]`. Flag any `unsourced` claims to the user.

**Depends on:** Stable generation pipeline from v1.

---

### T-002: Compile step context overflow for large profiles

**What:** Handle the case where `compile_wiki.md` input exceeds the context window (~60-80K tokens). Triggered by: 15+ year career, 50+ stories, 20+ repos.

**Why:** The current plan sends all raw inputs to `compile_wiki.md` in a single call. For large profiles this will fail (silent truncation or API error) with no fallback behavior defined.

**Pros:** Makes jobCraft viable for senior engineers with long careers.

**Cons:** Adds complexity to the compile step.

**Context:** Suggested approach — compile in two passes:
1. Pass 1: `experience.md` + `projects.md` + `skills.md` from resume + GitHub (typically 20-30K tokens)
2. Pass 2: `stories/` compilation — process stories in batches of 10, appending to the stories index

Alternatively: add a `--chunked` flag to `jobcraft compile` that triggers the two-pass approach when the input exceeds a configurable token threshold.

**Trigger condition:** Input to `compile_wiki.md` exceeds 50K tokens (check via `count_tokens` before calling).

**Depends on:** v1 compile pipeline.

---

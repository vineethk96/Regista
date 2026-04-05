# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Regista is a Tauri v2 desktop application (Rust backend + React/TypeScript frontend) that maintains a local professional wiki and generates tailored resumes via a two-step LLM chain.

**Stack:** Tauri v2, React 19, TypeScript, Vite, Vitest, React Router v6

## Commands

```bash
# Start the dev server (Vite + Tauri hot-reload)
npm run tauri dev

# Run frontend tests (Vitest)
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage report
npm run test:coverage

# TypeScript type check
npx tsc --noEmit

# Build for production
npm run tauri build
```

## Data Directory

All user data lives at `~/Regista/` (never committed to git):

```
~/Regista/
  wiki/
    experience/    # one .md file per job role
    stories/       # STAR-analyzed impact stories
    projects/      # GitHub project summaries
    education/     # education entries
    skills/        # auto-generated skill articles
  raw/             # original uploaded resume files (never auto-deleted)
  generated/
    resumes/       # tailored resumes: YYYY-MM-DD-{company-slug}.md
  config.json      # non-sensitive preferences (provider choice, theme)
```

API keys (LLM, GitHub PAT) are stored in the OS keychain — never in `config.json` or localStorage.

## Architecture

- **File I/O** lives in Tauri Rust commands (`src-tauri/src/commands/`). The React frontend never touches the filesystem directly — always goes through `invoke()`.
- **LLM calls** go through the `LLMProvider` interface in `src/lib/llm/`. No direct SDK imports outside that directory.
- **Wiki state** lives entirely in `.md` files. `WikiManager` (`src/lib/wiki/manager.ts`) is the central write path for all ingest features.
- **Every LLM response is validated with Zod** before writing to the wiki. On failure: retry up to 3×, then surface a typed error.

## Conventions

- CSS Modules for component styles (`.module.css` files co-located with components).
- Tauri commands: `#[tauri::command] async fn snake_case() -> Result<T, String>`
- TypeScript: strict mode, no `any`, errors are typed (not raw strings).
- Tests mirror source structure. Mock `@tauri-apps/api/core` in unit tests via `src/__mocks__/`.
- Conventional commits: `feat(scope): subject`, `fix(scope): subject`, etc.

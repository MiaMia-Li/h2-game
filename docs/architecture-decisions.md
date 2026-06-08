# Architecture Decision Records — AI Code Review Pipeline

> This document captures the key design decisions made during the design of this pipeline, including the context, options considered, and rationale for each choice.

---

## ADR-001: Deployment Target — GitHub Actions vs Webhook Service vs GitHub App

**Date:** 2026-06-08  
**Status:** Accepted

### Context
The pipeline needs a trigger mechanism to respond to Pull Request events on GitHub. Three viable approaches exist.

### Options Considered

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| **GitHub Actions** | Workflow runs inside GitHub CI/CD | Zero infra, native integration, free for public repos, secrets management built-in | Cold start per PR, 6-hour job limit |
| Webhook Service | Standalone server (Express/FastAPI) on Render/Railway | Always-on, full control, streaming | Requires infra, deployment cost, secret handling |
| GitHub App | Registered app with OAuth, installable on orgs | Production-grade, multi-repo, marketplace publishable | Complex setup (JWT auth, App registration), more overhead for MVP |

### Decision
**GitHub Actions** — zero infrastructure to maintain, secrets and `GITHUB_TOKEN` are built-in, trigger configuration is declarative and version-controlled alongside the code.

### Consequences
- Each PR review spins up a fresh Ubuntu runner (~30s startup overhead)
- No persistent state between runs (acceptable — each PR is stateless)
- Switching to a webhook service later requires only moving `src/` with no logic changes

---

## ADR-002: Implementation Language — TypeScript (Node.js)

**Date:** 2026-06-08  
**Status:** Accepted

### Context
The review script needs to call two external APIs (OpenAI and GitHub) and run in a GitHub Actions runner. Language choice affects developer experience, library availability, and CI startup time.

### Options Considered

| Option | AI Library | GitHub Library | Type Safety | CI Speed |
|--------|-----------|----------------|-------------|----------|
| **TypeScript** | `openai` npm v4 | `@octokit/rest` | Full | Fast (tsx, no compile step) |
| Python | `openai` PyPI | `PyGitHub` | Partial (mypy opt-in) | Moderate |
| Go | Manual HTTP | `google/go-github` | Full | Fast (binary) |

### Decision
**TypeScript with `tsx` runner** — the `openai` npm SDK and `@octokit/rest` are the most actively maintained and best typed clients for their respective APIs. `tsx` eliminates the compile step in CI, keeping the workflow fast.

### Consequences
- `tsx` adds ~1s to startup vs a compiled binary — acceptable
- ESM (`"type": "module"`) required for `tsx` + modern imports — `.js` extensions on relative imports
- Future: can compile to a single binary with `esbuild` if startup becomes an issue

---

## ADR-003: AI Output Format — Function Calling vs Free-text Parsing

**Date:** 2026-06-08  
**Status:** Accepted

### Context
The AI must return structured review data (file, line number, severity, category, message) that maps directly to GitHub inline comment API parameters. Two approaches exist for getting structured output from an LLM.

### Options Considered

| Option | Reliability | Implementation Complexity | Token Cost |
|--------|-------------|--------------------------|------------|
| **Function calling (tool use)** | High — schema enforced by API | Low — JSON.parse directly | Same |
| Free-text + regex/prompt parsing | Low — hallucination risk | High — brittle, needs fallback | Same |
| JSON mode (`response_format`) | Medium — valid JSON but no schema | Medium — manual schema validation | Same |

### Decision
**OpenAI function calling** with `tool_choice: { type: "function", function: { name: "submit_review" } }` — forces the model to always call the function, guaranteeing the response matches the schema. No brittle regex parsing.

### Consequences
- Response is always parseable via `JSON.parse(toolCall.function.arguments)`
- Schema acts as documentation of the contract between prompt and code
- If the model fails to call the function (edge case), we throw with a clear error message

---

## ADR-004: Review Granularity — Inline + PR Summary vs Summary Only

**Date:** 2026-06-08  
**Status:** Accepted

### Context
GitHub supports two levels of PR feedback: a top-level PR review comment (summary) and inline comments attached to specific file+line positions. Each has different implementation complexity and UX trade-offs.

### Options Considered

| Option | UX Quality | Implementation Complexity | API Calls |
|--------|------------|--------------------------|-----------|
| **Inline + Summary** | Highest — mirrors human review UX | Medium | 1 (createReview bundles both) |
| Summary only | Medium — requires jumping to files manually | Low | 1 |
| File-by-file comments | Medium | Low | N (one per file) |

### Decision
**Inline + PR Summary in a single `createReview` call** — the GitHub `POST /pulls/{n}/reviews` API accepts both `body` (summary) and `comments[]` (inline) in one request, so there's no extra API cost. This is how human reviewers work.

### Consequences
- `nitpick`-severity comments are filtered from inline to avoid noise (still appear in summary table)
- Review event is `REQUEST_CHANGES` when errors are found, `COMMENT` otherwise — blocks merge appropriately
- The `side: "RIGHT"` parameter targets new-file line numbers (post-diff), which matches what the AI receives

---

## ADR-005: Diff Handling Strategy — Structured Extraction vs Raw Patch

**Date:** 2026-06-08  
**Status:** Accepted

### Context
The GitHub API returns diffs in unified patch format (e.g., `@@ -10,5 +10,7 @@\n+added line`). The AI needs to know which lines are new and their exact line numbers to produce accurate inline comments. Feeding raw patch text risks line number hallucination.

### Options Considered

| Option | Accuracy | Prompt Clarity | Complexity |
|--------|----------|----------------|------------|
| **Structured extraction** | High — explicit `L42: content` | High | Medium (diff parser) |
| Raw patch only | Medium — model must interpret `+/-` | Low | Low |
| Full file content | High | High | High — large token cost |

### Decision
**Structured extraction**: parse the unified diff to build a `Map<lineNumber, lineContent>` for added lines, then format as `L42: const token = ...` before sending to the AI. Include the raw patch as secondary context.

### Consequences
- `parser.ts` handles the hunk header regex (`@@ -a,b +c,d @@`) to track running line numbers
- AI sees clean line number → content mapping, reducing off-by-one errors
- Binary files (no `patch` field) are filtered out automatically

---

## ADR-006: Token Budget — Truncation at 12,000 Characters

**Date:** 2026-06-08  
**Status:** Accepted

### Context
GPT-4o has a 128k context window, but sending very large diffs increases cost and response latency. Large PRs (500+ lines) are also harder to review meaningfully in one pass.

### Decision
Truncate combined diff at **12,000 characters** (~3,000 tokens) with an explicit `[... diff truncated ...]` marker so the AI knows it has partial context. This covers the majority of real-world PRs.

### Consequences
- Very large PRs get partial reviews — acceptable for MVP
- Future: chunk by file and make multiple AI calls for large PRs, aggregating results
- The truncation note prevents the AI from confidently reviewing code it hasn't seen

---

## System Flow Summary

```
GitHub PR event (opened / synchronize / reopened)
              │
              ▼
   GitHub Actions runner starts
              │
              ▼
   npm ci  ──►  tsx src/index.ts
              │
              ├─ 1. @octokit/rest: GET /pulls/{n}/files
              │        → [{filename, patch, additions, deletions}]
              │
              ├─ 2. parser.ts: unified diff → Map<line, content> per file
              │
              ├─ 3. Format: "File: foo.ts\nL42: const x = ..."
              │
              ├─ 4. openai SDK: gpt-4o, function calling
              │        → {summary, risk_level, comments[], positive_aspects[]}
              │
              └─ 5. @octokit/rest: POST /pulls/{n}/reviews
                       body: PR summary markdown
                       comments: [{path, line, side:"RIGHT", body}]
                       event: REQUEST_CHANGES | COMMENT
```

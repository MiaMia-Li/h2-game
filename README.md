# AI Code Review Pipeline

Automatically reviews Pull Requests using GPT-4o. Posts inline comments on specific lines and a PR-level summary — no server required, runs entirely in GitHub Actions.

## How It Works

```
PR opened/updated → GitHub Actions → fetch diff → GPT-4o (function calling) → inline + summary comments
```

See [docs/architecture-decisions.md](docs/architecture-decisions.md) for detailed design rationale.

## Setup

### 1. Add your OpenAI API key as a GitHub Secret

Repo → **Settings → Secrets and variables → Actions → New repository secret**

| Name | Value |
|------|-------|
| `OPENAI_API_KEY` | Your OpenAI API key |

`GITHUB_TOKEN` is provided automatically by GitHub Actions.

### 2. That's it

The workflow triggers automatically on every PR. No additional configuration needed.

## What You Get

**PR Summary Comment:**
```
## 🤖 AI Code Review

> Added user auth handler. Logic correct but missing input validation on token path.

Risk: 🟡 MEDIUM | Files: 2 | Issues: 1 errors · 1 warnings · 2 suggestions

### Issues
| | Category | Location | Issue |
|---|---|---|---|
| 🔴 | bug | `src/auth.ts:42` | Possible undefined access |
| 🟡 | security | `src/auth.ts:18` | Token not validated before use |

### Positive Aspects
- ✅ Consistent error handling pattern
- ✅ Good test coverage for happy path
```

**Inline comment on `src/auth.ts:42`:**
```
🔴 ERROR — bug

`user` may be undefined if the DB query returns no results.

Suggestion:
if (!user) throw new AuthError('User not found');
```

## Project Structure

```
.github/workflows/ai-review.yml   # GitHub Actions trigger
src/
  index.ts    # Entry point — orchestrates fetch → analyze → post
  github.ts   # GitHub API: fetch PR files, post review + inline comments
  ai.ts       # OpenAI client with function calling
  parser.ts   # Unified diff → structured {line → content} map
  prompt.ts   # System prompt + function calling schema
  types.ts    # TypeScript interfaces
docs/
  architecture-decisions.md       # ADRs for all major design choices
```

## Local Testing

```bash
npm install

export OPENAI_API_KEY="sk-..."
export GITHUB_TOKEN="ghp_..."       # PAT with repo scope
export PR_NUMBER="1"
export REPO_OWNER="MiaMia-Li"
export REPO_NAME="h2-game"

npm run review
```

## Key Design Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Trigger | GitHub Actions | Zero infra, `GITHUB_TOKEN` built-in |
| Language | TypeScript + tsx | Best-typed OpenAI + GitHub SDKs |
| AI output | Function calling | Schema-enforced JSON, no brittle parsing |
| Review style | Inline + Summary | Mirrors human reviewer UX |
| Diff handling | Structured extraction | Explicit line numbers → fewer AI hallucinations |

Full rationale: [docs/architecture-decisions.md](docs/architecture-decisions.md)

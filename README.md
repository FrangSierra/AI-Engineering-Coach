<h1 align="center">AI Engineer Coach</h1>

<p align="center">
<strong>Private AI coding practice analytics.</strong><br>
Offline-first localhost dashboard for Codex, Claude, OpenCode, VS Code, Xcode Copilot, and GitHub Copilot CLI logs.
</p>

<p align="center">
<a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
<img alt="Localhost MVP" src="https://img.shields.io/badge/MVP-localhost-2ea043">
<img alt="Offline first" src="https://img.shields.io/badge/privacy-offline--first-6f42c1">
</p>

---

## What It Is

AI Engineer Coach is now an offline-first localhost Node app for private AI coding practice analytics. It reads supported local log/profile sources, parses them on your machine, and serves the reused webview UI in a browser through local fetch/RPC endpoints.

The MVP does not depend on OpenCode, VS Code, Copilot, or any other single tool at runtime. OpenCode is one supported local source. VS Code remains an adapter/source, not the core runtime for the localhost app.

Core guarantees:

- No network calls in MVP localhost paths.
- No VS Code dependency in local app code paths.
- Local app data stays local under `~/.ai-engineer-coach/` where applicable.
- Localhost UI reuses the existing webview pages through browser `fetch` and local `/api/rpc`.

## Supported Local Sources

The local parser can read configured local data from:

| Source | Role |
| --- | --- |
| Codex | Local session logs and workspace context. |
| Claude Code | Local project/session logs and Claude-specific context files. |
| OpenCode | Local OpenCode storage; supported source only, not a runtime dependency. |
| VS Code / VS Code Insiders | Workspace storage and extension-host chat logs where available. |
| Xcode Copilot | Local SQLite conversation logs. |
| GitHub Copilot CLI | Local session state/history and reported model usage. |

## Quick Start

Install dependencies, build the app, then run the localhost server:

```bash
npm install
npm run build
node dist/local-app/server.js --port 3998
```

Open [http://localhost:3998](http://localhost:3998).

Health check:

```bash
curl http://localhost:3998/api/health
```

Useful focused checks:

```bash
npm run typecheck
npm run test
npm run build
npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
```

Packaging the VS Code extension adapter still exists for compatibility:

```bash
npm run package
```

That is not required to run the localhost MVP.

## Pages

### Observe

| Page | Status | Description |
| --- | --- | --- |
| Dashboard | Supported | Practice score cards, trends, activity charts, workspace/harness breakdowns, score evidence, and context-management signals. |
| Timeline | Supported | Session timeline, day drilldowns, overlap detection, and session detail. |
| Coding Moments | Supported | Local screenshot gallery and lazy session image extraction where source logs include images. |

### Measure

| Page | Status | Description |
| --- | --- | --- |
| Output | Supported | Generated code volume by language, workspace, model, and harness. |
| Token Economy | Supported | Local token ledger, measured/tokenized/estimated/correlated/unknown confidence labels, static local pricing assumptions, savings estimators, cost estimate, calls saved, dashboard charts, filters, history, and drilldowns. Prompt-text repeated-prompt analysis is disabled by default. |
| Patterns | Supported | Activity heatmaps, project patterns, work-life balance signals, and workflow clustering. |
| Burndown | Hidden in localhost MVP | Legacy token budget page stays gated while Token Economy owns current token/cost reporting. |

### Improve

| Page | Status | Description |
| --- | --- | --- |
| Anti-Patterns | Supported | Built-in and local rule findings, score cards, coverage, editor, and rule heatmap. The app ships 45 built-in rules and the localhost Rules view must show those 45 built-ins. A score of 100 means no loaded rule crossed its threshold for the current data; it does not mean perfect usage. |
| Skill Finder Lite | Supported | Offline repeated-prompt clustering, deterministic triage, local `SKILL.md` draft generation, and browser download. Community catalog discovery is disabled in the offline MVP. |
| Context Health | Supported | Tool-profile-aware checks for Codex, Claude Code, GitHub Copilot, OpenCode, or mixed usage. Codex-only workspaces are not penalized for missing Claude or Copilot files. |
| Context Management | Supported | Context utilization, saturation, compaction, limited-session, and score-history signals. |
| Hardening | Supported inside Context Health | Local rubric for instructions, repo system of record, progressive disclosure, state continuity, initialization, scope control, verification ladder, runtime observability, tool safety, feedback promotion, and clean exit. Shows evidence, missing checks, not-applicable checks, score history, and next action. |

### Explore, Level Up, Privacy

| Page | Status | Description |
| --- | --- | --- |
| Data Explorer | Supported | Local schema browser, distributions, and ad-hoc field exploration. |
| Rule Playground | Supported | Offline DSL field browser, function catalog, metrics, parser coverage, parser preview, and expression evaluation. |
| Learning | Supported under Level Up | Deterministic offline quizzes, resource suggestions, code-comparison rounds, and did-you-know cards generated from local analytics/templates. |
| Achievements | Supported under Level Up | XP, streaks, achievement state, and local persistence through `~/.ai-engineer-coach/view-state.json`. |
| Agentic SDLC | Explicit unsupported state in localhost MVP | Fails closed with a placeholder; no network behavior. |
| Share | Explicit unsupported state in localhost MVP | Fails closed with a placeholder; no social share/network behavior in MVP. |
| Privacy | Supported | Read/write inventory, offline status, MVP upload status, local full-prompt persistence setting, cache clear, and redacted export. |

## Privacy And Offline Model

Default mode is offline. The MVP must not call GitHub APIs, Microsoft services, Copilot LLM APIs, OpenAI/Anthropic APIs, remote catalogs, or social sharing endpoints.

Local reads are limited to configured local log/profile paths and explicitly selected context-health files. Local writes are app-owned cache, settings, progress/achievement state, local rule files created by the user, and exports requested by the user.

Default local app storage:

```text
~/.ai-engineer-coach/
```

Current localhost files there include parsed analytics cache, sidebar stats, `view-state.json`, and `settings.json`.

Redacted local exports must not contain:

- prompts or responses,
- file paths, repo names, or workspace names,
- exact timestamps,
- screenshots,
- raw session/request/workspace identifiers,
- code snippets,
- tool confirmations,
- TODO snapshots,
- custom instructions,
- auth tokens or environment variables.

Exports may include aggregate counts, score buckets, confidence breakdowns, and aggregate Token Economy totals/savings, with raw identifiers replaced by per-export aliases.

## Architecture

The target shape separates reusable core logic from runtime-specific adapters:

```text
packages/core or src/core
  parsers, analyzers, rules, scoring, token economy, privacy-safe exports

packages/ui or src/webview
  reused webview pages, shared components, runtime-neutral client helpers

apps/local or src/local-app
  Node localhost server, static UI host, local file/cache adapters

apps/vscode or src/extension.ts
  VS Code extension adapter, command shell, webview bridge, optional IDE integrations
```

Current localhost flow:

```text
local logs -> parser -> analyzer -> local cache -> localhost API -> reused browser UI
```

Important local endpoints include:

- `GET /api/health`
- `POST /api/reload`
- `GET /api/dashboard`
- `POST /api/rpc`
- `GET /api/view-state`
- `POST /api/view-state`
- `GET /api/privacy/inventory`
- `GET /api/privacy/settings`
- `POST /api/privacy/settings`
- `GET /api/privacy/export`
- `POST /api/cache/clear`

The browser UI should call the runtime-neutral client helpers in `src/webview/app-client.ts` and `src/webview/shared.ts`. Localhost pages should not call `acquireVsCodeApi()` or import VS Code APIs.

## Contributor Workflow

Work one feature at a time and keep diffs tight. Do not add network calls to MVP paths. Do not add VS Code dependencies to local app code paths.

Verification expectations:

| Change type | Minimum useful checks |
| --- | --- |
| Docs only | Run spellcheck when available. |
| Core/parser/analyzer | Focused unit tests plus `npm run typecheck`. |
| Server/API | Focused unit/API tests plus `npm run typecheck`. |
| UI behavior | Playwright localhost smoke for affected pages plus `npm run typecheck`. |
| Cross-cutting | `npm run check` when practical; record known pre-existing gaps if it cannot pass. |

Before ending a completed task, record verification, inspect the diff, and commit verified work.

## Upstream

This project is a fork of Microsoft's AI Engineering Coach repository, adapted into an offline-first localhost app.

## License

[MIT](LICENSE)

## Disclaimer

This fork is **not** an official Microsoft product and is not part of any Microsoft service or support offering. It is provided as-is with no warranties or guarantees.

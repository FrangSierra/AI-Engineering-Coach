# Target Architecture

## Module Boundaries

The port should separate reusable logic from runtime-specific adapters.

```text
packages/core
  parsers
  analyzers
  rule engine
  achievements
  data schemas

packages/ui
  current webview pages
  shared components
  browser-safe client API

apps/local
  Node localhost server
  static UI host
  local file/cache adapters

apps/vscode
  current VS Code extension adapter
  VS Code webview bridge
  VS Code auth/LLM integrations
```

Current repo may evolve toward this structure incrementally. Do not move files broadly until a task requires it.

## Adapter Interfaces

The UI should call a runtime-neutral client:

```ts
interface AppClient {
  request<T>(method: string, params?: Record<string, unknown>): Promise<T>;
  getState(): unknown;
  setState(state: unknown): void;
}
```

Adapters:
- VS Code: `postMessage` bridge.
- Local app: `fetch('/api/rpc')` browser adapter, plus focused REST endpoints.

Current UI seam:
- `src/webview/app-client.ts` owns the runtime-specific client implementation.
- `src/webview/shared.ts` exposes `rpc`, `getViewState`, and `mergeViewState` so page modules do not call `acquireVsCodeApi()` directly.

LLM providers should be optional:
- `none`,
- `rules`,
- `ollama`,
- `lmstudio`,
- `openai`,
- `copilot-vscode`.

Catalog providers should be optional:
- bundled snapshot,
- local folder,
- remote GitHub.

## Server Shape

Local server should expose small endpoints:
- `GET /api/health`
- `POST /api/reload`
- `GET /api/dashboard`
- `POST /api/rpc`
- `GET /api/view-state`
- `POST /api/view-state`
- `GET /api/session/:id`
- `GET /api/images`
- `GET /api/privacy/inventory`
- `GET /api/privacy/settings`
- `POST /api/privacy/settings`
- `GET /api/privacy/export`
- `POST /api/cache/clear`

Exact API can change during implementation, but every endpoint must be covered by tests or Playwright if user-visible.

## Data Flow

```text
local logs -> parser -> analyzer -> local cache -> API -> reused UI
```

No MVP data flow may require network access.

## Scope Guard

When porting, prefer adapter extraction over UI rewrite. Preserve existing page behavior unless the selected task requires a product change.

## Documentation As Source Of Truth

Progress files track what happened. Documentation explains what exists and why.

Every implementation task must decide whether durable docs need updates:
- new or changed module boundary: update this file,
- new or changed user-facing scope: update `docs/PRODUCT.md`,
- new or changed data movement, storage, or network behavior: update `docs/PRIVACY_MODEL.md`,
- new or changed VS Code coupling: update `docs/porting-vscode-coupling.md`,
- new public local API shape: update this file.

When no docs update is needed, record that decision in `progress.md` for the task.

## Current Local Port State

Completed porting groundwork:
- VS Code coupling has been mapped in `docs/porting-vscode-coupling.md`.
- Core public API facade has been introduced in `src/core/public-api.ts`.
- VS Code language-model rule compilation has been moved behind a webview adapter.
- A guard test checks production `src/core` files for forbidden VS Code imports/API markers.
- Local app server skeleton exists under `src/local-app/` with a health route and reused webview static host.
- Local app server exposes `POST /api/reload`, `GET /api/dashboard`, `POST /api/rpc`, and `POST /api/cache/clear` using the core public API and in-memory parsed state.
- Local `/api/rpc` covers the primary observe/measure pages: dashboard, timeline, output, patterns, and data explorer.
- Local `/api/rpc` also covers offline improvement flows for anti-pattern rules, rule editor previews, rule playground schema/expression evaluation, and context health/context management. Local natural-language rule compilation uses the heuristic compiler unless an explicit provider is injected; occurrence explanations that require an IDE/cloud LLM return a disabled offline response in the local MVP.
- Anti-Patterns loads built-in DSL rules by default and can also load personal/project rule layers. The page shows rule coverage counts and explains that a 100 score means no loaded rule crossed its threshold for the current data, not that usage is perfect. Build output copies built-in rules/metrics to `dist/rules` and `dist/metrics`; the loader must resolve both source/extension layouts and the localhost bundle layout where `dist/local-app/server.js` loads sibling `../rules` and `../metrics`.
- Local skill finder lite reuses workflow clustering, applies deterministic offline triage for repeated prompts, generates template-based `SKILL.md` drafts locally, and exports drafts through browser download. Community catalog discovery stays disabled in the offline localhost MVP.
- Local app parser cache and sidebar stats now live under `~/.ai-engineer-coach/`.
- Webview RPC/state access now flows through `src/webview/app-client.ts`, with page modules using runtime-neutral helpers from `src/webview/shared.ts`.
- Browser local UI loads the reused webview bundle from `dist/webview/`, asks the local app to reload parsed data on startup, then uses the browser `AppClient` to target local endpoints.
- Browser local UI now also hydrates and persists Level Up `learningState` and `achievementState` through `GET/POST /api/view-state`, backed by `~/.ai-engineer-coach/view-state.json`, so learning XP, streaks, achievement unlock dates, and cached quiz templates survive browser storage resets.
- Local `/api/rpc` now also covers Coding Moments image gallery data and lazy screenshot extraction through `getImageGallery` and `getSessionImages`, plus Anti-Patterns DSL parser coverage diagnostics through `getParserCoverage` and `getParserPreview`, so localhost can reuse those existing pages without VS Code.
- Local `/api/rpc` now also covers the Level Up analytics primitives `getFlowState`, `getHourlyDistribution`, `getConsumption`, and `getWorkspaceDeps`, so the reused Learning and Achievements tabs render in localhost mode without VS Code RPC support.
- Local `/api/rpc` now also covers deterministic offline Learning generators through `generateLearningQuiz`, `generateLearningResources`, `generateCodeComparison`, and `generateDidYouKnow`, so the reused Learning tab stays interactive on localhost without VS Code or cloud-backed LLM calls. Quiz and Slop or Not generators rotate away from seen prompts when possible and recycle local templates after exhaustion so repeated local play keeps working.
- Codex sessions use a stable workspace id derived from `cwd`, and the localhost Context Health scan resolves that `cwd` as the workspace root. This lets Codex-heavy repositories with `AGENTS.md`, skills, prompts, or other context files be scored from their real repo files instead of being treated as unresolved external sessions.
- Local Context Health now infers an active tool profile from matching harnesses, lets the user override it to `Codex`, `Claude Code`, `GitHub Copilot`, `OpenCode`, or `mixed`, and filters context-file scoring/readiness checks to the relevant tool files so Codex-only workspaces are not penalized for missing Claude or Copilot-specific setup.
- Config Health now returns `harnessHardening`, a tool-profile-aware rubric derived from `docs/HARDENING_RULES.md`. It scores instructions, repository system-of-record, progressive disclosure, state continuity, initialization, scope control, verification ladder, runtime observability, tool safety, feedback promotion, and clean exit behavior, with evidence, missing items, not-applicable notes, and the next best action.
- The Context Health page includes a Hardening sub-tab that exposes the `harnessHardening` rubric in the Improve area. It shows selected/inferred tool profile, current and previous-period score, delta, next action, all dimension scores, evidence, missing checks, and not-applicable checks.
- Remaining explicit localhost gaps are now the unsupported SDLC/Share tabs. Unsupported localhost gaps continue to fail closed with explicit placeholders instead of surfacing raw `unknown_rpc_method` errors.
- Local privacy controls now expose `GET /api/privacy/inventory`, `GET/POST /api/privacy/settings`, and `GET /api/privacy/export`. The browser Privacy page shows offline/read/write inventory, persists the full-prompt persistence preference under `~/.ai-engineer-coach/settings.json`, calls `POST /api/cache/clear`, and downloads a redacted local export that aliases raw session/request/workspace identifiers and removes prompt/response text, file paths, workspace names, exact timestamps, code snippets, tool confirmations, TODO snapshots, and custom instructions.
- Practice score cards are now computed after merging detector findings with config-health and context-management findings. `context-management` is a first-class scored practice group, so dashboard identity, Anti-Patterns score cards, and Context Health findings no longer disagree silently on context-related problems. Config Health workspace activity also applies date filters to request-level activity before computing request counts, session counts, and latest activity.
- Context Management workspace scores penalize sustained average utilization, saturation rate, peak utilization spikes, limited-session share, and compactions. A workspace with low average utilization but many limited sessions or near-full token curves should no longer receive a high green score.
- Token Economy has a core ledger and savings estimator model in `src/core/token-economy.ts`, plus a dashboard projection in `src/core/token-economy-dashboard.ts`. The ledger normalizes per-request log counters, session shutdown model usage, optional local tokenization of allowed prompt/response text, local static pricing assumptions, and missing-token states into entries labeled `measured`, `tokenized`, `estimated`, `correlated`, or `unknown`. The estimator report computes repeated-prompt waste, retry waste, compression savings, skill savings, hardening ROI, calls saved, cost savings, context headroom, waste score, and savings score with explicit formulas and confidence labels. Local `/api/rpc` exposes `getTokenEconomyDashboard`, and the reused webview includes a Token Economy Measure tab with score cards, usage/cost graphics, top sinks, savings opportunities, filters, drilldowns, missing-data states, savings history, confidence labels, and local what-if pricing controls. Redacted privacy exports include only aggregate Token Economy totals, savings summary, and confidence breakdowns, not raw session/request/workspace identifiers or text.
- The MVP trust/value pass is recorded in `docs/MVP_TRUST_VALUE_PASS.md`. Localhost error fallbacks now use browser-safe guidance that tells users to refresh the browser page or clear the local cache from Privacy instead of using a VS Code command-palette reload path.

Next architectural step:
- design the opt-in Phase 2 leaderboard payload schema before any sync, upload, server, or leaderboard implementation.

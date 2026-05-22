# Session Handoff

## Current State

Harness setup, documentation memory rules, VS Code coupling map, core public API extraction, core no-VS-Code-import guard, local server skeleton, reload/dashboard API routes, local app cache namespace migration, runtime-neutral webview client seam, localhost reused UI shell, primary observe/measure page local data wiring, offline local rules/context-health wiring, Codex workspace-root Context Health support, offline skill finder lite, localhost Coding Moments image gallery RPC, localhost Anti-Patterns DSL parser coverage diagnostics, expanded localhost Playwright smoke coverage, localhost Level Up analytics primitive wiring, deterministic offline Learning generators with shuffled answers, repeated Learning quiz/Slop or Not play, persisted localhost Level Up progress state, localhost Privacy inventory/controls, the pre-Phase-2 product/code audit, score model consistency, and hardened redacted export identifiers are complete for the offline-first MVP port.

## Current Task

User-reported Context Health/Codex scoring concern and deterministic Learning answers are fixed. `M8-04` harden redacted export identifiers remains done.

Implemented:
- Codex sessions use a stable workspace id derived from `cwd`.
- External harness workspace records use session `cwd` as the workspace path when available, so Context Health can scan Codex repo files like `AGENTS.md`.
- Quiz choices and Slop or Not snippets are deterministically shuffled while preserving the correct answer.
- Quiz and Slop or Not round DOM is keyed so next-question/next-round renders get fresh enabled buttons.
- Offline quiz generation rotates away from seen solved/failed prompts when possible.
- Slop or Not recycles local comparison templates after every available title has been seen.
- Redacted exports still alias raw `sessionId`, `requestId`, and workspace identifiers as `session-N`, `request-N`, and `workspace-N`.

## Next Exact Step

Begin `P2-01`: design leaderboard payload schema.

Focus:
1. Define the opt-in aggregate payload shape before any server or sync implementation.
2. Add schema tests that reject forbidden fields from `docs/PRIVACY_MODEL.md`.
3. Keep prompts, responses, paths, repo/workspace names, screenshots, exact timestamps, raw sessions, tokens, and environment variables out of upload payloads.
4. Update `docs/ARCHITECTURE.md` or `docs/PRIVACY_MODEL.md` if the durable Phase 2 schema contract changes.

## Blockers

Do not implement Phase 2 upload/sync/server behavior before `P2-01` defines and verifies the schema.

Known repo-wide verification gap: `npm run check` fails during lint on `src/core/public-api.test.ts:136` (`@typescript-eslint/unbound-method`). This is pre-existing and was recorded by `M8-02`.

## Verification State

Run during `M8-04`:

```bash
npx vitest run src/local-app/privacy.test.ts src/local-app/server.test.ts
npm run typecheck
npm run build
node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed.

Run for the Learning repeat bug fix:

```bash
npx vitest run src/local-app/learning-content.test.ts src/local-app/server.test.ts src/webview/page-learning-templates.test.ts
npm run typecheck
npm run build
npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
```

Result: all listed checks passed. First Playwright attempt failed before test code on Chromium launch with `SIGTRAP` / `kill EPERM`; direct retry passed.

Run for the Context Health / answer-order fix:

```bash
npx vitest run src/core/parser-codex-extra.test.ts src/core/config-health-helpers.test.ts src/core/analyzer-config.test.ts src/local-app/learning-content.test.ts src/local-app/server.test.ts src/webview/page-learning-templates.test.ts
npm run typecheck
npm run build
npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed. Sandboxed Playwright failed before test code on Chromium launch with `SIGTRAP` / `kill EPERM`; escalated Playwright retry passed.

## Docs Memory Decision

Updated `docs/PRIVACY_MODEL.md` because redacted export privacy behavior changed. Updated `docs/ARCHITECTURE.md` because the current local privacy/export contract, next architectural step, offline Learning repeat behavior, and Codex workspace-root Context Health behavior changed. No `docs/PRODUCT.md` update was needed because product scope did not change.

Score-history drilldowns for Anti-Patterns and charts remain unimplemented. Treat them as separate UI work before assuming users can see month-over-month improvement from each score card.

## Scope Reminder

Work exactly one ready task next: `P2-01`. Do schema design and validation only; do not add upload/sync/network behavior in that task.

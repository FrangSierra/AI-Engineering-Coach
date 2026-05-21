# Session Handoff

## Current State

Harness setup, documentation memory rules, VS Code coupling map, core public API extraction, core no-VS-Code-import guard, local server skeleton, reload/dashboard API routes, local app cache namespace migration, runtime-neutral webview client seam, localhost reused UI shell, primary observe/measure page local data wiring, offline local rules/context-health wiring, offline skill finder lite, localhost Coding Moments image gallery RPC, localhost Anti-Patterns DSL parser coverage diagnostics, expanded localhost Playwright smoke coverage, localhost Level Up analytics primitive wiring, deterministic offline Learning generators, persisted localhost Level Up progress state, localhost Privacy inventory/controls, the pre-Phase-2 product/code audit, and score model consistency are complete for the offline-first port.

## Current Task

`M8-03` fix score model consistency is done.

Implemented:
- Config-health and context-management anti-patterns are merged before score-card calculation.
- `context-management` is now a visible scored practice group and weekly score series.
- Date-filtered Config Health workspace activity counts matching request/session activity instead of all-time activity.

## Next Exact Step

Begin `M8-04`: harden redacted export identifiers.

Focus:
1. Replace exported raw `sessionId`, `requestId`, and workspace identifiers with stable per-export aliases.
2. Keep redacted exports local downloads only.
3. Add tests proving raw IDs, paths, workspace names, prompts, responses, exact timestamps, code snippets, TODO snapshots, and custom instructions are absent.
4. Keep `P2-01` blocked until `M8-04` is complete.

## Blockers

Do not start Phase 2 online work before `M8-04` is complete. `P2-01` is blocked on `M8-04`.

Known repo-wide verification gap: `npm run check` fails during lint on `src/core/public-api.test.ts:136` (`@typescript-eslint/unbound-method`). This is pre-existing and was recorded by `M8-02`.

## Verification State

Run during `M8-03`:

```bash
npx vitest run src/core/analyzer.test.ts src/core/analyzer-patterns.test.ts src/core/analyzer-config.test.ts src/core/antipatterns-e2e.test.ts
npx vitest run src/local-app/server.test.ts
npm run typecheck
npm run build
npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed.

Note: `npx cspell --no-must-find-files docs/ARCHITECTURE.md progress.md session-handoff.md` was also attempted and failed on existing project vocabulary (`ollama`, `lmstudio`, `reprioritized`, `unported`, `Graphify`). It was not used as the `M8-03` completion gate.

## Docs Memory Decision

Updated `docs/ARCHITECTURE.md` because the durable score contract and Config Health filtering behavior changed. No `docs/PRODUCT.md` or `docs/PRIVACY_MODEL.md` update was needed because product scope and privacy rules did not change.

## Scope Reminder

Work exactly one ready task next: `M8-04`. Keep `P2-01` blocked until raw export identifiers are aliased.

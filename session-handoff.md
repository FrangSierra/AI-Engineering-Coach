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

Begin `M8-05`: add score history drilldowns.

Focus:
1. Make dashboard, Anti-Patterns, Context Health, and Context Management scores clickable or otherwise inspectable.
2. Show current value, previous comparable period, delta, and the underlying evidence that drove the score.
3. Add unit coverage for previous-period comparison calculations.
4. Add Playwright coverage proving users can inspect score/card/chart history and improvement/regression state.
5. Keep Phase 2 online work blocked until `M8-05` through `M8-13` are complete.

## Blockers

Do not implement Phase 2 upload/sync/server behavior before `M8-05` score history drilldowns, `M8-06` tool-profile-aware context scoring, `M8-07` Copilot-biased recommendation cleanup, `M8-08` harness hardening rubric, `M8-09` Improve hardening surface, `M8-10` Token Economy data model, `M8-11` savings estimators, `M8-12` Token Economy dashboard, and `M8-13` MVP trust/value pass are complete.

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

Score-history drilldowns for Anti-Patterns and charts are tracked as `M8-05`. Tool-profile-aware context scoring is tracked as `M8-06`. Copilot-biased MVP recommendation cleanup is tracked as `M8-07`. Harness hardening rubric work is tracked as `M8-08`. Improve hardening surface work is tracked as `M8-09`. Token Economy data model, estimators, and dashboard are tracked as `M8-10`, `M8-11`, and `M8-12`. A broader MVP trust/value pass is tracked as `M8-13`. `P2-01` is blocked on `M8-13`.

Updated `docs/PRODUCT.md` with the durable product rule that Context Health scoring and recommendations must follow the selected or inferred AI tool profile. Codex-only users should not lose score for missing Claude- or Copilot-specific files.

Added `docs/HARDENING_RULES.md` as the durable source for adopted harness-hardening rules from WalkingLabs, OpenAI, Anthropic, and Martin Fowler. Updated `docs/PRODUCT.md` so hardening feedback is MVP scope.

Added `docs/TOKEN_ECONOMY.md` as the durable source for Token Economy. Updated `docs/PRODUCT.md` so Token Economy is MVP scope. Token/cost/savings/calls-saved metrics must carry confidence labels: measured, tokenized, estimated, correlated, or unknown.

## Scope Reminder

Work exactly one ready task next: `M8-05`. Do score history/explainability only; do not add upload/sync/network behavior in that task. After `M8-05`, complete `M8-06` through `M8-12` before the final `M8-13` trust/value pass.

# Session Handoff

## Current State

Harness setup, documentation memory rules, VS Code coupling map, core public API extraction, core no-VS-Code-import guard, local server skeleton, reload/dashboard API routes, local app cache namespace migration, runtime-neutral webview client seam, localhost reused UI shell, primary observe/measure page local data wiring, offline local rules/context-health wiring, Codex workspace-root Context Health support, offline skill finder lite, localhost Coding Moments image gallery RPC, localhost Anti-Patterns DSL parser coverage diagnostics, expanded localhost Playwright smoke coverage, localhost Level Up analytics primitive wiring, deterministic offline Learning generators with shuffled answers, repeated Learning quiz/Slop or Not play, persisted localhost Level Up progress state, localhost Privacy inventory/controls, the pre-Phase-2 product/code audit, score model consistency, hardened redacted export identifiers, and score history drilldowns are complete for the offline-first MVP port.

## Current Task

`M8-05` is complete.

Implemented:
- Added `src/webview/score-drilldown.ts` plus unit coverage for previous-period math.
- Added weekly `scoreHistory` to `ContextManagementData` and analyzer coverage for multi-week context score history.
- Dashboard and Anti-Patterns score cards now expose inline detail panels with current score, recent weekly history, delta, and evidence.
- Context Health score cards now compare the current range against the previous comparable range and expose concrete low-scoring contributors or missing readiness signals.
- Context Management now exposes inline score drilldowns backed by real weekly context-management score history.
- Localhost Playwright fixture now includes recent multi-week token data so score drilldowns are exercised end-to-end.

## Next Exact Step

Begin `M8-06`: add tool-profile-aware context scoring.

Focus:
1. Let users select or confirm active tool profile: Codex, Claude Code, Copilot, OpenCode, or mixed.
2. Make Context Health scoring and hardening checks apply only to relevant tool files/rules.
3. Prove Codex-only workspaces are not penalized for missing Copilot or Claude files, and vice versa.
4. Add localhost UI coverage for selected/inferred tool profile and tool-specific recommendation state.
5. Keep Phase 2 online work blocked until `M8-06` through `M8-13` are complete.

## Blockers

Do not implement Phase 2 upload/sync/server behavior before `M8-06` tool-profile-aware context scoring, `M8-07` Copilot-biased recommendation cleanup, `M8-08` harness hardening rubric, `M8-09` Improve hardening surface, `M8-10` Token Economy data model, `M8-11` savings estimators, `M8-12` Token Economy dashboard, and `M8-13` MVP trust/value pass are complete.

Known repo-wide verification gap: `npm run check` fails during lint on `src/core/public-api.test.ts:136` (`@typescript-eslint/unbound-method`). This is pre-existing and was recorded by `M8-02`.

## Verification State

Run for `M8-05`:

```bash
rtk proxy npx vitest run src/webview/score-drilldown.test.ts src/core/context-management.test.ts
rtk npm run typecheck
rtk npm run build
rtk proxy npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed.

## Docs Memory Decision

No `docs/` update needed for `M8-05`. Task changed inline score explainability UX and supporting calculations but did not change durable product scope, architecture boundaries, privacy behavior, or setup/verification policy.

`M8-06` is now ready. `M8-07` through `M8-13` remain blocked behind it. `P2-01` stays blocked on `M8-13`.

## Scope Reminder

Work exactly one ready task next: `M8-06`. Do tool-profile-aware context scoring only; do not start Copilot-bias cleanup, hardening surface work, Token Economy work, or any Phase 2 sync/upload behavior in that task.

# Session Handoff

## Current State

Harness setup, documentation memory rules, VS Code coupling map, core public API extraction, core no-VS-Code-import guard, local server skeleton, reload/dashboard API routes, local app cache namespace migration, runtime-neutral webview client seam, localhost reused UI shell, primary observe/measure page local data wiring, offline local rules/context-health wiring, Codex workspace-root Context Health support, offline skill finder lite, localhost Coding Moments image gallery RPC, localhost Anti-Patterns DSL parser coverage diagnostics, expanded localhost Playwright smoke coverage, localhost Level Up analytics primitive wiring, deterministic offline Learning generators with shuffled answers, repeated Learning quiz/Slop or Not play, persisted localhost Level Up progress state, localhost Privacy inventory/controls, the pre-Phase-2 product/code audit, score model consistency, hardened redacted export identifiers, score history drilldowns, and tool-profile-aware Context Health scoring are complete for the offline-first MVP port.

## Current Task

`M8-06` is complete.

Implemented:
- Added `src/core/tool-profile.ts` with harness-to-profile inference, profile-aware config file filtering, and shared recommendation copy.
- Context Health now infers the active tool profile from matching harnesses, allows a local UI override to `Codex`, `Claude Code`, `GitHub Copilot`, `OpenCode`, or `mixed`, and filters instruction/skill/agent/hook checks to the relevant tool files only.
- Claude hook readiness is now marked not applicable outside Claude profiles, so Codex/OpenCode/Copilot workspaces are not penalized for missing `.claude/settings.json` hooks.
- Localhost Context Health now shows selected vs inferred profile state plus profile-specific setup guidance, and the local fallback workspace health payload carries the new profile fields.

## Next Exact Step

Begin `M8-07`: remove Copilot-biased MVP recommendations.

Focus:
1. Audit localhost tips, suggestions, reviews, docs content, SDLC guidance, Skill Finder copy, Learning copy, and Context Health copy for default Copilot/GitHub assumptions.
2. Keep neutral/default copy tool-agnostic unless the selected or inferred profile includes Copilot/GitHub.
3. Reuse `tool-profile` helpers where possible instead of scattering new profile switches.
4. Add representative tests for Codex, Claude, and Copilot recommendation differences.
5. Keep Phase 2 online work blocked until `M8-07` through `M8-13` are complete.

## Blockers

Do not implement Phase 2 upload/sync/server behavior before `M8-07` Copilot-biased recommendation cleanup, `M8-08` harness hardening rubric, `M8-09` Improve hardening surface, `M8-10` Token Economy data model, `M8-11` savings estimators, `M8-12` Token Economy dashboard, and `M8-13` MVP trust/value pass are complete.

Known repo-wide verification gap: `npm run check` fails during lint on `src/core/public-api.test.ts:136` (`@typescript-eslint/unbound-method`). This is pre-existing and was recorded by `M8-02`.

## Verification State

Run for `M8-06`:

```bash
rtk proxy npx vitest run src/core/tool-profile.test.ts src/core/config-health-helpers.test.ts src/core/analyzer-config.test.ts src/webview/panel-rpc.test.ts src/local-app/server.test.ts
rtk npm run typecheck
rtk npm run build
rtk proxy npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed.

## Docs Memory Decision

Updated `docs/ARCHITECTURE.md` because localhost Context Health now has a durable selected/inferred tool-profile scoring contract. No `docs/PRODUCT.md` or `docs/PRIVACY_MODEL.md` update was needed because product scope and privacy rules were already current.

`M8-07` is now ready. `M8-08` through `M8-13` remain blocked behind it. `P2-01` stays blocked on `M8-13`.

## Scope Reminder

Work exactly one ready task next: `M8-07`. Do recommendation copy cleanup only; do not start hardening rubric/surface work, Token Economy work, or any Phase 2 sync/upload behavior in that task.

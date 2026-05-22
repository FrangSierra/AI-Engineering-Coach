# Session Handoff

## Current State

Harness setup, documentation memory rules, VS Code coupling map, core public API extraction, core no-VS-Code-import guard, local server skeleton, reload/dashboard API routes, local app cache namespace migration, runtime-neutral webview client seam, localhost reused UI shell, primary observe/measure page local data wiring, offline local rules/context-health wiring, Codex workspace-root Context Health support, offline skill finder lite, localhost Coding Moments image gallery RPC, localhost Anti-Patterns DSL parser coverage diagnostics, expanded localhost Playwright smoke coverage, localhost Level Up analytics primitive wiring, deterministic offline Learning generators with shuffled answers, repeated Learning quiz/Slop or Not play, persisted localhost Level Up progress state, localhost Privacy inventory/controls, the pre-Phase-2 product/code audit, score model consistency, hardened redacted export identifiers, score history drilldowns, tool-profile-aware Context Health scoring, neutral default MVP recommendations, the code-level harness hardening rubric, and Context Management score calibration are complete for the offline-first MVP port.

## Current Task

`M8-08` is complete. A follow-up user-reported Context Management score calibration bug is also fixed.

Implemented:
- Added `src/core/hardening-rubric.ts` with the 11 `docs/HARDENING_RULES.md` dimensions: instructions, repository system-of-record, progressive disclosure, state continuity, initialization, scope control, verification ladder, runtime observability, tool safety, feedback promotion, and clean exit.
- Exposed `harnessHardening` on Config Health with overall score, per-dimension scores, evidence, missing items, not-applicable notes, tool profile, and next action.
- Kept tool safety profile-aware: Codex/OpenCode/Copilot are not penalized for missing Claude hooks; Claude and mixed profiles score hook coverage only where applicable.
- Updated `docs/ARCHITECTURE.md` for the new Config Health payload contract.
- Updated Context Management scoring so high peak utilization, many limited sessions, and saturation spikes reduce the workspace score even when average utilization looks moderate.

## Next Exact Step

Begin `M8-09`: expose hardening feedback in Improve.

Focus:
1. Add a Hardening surface, likely under Improve/Context Health, using existing `harnessHardening` data.
2. Show selected/inferred tool profile, overall score, each dimension score, evidence, missing items, not-applicable notes, and next action.
3. Add score history/detail calculations only if needed for the surface.
4. Add Playwright coverage for opening the surface and inspecting dimension evidence/not-applicable items.
5. Do not start Token Economy or Phase 2 sync/upload work.

## Blockers

Do not implement Phase 2 upload/sync/server behavior before `M8-09` hardening UI, `M8-10` Token Economy data model, `M8-11` savings estimators, `M8-12` Token Economy dashboard, and `M8-13` MVP trust/value pass are complete.

Known repo-wide verification gap: `npm run check` fails during lint on `src/core/public-api.test.ts:136` (`@typescript-eslint/unbound-method`). This is pre-existing and was recorded by `M8-02`.

Unrelated dirty files before and after this run:
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`

## Verification State

Run for `M8-08`:

```bash
rtk proxy npx vitest run src/core/hardening-rubric.test.ts src/core/analyzer-config.test.ts
rtk proxy npx vitest run src/core/context-management.test.ts
rtk npm run typecheck
rtk npm run build
rtk rg -n "Repository System Of Record|Progressive Disclosure|Verification Ladder|Runtime Observability|Tool Safety|Feedback Promotion|Clean Exit|docs/HARDENING_RULES.md" src/core/hardening-rubric.ts src/core/hardening-rubric.test.ts docs/ARCHITECTURE.md
rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed.

## Docs Memory Decision

Updated `docs/ARCHITECTURE.md` because Config Health API shape, durable hardening-rubric data contract, and Context Management score semantics changed. No `docs/PRODUCT.md` or `docs/PRIVACY_MODEL.md` update was needed because product scope and privacy behavior were already current.

`M8-09` is now ready. `M8-10` through `M8-13` remain blocked behind it. `P2-01` stays blocked on `M8-13`.

## Scope Reminder

Work exactly one ready task next: `M8-09`. Build the hardening UI only; do not start Token Economy or Phase 2 online behavior.

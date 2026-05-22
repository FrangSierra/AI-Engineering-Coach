# Session Handoff

## Current State

Harness setup, documentation memory rules, VS Code coupling map, core public API extraction, core no-VS-Code-import guard, local server skeleton, reload/dashboard API routes, local app cache namespace migration, runtime-neutral webview client seam, localhost reused UI shell, primary observe/measure page local data wiring, offline local rules/context-health wiring, Codex workspace-root Context Health support, offline skill finder lite, localhost Coding Moments image gallery RPC, localhost Anti-Patterns DSL parser coverage diagnostics, expanded localhost Playwright smoke coverage, localhost Level Up analytics primitive wiring, deterministic offline Learning generators with shuffled answers, repeated Learning quiz/Slop or Not play, persisted localhost Level Up progress state, localhost Privacy inventory/controls, the pre-Phase-2 product/code audit, score model consistency, hardened redacted export identifiers, score history drilldowns, tool-profile-aware Context Health scoring, and neutral default MVP recommendations are complete for the offline-first MVP port.

## Current Task

`M8-07` is complete.

Implemented:
- Neutralized default Copilot/GitHub-biased recommendation copy in Anti-Patterns recommendation checks, built-in rule guidance, SDLC recommendation text, Learning and Patterns visible labels, localhost static context review/fallback suggestions, and generated rule templates.
- Kept Copilot/GitHub file guidance profile-gated through Context Health Copilot profile paths.
- Added regressions proving Codex default suggestions do not recommend `.github/`/Copilot files and Playwright coverage for Codex, Claude, and Copilot Context Health recommendation differences.

## Next Exact Step

Begin `M8-08`: add harness hardening rubric.

Focus:
1. Turn `docs/HARDENING_RULES.md` into code-level rubric dimensions.
2. Keep scoring/evidence tool-profile-aware for Codex, Claude Code, GitHub Copilot, OpenCode, and mixed workspaces.
3. Cover not-applicable states so tools are not penalized for another tool's files/hooks.
4. Add unit tests for scoring, evidence, and profile differences.
5. Do not start hardening UI surface, Token Economy, or Phase 2 sync/upload work.

## Blockers

Do not implement Phase 2 upload/sync/server behavior before `M8-08` harness hardening rubric, `M8-09` Improve hardening surface, `M8-10` Token Economy data model, `M8-11` savings estimators, `M8-12` Token Economy dashboard, and `M8-13` MVP trust/value pass are complete.

Known repo-wide verification gap: `npm run check` fails during lint on `src/core/public-api.test.ts:136` (`@typescript-eslint/unbound-method`). This is pre-existing and was recorded by `M8-02`.

## Verification State

Run for `M8-07`:

```bash
rtk proxy npx vitest run src/core/config-health-helpers.test.ts src/core/analyzer-patterns.test.ts src/core/tool-profile.test.ts src/local-app/server.test.ts src/webview/panel-rpc.test.ts
rtk npm run typecheck
rtk npm run build
rtk rg -n "Begin using GitHub Copilot|Ask Copilot|Use Copilot|give Copilot|Using [0-9{].*Copilot features|Copilot can help|Try using Copilot|Copilot's responses|Copilot usage|\\.github/copilot-instructions.md or \\.instructions.md|GitHub Agentic Workflows|Open projects in VS Code|Busiest Copilot Files|No requests use Copilot skills|Copilot gives better answers" src/core src/webview src/local-app tests || true
rtk proxy npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed; targeted biased-copy search returned no matches.

## Docs Memory Decision

No `docs/` update needed. Durable product rule for tool-profile-aware recommendations was already captured in `docs/PRODUCT.md`; this task aligned UI/rule copy and tests to that existing contract.

`M8-08` is now ready. `M8-09` through `M8-13` remain blocked behind it. `P2-01` stays blocked on `M8-13`.

## Scope Reminder

Work exactly one ready task next: `M8-08`. Do rubric/data logic only; do not start hardening UI surface, Token Economy, or Phase 2 sync/upload behavior.

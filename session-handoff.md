# Session Handoff

## Current State

The offline-first localhost MVP port is complete through the MVP trust/value pass. Core extraction, local server/UI reuse, supported MVP pages, offline learning, privacy controls, score consistency, tool-profile-aware recommendations, harness hardening, Context Management calibration, Token Economy ledger/estimators/dashboard, and the final trust/value pass are done.

After `M8-13`, a user-reported calculation check fixed two narrow issues:
- selected tool profiles now carry into previous comparable score windows, so hardening/context deltas compare the same selected profile;
- Token Economy savings score keeps one decimal place, so real sub-1% savings no longer rounds to `0%`.

Another user-reported trust fix updated Anti-Patterns so the page shows loaded/triggered rule coverage and explains that `100` means no loaded rule crossed threshold for the current data, not perfect usage. Empty filters/repos now show a no-data warning instead of looking confidently healthy.

## Current Task

`M8-13` is complete.

Implemented:
- Added `docs/MVP_TRUST_VALUE_PASS.md` with keep/fix/defer decisions for score surfaces, Context Health, harness hardening, Token Economy, Privacy/cache, unsupported localhost states, and Phase 2 gating.
- Fixed localhost error fallback guidance so browser users see refresh/cache-clear recovery instructions instead of a VS Code command-palette reload.
- Added unit and Playwright regression coverage for browser-safe error fallback copy.

## Next Exact Step

Begin `P2-01`: design the leaderboard payload schema.

Focus:
1. Define the opt-in aggregate payload shape and forbidden fields.
2. Add schema tests proving prompts, responses, file paths, repo/workspace names, screenshots, exact timestamps, raw session records, tokens, and env vars are rejected.
3. Do not implement sync, upload, server, account, or leaderboard runtime behavior in this task.

## Blockers

Do not implement Phase 2 upload/sync/server behavior before `P2-01` schema and privacy validation are complete.

Known repo-wide verification gap: `npm run check` fails during lint on `src/core/public-api.test.ts:136` (`@typescript-eslint/unbound-method`). This is pre-existing and was recorded by `M8-02`.

Unrelated dirty files before and after this run:
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`

## Verification State

Run for `M8-13`:

```bash
rtk proxy npx vitest run src/webview/webview-smoke.test.ts src/webview/app-client.test.ts
rtk npm run typecheck
rtk npm run build
rtk proxy npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed.

Run after the user-reported calculation fixes:

```bash
rtk proxy npx vitest run src/core/token-economy.test.ts src/core/token-economy-dashboard.test.ts src/webview/score-drilldown.test.ts
rtk npm run typecheck
rtk npm run build
rtk proxy npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
```

Result: all listed checks passed.

Run after the Anti-Patterns score-explanation fix:

```bash
rtk proxy npx vitest run src/local-app/server.test.ts src/webview/score-drilldown.test.ts
rtk npm run typecheck
rtk npm run build
rtk proxy npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts
rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

Result: all listed checks passed.

## Docs Memory Decision

Added `docs/MVP_TRUST_VALUE_PASS.md` because the audit outcome and Phase 2 gate decisions are durable contributor context.

Updated `docs/ARCHITECTURE.md` because localhost error-recovery behavior and the next architectural step changed.

No `docs/PRODUCT.md` update was needed because product scope did not change. No `docs/PRIVACY_MODEL.md` update was needed because data movement, storage, exports, and network rules did not change.

After the user-reported calculation fixes, updated `docs/TOKEN_ECONOMY.md` because savings score precision changed. No privacy/product doc update was needed.

After the Anti-Patterns score-explanation fix, updated `docs/ARCHITECTURE.md` because score semantics and rule coverage UI changed durably. No privacy/product doc update was needed.

`P2-01` is now ready.

## Scope Reminder

Work exactly one ready task next: `P2-01`. Design and test the schema only; no Phase 2 network implementation.

# MVP Trust And Value Pass

Date: 2026-05-23

## Scope

This pass reviewed the offline localhost MVP surfaces that can affect user trust before Phase 2 work:
- dashboard and Anti-Patterns score cards,
- Context Health and Context Management evidence/history,
- harness hardening recommendations,
- Token Economy labels, confidence, drilldowns, and missing-data states,
- Privacy controls, redacted export, cache clear flow, and unsupported localhost states.

## Decisions

- Keep current score surfaces. Dashboard, Anti-Patterns, Context Health, Context Management, harness hardening, and Token Economy now expose evidence, history, confidence labels, or explicit missing-data states rather than silent scores.
- Keep SDLC and Share as explicit localhost unsupported states until their offline behavior is defined. They should not be replaced with Phase 2 network behavior during MVP.
- Keep Token Economy prompt-text repeated-prompt analysis disabled by default. Savings estimates must stay labeled as measured, tokenized, estimated, correlated, or unknown.
- Fix localhost error fallbacks so browser users are not told to run a VS Code command. Localhost fallback guidance now points to browser refresh and Privacy cache clear.
- Do not start Phase 2 sync/upload/leaderboard implementation from this pass. The next task is schema design only.

## Verification

Matched checks for the trust/value fix:
- `rtk proxy npx vitest run src/webview/webview-smoke.test.ts src/webview/app-client.test.ts`
- `rtk npm run typecheck`
- `rtk npm run build`
- `rtk proxy npx playwright test --config=playwright.local-app.config.ts tests/e2e-local/local-app.spec.ts`
- `rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"`

Known non-blocking repo-wide gap remains from the earlier audit: `npm run check` fails on the pre-existing lint issue in `src/core/public-api.test.ts:136`.

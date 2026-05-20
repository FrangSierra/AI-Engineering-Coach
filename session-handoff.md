# Session Handoff

## Current State

Harness setup, documentation memory rules, VS Code coupling map, core public API extraction, core no-VS-Code-import guard, local server skeleton, reload/dashboard API routes, local app cache namespace migration, runtime-neutral webview client seam, and localhost reused UI shell are complete for the offline-first port.

## Current Task

`M3-02` Serve reused UI from localhost is done.

## Next Exact Step

Begin `M4-01`: wire dashboard, timeline, output, patterns, and data explorer pages to complete local server data coverage.

Start by enumerating the RPC methods used by those page modules and adding only the smallest local `/api/rpc` method coverage needed for Playwright smoke.

## Blockers

None known.

## Verification State

Passed:

```bash
npx vitest run src/webview/app-client.test.ts src/local-app/server.test.ts
npm run typecheck
npm run build
node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
npx playwright test --config=playwright.local-app.config.ts
```

Permission note: `npx playwright ...` required approval outside the sandbox because local server bind and Chromium launch were blocked. The `["npx", "playwright"]` prefix is now approved.

## Docs Memory Decision

Updated `docs/ARCHITECTURE.md` because local UI hosting, `/api/rpc`, and the browser `AppClient` adapter are now durable architecture.

## Scope Reminder

Next task must be `M4-01`. Do not start improvement features, privacy controls, or Phase 2 online work yet.

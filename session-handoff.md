# Session Handoff

## Current State

Harness setup, documentation memory rules, VS Code coupling map, core public API extraction, core no-VS-Code-import guard, local server skeleton, reload/dashboard API routes, local app cache namespace migration, and the runtime-neutral webview client seam are complete for the localhost/offline-first port.

## Current Task

`M3-01` Introduce UI client abstraction is done.

## Next Exact Step

Begin `M3-02`: serve the reused webview UI from localhost and add a browser `AppClient` adapter that targets local endpoints instead of the VS Code bridge.

## Blockers

None known.

## Verification State

Passed:

```bash
rtk proxy npx vitest run src/core/no-vscode-imports.test.ts
rtk npm run typecheck
rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
rtk proxy npx vitest run src/local-app/server.test.ts
rtk proxy npx vitest run src/core/no-vscode-imports.test.ts src/local-app/server.test.ts
rtk bash -n scripts/init.sh
npx vitest run src/core/cache.test.ts src/local-app/server.test.ts
npm run typecheck
node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
npx vitest run src/webview/app-client.test.ts src/webview/webview-smoke.test.ts src/webview/panel-rpc.test.ts
```

Note: `rtk npx vitest run src/core/no-vscode-imports.test.ts` failed because this environment resolved `rtk npx` through npm script lookup. The same Vitest command passed via `rtk proxy npx ...`.
Note: a direct localhost socket-bind test for `M2-01` failed in this sandbox with `listen EPERM: operation not permitted 127.0.0.1`; final coverage uses the route resolver plus server factory.

## Docs Memory Decision

Updated `docs/ARCHITECTURE.md` because the durable UI/runtime boundary now includes `src/webview/app-client.ts` plus shared state helpers. No `docs/PRODUCT.md` or `docs/PRIVACY_MODEL.md` update was needed because user-facing scope and privacy behavior did not change.

## Scope Reminder

Next implementation task must be `M3-02`: serve the reused UI from localhost through the new `AppClient` seam. Do not mix in new page wiring beyond what is needed to boot the reused shell.

Each future completed step must check whether durable docs need updates, update them when needed, and commit verified work.

# Progress

## 2026-05-20

- Created initial harness plan for offline-first localhost port.
- MVP scope: keep core analytics and reused UI, remove VS Code runtime dependency for local app.
- Phase 2 scope: optional online leaderboard after MVP, with aggregate-only payloads.
- Current task: `H0-01` create harness files and validate them.
- Completed `H0-01`: added `AGENTS.md`, product/architecture/privacy docs, `feature_list.json`, `progress.md`, `session-handoff.md`, and `scripts/init.sh`.
- Verification passed: `feature_list.json` parses and `scripts/init.sh` has valid shell syntax.
- Next task: `M1-01` map VS Code coupling points before any port code.
- Current task: `M1-01` map VS Code coupling points before any port code.
- Completed `M1-01`: added `docs/porting-vscode-coupling.md` mapping VS Code manifest/runtime/webview/theme dependencies and classifying them as core leak, UI bridge, storage, auth, LLM, or command shell.
- Verification passed: coupling map coverage checked against `rg -n "import \* as vscode|require\('vscode'\)|acquireVsCodeApi|--vscode-" src package.json`; `feature_list.json` parses after status updates.
- Next task: `M1-02` define a stable core public API, starting with extracting `src/core/rule-compiler.ts` behind a provider boundary.
- Current task: `M1-02` define a stable core public API for parser/analyzer/rule access.
- Completed `M1-02`: added `src/core/public-api.ts` facade, moved VS Code LM rule compilation into `src/webview/vscode-rule-compiler.ts`, and injected that adapter into `src/core/rule-compiler.ts` so `src/core` stays runtime-neutral.
- Verification passed: `npx vitest run src/core/rule-compiler.test.ts src/core/public-api.test.ts src/webview/panel-rpc.test.ts`; `npm run typecheck`; `rg -n "import \* as vscode|require\('vscode'\)|LanguageModelChatMessage|vscode\.lm" src/core` returned no matches.
- Next task: `M1-03` add an automated check/test that fails if any `src/core` module imports `vscode`.
- Current task: `M1-03` prove core has no VS Code imports.
- Completed `M1-03`: added `src/core/no-vscode-imports.test.ts`, which scans production `src/core` TypeScript files and fails on forbidden VS Code import/API markers.
- Verification passed: `rtk proxy npx vitest run src/core/no-vscode-imports.test.ts`; `rtk npm run typecheck`; `rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"`.
- Note: `rtk npx vitest run src/core/no-vscode-imports.test.ts` was not a valid invocation in this environment because `rtk npx` resolved through npm script lookup; reran successfully with `rtk proxy npx ...`.
- Next task: `M2-01` add localhost server skeleton with `/api/health` and a static host placeholder.
- Current task: `M2-01` add localhost server skeleton.
- Completed `M2-01`: added `src/local-app/server.ts` with `createLocalServer`, `GET /api/health`, static host placeholder routes, and a focused route/API test in `src/local-app/server.test.ts`.
- Verification passed: `rtk proxy npx vitest run src/local-app/server.test.ts`; `rtk npm run typecheck`; `rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"`.
- Note: direct socket bind in Vitest failed under this sandbox with `listen EPERM: operation not permitted 127.0.0.1`, so the final test covers the route resolver and server factory without binding a port.
- Next task: `M2-02` add reload and dashboard API using the core public API and fixtures.
- Current task: `H0-02` strengthen harness documentation memory and commit policy.
- Completed `H0-02`: updated `AGENTS.md` with docs map, memory protocol, docs-update gate, and commit-after-verified-step rule; updated `docs/ARCHITECTURE.md` with documentation source-of-truth expectations and current local port state; updated `docs/PRODUCT.md` with documentation expectations; updated automation prompt to enforce docs checks and commits.
- Verification passed: `rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"`; `rtk bash -n scripts/init.sh`; `rtk proxy npx vitest run src/core/no-vscode-imports.test.ts src/local-app/server.test.ts`; `rtk npm run typecheck`.
- Docs-memory decision: durable harness behavior and current local port architecture changed, so `AGENTS.md`, `docs/ARCHITECTURE.md`, and `docs/PRODUCT.md` were updated.
- Superseded next-step note: `M2-02` is now complete in the current tree. Next implementation task is `M2-03` after committing current verified state.
- Current task: `M2-02` add reload and dashboard API.
- Completed `M2-02`: extended the local app server with stateful `POST /api/reload` and `GET /api/dashboard` routes using `createCorePublicApi`, keeping parsed data in app memory for dashboard reads.
- Added fixture-backed API tests covering reload stats, cached dashboard payload, and `409 not_loaded` before reload.
- Durable docs updated: `docs/ARCHITECTURE.md` records the current local server API state and next cache/settings step.
- Verification passed: `rtk proxy npx vitest run src/local-app/server.test.ts`; `rtk npm run typecheck`; `rtk node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"`.
- Commit created: `3bf7ad7 Add local app harness and server groundwork`.
- Next task: `M2-03` move local cache and settings paths to `~/.ai-engineer-coach/`.
- Current task: `M2-03` move local cache and settings paths to `~/.ai-engineer-coach/`.
- Completed `M2-03`: moved parsed cache and sidebar stats writes from `.copilot-analytics-cache` into `~/.ai-engineer-coach/` via shared path helpers in `src/core/cache.ts`, and added `POST /api/cache/clear` so the local app can clear parser disk cache and in-memory dashboard state together.
- Added focused tests in `src/core/cache.test.ts` for default/override cache paths plus disk artifact cleanup, and in `src/local-app/server.test.ts` for cache-clear API behavior after reload.
- Verification passed: `npx vitest run src/core/cache.test.ts src/local-app/server.test.ts`; `npm run typecheck`; `node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"` .
- Docs-memory decision: updated `docs/ARCHITECTURE.md` because current local API shape and implemented local storage namespace changed; no `docs/PRIVACY_MODEL.md` update needed because the default `~/.ai-engineer-coach/` write location was already the documented privacy contract.
- Next task: `M3-01` introduce a runtime-neutral UI client abstraction for localhost and VS Code adapters.
- Current task: `M3-01` introduce a runtime-neutral UI client abstraction.
- Completed `M3-01`: added `src/webview/app-client.ts` as the runtime-neutral request/state seam, updated `src/webview/shared.ts` to delegate RPC and view-state access through that seam, and replaced direct `vscode.getState()` / `vscode.setState()` calls in the stateful webview pages.
- Added focused jsdom coverage in `src/webview/app-client.test.ts` for VS Code bridge request/response handling, injected-client delegation, and progress/data-ready listener wiring.
- Verification passed: `npx vitest run src/webview/app-client.test.ts src/webview/webview-smoke.test.ts src/webview/panel-rpc.test.ts`; `npm run typecheck`; `node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"`.
- Docs-memory decision: updated `docs/ARCHITECTURE.md` because the durable UI/runtime boundary changed; no `docs/PRODUCT.md` or `docs/PRIVACY_MODEL.md` change was needed.
- Next task: `M3-02` serve the reused UI from localhost using a browser `AppClient` adapter.
- Current task: `M3-02` serve reused UI from localhost.
- Completed `M3-02`: added a browser fetch-backed `AppClient`, local `/api/rpc` dispatch for dashboard boot methods, real local app HTML shell, static built webview asset serving, a bundled local app server entrypoint, and a Playwright smoke spec for the local shell.
- Verification passed: `npx vitest run src/webview/app-client.test.ts src/local-app/server.test.ts`; `npm run typecheck`; `npm run build`; `node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"`; `npx playwright test --config=playwright.local-app.config.ts`.
- Permission note: Playwright initially needed approval because sandbox blocked local server bind and Chromium launch; approving the `["npx", "playwright"]` prefix allowed the verification to run.
- Docs-memory decision: updated `docs/ARCHITECTURE.md` because local UI hosting, `/api/rpc`, and the browser `AppClient` adapter are now durable architecture.
- Next task: `M4-01` wire dashboard, timeline, output, patterns, and data explorer pages to complete local server data coverage.

## Working Notes

- No root `AGENTS.md` existed before this harness.
- Graphify artifacts were not present, so graph-based conclusions should not be used until graph is generated.
- Security audit found optional network/cloud paths in original extension; MVP must keep them disabled or absent by default.

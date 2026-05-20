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

## Working Notes

- No root `AGENTS.md` existed before this harness.
- Graphify artifacts were not present, so graph-based conclusions should not be used until graph is generated.
- Security audit found optional network/cloud paths in original extension; MVP must keep them disabled or absent by default.

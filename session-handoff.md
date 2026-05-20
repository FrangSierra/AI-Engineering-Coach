# Session Handoff

## Current State

Harness setup, VS Code coupling map, and core public API extraction are complete for the localhost/offline-first port.

## Current Task

`M1-02` Define core public API is done.

## Next Exact Step

Begin `M1-03`: add an automated guard that fails if any `src/core` file imports or requires `vscode`, now that `src/core/rule-compiler.ts` no longer owns the VS Code LM adapter.

## Blockers

None known.

## Verification State

Passed:

```bash
npx vitest run src/core/rule-compiler.test.ts src/core/public-api.test.ts src/webview/panel-rpc.test.ts
npm run typecheck
rg -n "import \* as vscode|require\('vscode'\)|LanguageModelChatMessage|vscode\.lm" src/core
```

## Scope Reminder

Next implementation task must be `M1-03`: codify the no-`vscode` rule for `src/core` with a failing automated check. Do not start localhost UI/server work before that guard exists.

# Session Handoff

## Current State

Harness setup and VS Code coupling map are complete for the localhost/offline-first port.

## Current Task

`M1-01` Map VS Code coupling points is done.

## Next Exact Step

Begin `M1-02`: define a stable core public API for parser/analyzer/rule-engine access, starting by extracting `src/core/rule-compiler.ts` behind a provider boundary so `src/core` can run without `vscode`.

## Blockers

None known.

## Verification State

Passed:

```bash
rg -n "import \* as vscode|require\('vscode'\)|acquireVsCodeApi|--vscode-" src package.json
node -e "JSON.parse(require('fs').readFileSync('feature_list.json','utf8')); console.log('feature_list.json ok')"
```

## Scope Reminder

Next implementation task must be `M1-02`: define the core API surface using the coupling map in `docs/porting-vscode-coupling.md`. Do not start localhost UI/server work before that API boundary exists.

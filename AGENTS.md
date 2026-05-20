# AGENTS.md

This repository is being ported from a VS Code extension into an offline-first localhost app for private AI coding practice analytics.

## Startup Workflow

Before writing code:
1. Read this file.
2. Read `docs/PRODUCT.md`, `docs/ARCHITECTURE.md`, and `docs/PRIVACY_MODEL.md`.
3. Read `feature_list.json`, `progress.md`, and `session-handoff.md`.
4. Pick exactly one `ready` task from `feature_list.json`.
5. State the selected task and verification plan before editing.

## Working Rules

- Work one feature at a time.
- Make the smallest correct change.
- Do not start Phase 2 online work until MVP tasks are done or explicitly requested.
- Do not add network calls to MVP paths.
- Do not add VS Code dependencies to local app code.
- Preserve VS Code extension behavior unless the current task explicitly changes it.
- For non-UI code, add or update unit tests.
- For UI changes, add or update Playwright coverage when behavior changes.
- Never force a test to pass by weakening assertions or hiding failures.
- Never claim done without verification matched to the task.
- If blocked by missing product decision, credentials, private data, or unsafe ambiguity, ask for human help.
- After each completed and verified task, commit the task changes with a clear message.
- Do not commit when verification failed or when the task is blocked; update state and ask for help instead.
- Before committing, inspect whether `docs/` needs updates so repo documentation remains a source of truth, not just progress history.

## Docs Map

- `docs/PRODUCT.md`: product promise, MVP scope, non-goals, Phase 2 scope.
- `docs/ARCHITECTURE.md`: target module boundaries, adapters, server/API shape, current structure decisions.
- `docs/PRIVACY_MODEL.md`: offline guarantees, allowed local reads/writes, forbidden upload fields.
- `docs/porting-vscode-coupling.md`: current VS Code dependency/coupling map.

When adding durable facts about repo structure, APIs, privacy behavior, verification strategy, or design decisions, update the relevant `docs/` file in the same task.

## Required Artifacts

- `feature_list.json`: machine-readable task state and evidence.
- `progress.md`: chronological work log.
- `session-handoff.md`: current task, next step, blockers, verification state.
- `docs/PRODUCT.md`: scope for MVP and Phase 2.
- `docs/ARCHITECTURE.md`: target module boundaries.
- `docs/PRIVACY_MODEL.md`: local/offline rules and allowed online payloads.
- `scripts/init.sh`: standard setup and verification entrypoint.

## Memory Protocol

Use state and docs differently:

- `progress.md` is chronological session history.
- `session-handoff.md` is the restart pointer for the next agent/session.
- `feature_list.json` is task status and evidence.
- `docs/` is durable source-of-truth knowledge for people who were not present during implementation.

Do not store derivable code facts only in `progress.md`. If a future contributor needs the fact to understand the repo, put it in `docs/`.

## Verification Policy

Use the narrowest useful check first, then broader checks before completion.

- Docs/state only: validate JSON and shell syntax.
- Core/parser/analyzer changes: unit tests plus `npm run typecheck`.
- Server/API changes: unit tests/API tests plus `npm run typecheck`.
- UI changes: Playwright smoke for affected pages plus `npm run typecheck`.
- Cross-cutting changes: `npm run check` when practical.

If verification cannot run, record why in `progress.md` and `session-handoff.md`.

## Definition Of Done

A task is done only when:
- implementation is complete for that task,
- unit tests exist for non-UI logic,
- Playwright verifies changed UI behavior,
- verification evidence is recorded in `feature_list.json`,
- `progress.md` and `session-handoff.md` are updated,
- relevant durable docs are updated or explicitly judged unchanged,
- no unrelated refactor or cleanup is mixed in.

## End Of Session

Before ending:
1. Update `feature_list.json` status and evidence.
2. Append `progress.md`.
3. Refresh `session-handoff.md`.
4. Update relevant `docs/` files or record why no docs update was needed.
5. List verification run and any gaps.
6. Commit completed verified work, unless blocked or verification failed.
7. Leave one clear next task.

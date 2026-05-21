# Pre-Phase-2 Product And Code Audit

Date: 2026-05-21
Task: `M8-02`

## Executive Summary

The offline localhost MVP is close enough to continue hardening, but Phase 2 online work should wait. The main blocker is score-model consistency: context-related anti-patterns can be present while dashboard and Anti-Patterns score cards still report healthy scores. That makes the product less trustworthy exactly where Phase 2 ranking or aggregate score upload would amplify bad signals.

## Prioritized Findings

### P0: Practice Scores Ignore Context-Derived Anti-Patterns

Root cause:
- `Analyzer.getAntiPatterns()` builds score data first, then appends config-health and context-management anti-patterns through `addPatternsSafely()` in `src/core/analyzer.ts`.
- `PatternsAnalyzer.buildAntiPatternResult()` only scores four groups: `prompt-quality`, `session-hygiene`, `code-review`, and `tool-mastery`.
- `PracticeGroup` includes `context-management`, and context analyzer emits context-management findings, but `groupScores` and `weeklyScores` never include that group.
- Dashboard identity score averages `antiPatterns.groupScores`, so it inherits those missing penalties.

Code paths:
- `src/core/analyzer.ts:217`
- `src/core/analyzer-patterns.ts:267`
- `src/core/analyzer-patterns.ts:277`
- `src/core/analyzer-context.ts:468`
- `src/webview/page-dashboard.ts:100`

Impact:
- User can see serious Context Health/Context Management problems while dashboard identity and Anti-Patterns cards remain high.
- Context-derived findings appended after scoring can appear as findings without lowering the relevant score.
- Phase 2 leaderboard or aggregate score upload would risk ranking misleading values.

Recommendation:
- Compute all anti-pattern sources before scoring.
- Include `context-management` in group score and weekly trend models, or explicitly label context findings as not scored until unified.
- Add regression tests where a context bloat/stale-context fixture lowers the relevant score and dashboard aggregate.

### P1: Context Health Filtering Uses Unfiltered Activity For Workspace Cards

Root cause:
- `ConfigAnalyzer.computeWorkspaceActivity(_f?: DateFilter)` ignores its filter argument.
- `getConfigHealth(f)` filters context provision by date/harness, but workspace activity, last activity, request counts, skip thresholds, and stale-context checks are based on all sessions.

Code paths:
- `src/core/analyzer-config.ts:40`
- `src/core/analyzer-config.ts:214`
- `src/core/analyzer-config.ts:330`

Impact:
- Selecting a date or harness can show context-health workspace cards and request counts that do not match the selected slice.
- Stale/missing context warnings can be triggered by activity outside the visible filter.
- Score mismatch with Anti-Patterns/dashboard gets worse because different surfaces use different data windows.

Recommendation:
- Apply `DateFilter` inside `computeWorkspaceActivity()`.
- Add tests covering date-filtered and harness-filtered config-health workspace activity.

### P1: Privacy Export Keeps Raw Session And Request Identifiers

Root cause:
- Redacted exports replace workspace names and timestamps, but preserve `sessionId` and `requestId`.
- Several parsers source those IDs from raw tool logs or filenames.

Code paths:
- `src/local-app/privacy.ts:161`
- `src/local-app/privacy.ts:214`
- `src/core/parser-vscode.ts:990`
- `src/core/parser-claude.ts:493`
- `src/core/parser-opencode.ts:294`

Impact:
- Exports are local-only today, but Phase 2 policy forbids raw session records. Preserving raw IDs creates a linkable handle back to local logs and can leak tool-specific identifiers.
- If export logic is reused for upload preview later, the aggregate-only guarantee weakens.

Recommendation:
- Replace exported `sessionId` and `requestId` with stable per-export aliases such as `session-1` and `request-1`.
- Add tests asserting raw IDs do not appear in redacted export JSON.

### P2: Localhost Smoke Coverage Is Broad But Brittle

Root cause:
- The main localhost Playwright file validates most pages in one long scenario.
- A failure late in Privacy or Level Up can obscure whether earlier primary-page coverage still passes.

Code path:
- `tests/e2e-local/local-app.spec.ts:127`

Impact:
- Debug loops are slower.
- Future page additions risk making one large test responsible for too many product promises.

Recommendation:
- Split into route groups: observe/measure, improve, Level Up persistence, privacy.
- Keep the fixture core shared, but isolate failures and downloads per spec.

### P2: Full Repo Check Is Not Green

Current evidence:
- `rtk npm run check` passes typecheck, then fails during lint on `src/core/public-api.test.ts:136` with `@typescript-eslint/unbound-method`.
- Same run reports 215 warnings across complexity, unsafe `any`, import order, and test typing.

Impact:
- The repo has no single green pre-release command.
- Automation has been using narrower checks, which is acceptable for feature work but weak for release readiness.

Recommendation:
- Fix the blocking lint error first.
- Decide whether warning cleanup is release-blocking or tracked as debt.
- Add local Playwright to `scripts/init.sh` or document the narrower command as the MVP smoke gate.

## Keep

- Offline-first localhost boundary: local app uses same core API and browser `AppClient`, with no MVP network fetches besides local endpoints.
- Privacy page: inventory, cache clear, local settings, and redacted export are now visible and test-covered.
- Reused webview UI: porting avoided a large rewrite and preserved feature breadth.
- Deterministic offline generators: Skill Finder and Learning interactions remain useful without cloud calls.
- Unsupported states: SDLC/Share fail closed instead of raw RPC errors.

## Drop Or Defer

- Do not start leaderboard, upload preview, account, friend-group, or hosted-page work until score consistency and redacted ID handling are fixed.
- Defer SDLC and Share localhost support unless they become MVP blockers; current explicit placeholders are acceptable.
- Defer remote catalog browsing and online LLM review flows until provider adapters and payload previews exist.

## Add Before Phase 2

1. Unified score contract:
   - One source computes visible practice score groups.
   - Dashboard, Anti-Patterns, Context Health, Achievements, and future uploads either share it or label their scores as separate.

2. Redacted identifier policy:
   - Export/upload preview must alias all session/request/workspace identifiers.
   - Tests should scan serialized JSON for raw prompt text, file paths, workspace names, exact timestamps, session IDs, and request IDs.

3. Release verification gate:
   - Green command for typecheck, lint, unit tests, build, and local Playwright smoke.
   - Known non-blocking warnings documented or ticketed.

## Phase 2 Candidate Opportunities

- Aggregate-only leaderboard: upload weekly score buckets and achievement ids after the unified score contract exists.
- Private friend groups: pseudonymous comparison with local preview of every payload before first sync.
- Local-only badge: visible indicator for users who never enable sync.
- Export/delete account controls: required if hosted profile data exists.
- Score explanation: each uploaded bucket should map back to visible local score inputs without exposing raw records.

## Follow-Up Tasks

### M8-03: Fix Score Model Consistency

Status: should be next ready MVP task.

Acceptance:
- Context-derived anti-patterns affect the visible score model or are clearly labeled as not scored.
- Dashboard identity, Anti-Patterns score cards, and Context Health cannot disagree silently.
- Unit tests cover appended context/config findings and filtered config-health activity.
- Playwright confirms visible copy or score behavior on localhost.

### M8-04: Harden Redacted Export Identifiers

Acceptance:
- Redacted export aliases session/request/workspace identifiers.
- Tests assert raw IDs, paths, names, prompts, responses, timestamps, code snippets, TODO snapshots, and custom instructions are absent.

### M8-05: Establish Release Verification Gate

Acceptance:
- `npm run check` is green or replaced by a documented release gate.
- Local Playwright smoke command is part of release verification.
- Large localhost Playwright scenario is split by product area.

## Verification Notes

Audit commands run:
- `rtk npm run check`

Result:
- Failed as expected on lint: `src/core/public-api.test.ts:136` `@typescript-eslint/unbound-method`.
- Typecheck portion passed before lint.

# Product Plan

## Product Promise

Private local dashboard for AI coding practice across Codex, Claude, OpenCode, VS Code, Xcode Copilot, and GitHub Copilot CLI logs. No cloud. No account. No VS Code required.

## MVP Scope

The MVP is a localhost Node app that reuses the existing webview UI and core analytics while removing the VS Code runtime requirement.

MVP includes:
- localhost browser app,
- offline mode by default,
- configurable log paths,
- local cache under `~/.ai-engineer-coach/`,
- dashboard, timeline, output stats, token economy, patterns, anti-patterns, rule editor, rule playground, context health, skill finder lite, learning, achievements, and data explorer,
- harness hardening feedback for instructions, repo-as-system-of-record, state continuity, verification, scope control, lifecycle, observability, tool safety, feedback promotion, and clean exit behavior,
- privacy page showing what is read, written, cached, and never uploaded,
- Playwright smoke coverage for each major page.

## MVP Non-Goals

MVP does not include:
- GitHub PR stats,
- Copilot coding agent run stats,
- collaborator stats,
- remote catalog browsing,
- raw GitHub skill downloads,
- social share buttons,
- leaderboard/ranking,
- cloud LLM rule compiler,
- cloud LLM context review,
- cloud LLM skill triage,
- cloud quiz generation.

## Phase 2 Scope

Phase 2 adds opt-in online features after the offline app is stable:
- anonymous/pseudonymous profile,
- private friend groups,
- public leaderboard,
- aggregate score upload,
- hosted webpage,
- account delete/export,
- explicit upload preview before every first sync.

Phase 2 must never upload prompts, responses, file paths, repo names, workspace names, screenshots, exact timestamps, or raw session records.

## Product Decisions

- Offline-first is default.
- Online features are opt-in modules.
- Privacy state is visible in the UI.
- VS Code extension remains an adapter, not the core runtime.
- Cloud AI features can return later through explicit provider adapters.
- Context scoring and recommendations must be tool-profile aware. The app can recommend Copilot files, Claude files, Codex instructions, agent files, skills, prompts, hooks, or hardening steps only when they match the user's selected or inferred tools. A Codex-only user should not lose score for missing Claude- or Copilot-specific files.
- Harness hardening rules live in `docs/HARDENING_RULES.md` and should drive MVP recommendations, scoring explanations, and learning content where applicable.
- Token Economy rules live in `docs/TOKEN_ECONOMY.md`. Token, savings, cost, and call-saved metrics must be labeled as measured, tokenized, estimated, correlated, or unknown so the UI never implies false precision.

## Documentation Expectations

The repo should be understandable to contributors who did not participate in the port.

Each completed task should leave durable docs current when behavior, architecture, privacy, setup, or verification expectations change. `progress.md` records history; `docs/` records current truth.

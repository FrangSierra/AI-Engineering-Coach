# Harness Hardening Rules

This document is the source of truth for harness-hardening concepts the MVP should score, teach, and recommend. It is intentionally tool-neutral. Tool-specific files such as `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`, `.github/copilot-instructions.md`, skills, prompts, hooks, and MCP configuration are implementation details selected by the user's active tool profile.

## Sources Reviewed

- WalkingLabs Learn Harness Engineering lectures 01-12:
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-01-why-capable-agents-still-fail/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-02-what-a-harness-actually-is/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-03-why-the-repository-must-become-the-system-of-record/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-04-why-one-giant-instruction-file-fails/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-05-why-long-running-tasks-lose-continuity/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-06-why-initialization-needs-its-own-phase/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-07-why-agents-overreach-and-under-finish/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-08-why-feature-lists-are-harness-primitives/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-09-why-agents-declare-victory-too-early/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-10-why-end-to-end-testing-changes-results/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-11-why-observability-belongs-inside-the-harness/
  - https://walkinglabs.github.io/learn-harness-engineering/en/lectures/lecture-12-why-every-session-must-leave-a-clean-state/
- WalkingLabs harness-creator skill overview: https://walkinglabs.github.io/learn-harness-engineering/en/skills/
- OpenAI, "Harness engineering: leveraging Codex in an agent-first world": https://openai.com/index/harness-engineering/
- OpenAI, "Unrolling the Codex agent loop": https://openai.com/index/unrolling-the-codex-agent-loop/
- Anthropic Claude Code memory: https://docs.anthropic.com/en/docs/claude-code/memory
- Anthropic Claude Code settings: https://docs.anthropic.com/en/docs/claude-code/settings
- Anthropic Claude Code hooks: https://docs.anthropic.com/en/docs/claude-code/hooks
- Anthropic Claude Code security: https://docs.anthropic.com/en/docs/claude-code/security
- Martin Fowler, "Harness engineering for coding agent users": https://martinfowler.com/articles/harness-engineering.html

## Adopted Rubric

The MVP should score and explain hardening through these dimensions.

| Dimension | What Good Looks Like | Evidence To Detect | Example Recommendation |
| --- | --- | --- | --- |
| Instructions | Short routing file points to durable docs. Instructions are imperative, current, scoped, and tool-appropriate. | `AGENTS.md`, `CLAUDE.md`, tool-specific instruction files, linked docs, file length, headings, stale references. | Add or tighten a project instruction entry point for the tools you use. Keep it as a map, not a manual. |
| Repository System Of Record | Product, architecture, privacy, verification, and decisions live in versioned repo files, not chat memory only. | `docs/`, ADRs/decision docs, product/architecture docs, handoff references. | Move recurring decisions from chat into docs so future sessions can reload them. |
| Progressive Disclosure | Large instruction blobs are split into focused docs, skills, prompts, or imported files. | Oversized files, imports, scoped docs, skills, prompts. | Split domain-specific rules into referenced docs or skills loaded only when relevant. |
| State Continuity | Work status, blockers, verification, and next action survive context resets and new sessions. | `feature_list.json`, `progress.md`, `session-handoff.md`, issue trackers, checked-in plans. | Add a restart pointer with current state, blockers, latest verification, and exact next task. |
| Initialization | Session start has explicit read/order/setup checks before coding begins. | AGENTS/CLAUDE startup workflow, init scripts, setup docs, known verification commands. | Add a startup workflow that reads context, checks git state, and verifies baseline before edits. |
| Scope Control | Work is broken into bounded tasks with dependencies and a definition of done. | Ready/blocked/done task list, dependencies, one-task rule, acceptance criteria. | Create a feature list and stop agents from starting blocked or unrelated work. |
| Verification Ladder | Static, unit, integration, and end-to-end checks match the risk of the change. | Test scripts, typecheck/lint/build, Playwright/e2e, verification evidence in handoff. | Require executable checks before "done"; UI behavior needs browser validation. |
| Runtime Observability | Agents can inspect logs, screenshots, app health, traces, or other runtime signals locally. | Dev server scripts, local logs, browser automation, diagnostics docs. | Expose local app logs or UI screenshots so failures become visible to the agent. |
| Tool Safety | Permissions, hooks, sandbox rules, and sensitive-file denies are explicit for the selected tool. | `.claude/settings.json`, hooks, Codex sandbox/approval guidance, deny patterns, secrets rules. | Add tool-specific guardrails for secrets, destructive commands, and generated file boundaries. |
| Feedback Promotion | Repeated review comments and failures become rules, tests, docs, or skills. | Rule files, tests added after defects, skill drafts, recurring issue log. | Convert repeated "do not do X" feedback into an executable rule or test. |
| Clean Exit | Each session leaves committed or clearly unstaged work, updated state, verification notes, blockers, and next step. | Git state, progress/handoff updates, commit evidence, blockers. | End sessions with a clean handoff and exact restart task. |

## Tool-Profile Rules

- Codex profile: prefer `AGENTS.md`, `AGENTS.override.md`, repo docs, explicit verification commands, sandbox/approval guidance, and checked-in state artifacts.
- Claude profile: prefer `CLAUDE.md`, imports, `.claude/settings.json`, `.claude/agents/`, `.claude/skills/`, hooks, permissions, and sensitive-file denies.
- Copilot profile: prefer `.github/copilot-instructions.md`, `.github/instructions/*.instructions.md`, `.github/prompts/*.prompt.md`, `.github/agents/`, and GitHub workflow context.
- OpenCode or generic profile: prefer tool-neutral `AGENTS.md`, docs, skills, prompts, verification scripts, and state files.
- Mixed profile: combine applicable checks, but do not double-penalize equivalent files. Missing tool-specific files are "not applicable" unless that tool is selected or strongly inferred.

## MVP Product Direction

Hardening feedback should become a first-class Improve surface. It can reuse Context Health data, but it should not be hidden inside one score. Users need to see:

- current hardening score by dimension,
- evidence that drove each score,
- tool profile used for scoring,
- "not applicable" items,
- next best hardening action,
- history of score changes after rules/docs/tests improve.

The first release can implement this as an Improve > Hardening tab or as a clear Context Health subview. If the existing Context Health layout becomes too dense, prefer a new Hardening tab.

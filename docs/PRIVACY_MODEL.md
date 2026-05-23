# Privacy Model

## Default Mode

Default mode is offline. The app must not make network requests unless the user enables an online provider or Phase 2 sync feature.

## Local Data Read

The app may read configured local log paths, including:
- VS Code and VS Code Insiders workspace storage,
- GitHub Copilot CLI session state,
- Xcode Copilot SQLite logs,
- Claude project logs,
- Codex sessions,
- OpenCode storage.

The app may read project context files only for explicitly selected context-health features.

## Local Data Written

The app may write:
- parsed cache,
- settings,
- achievements/progress,
- local rule files created by the user,
- exported reports requested by the user.

Default cache location:

```text
~/.ai-engineer-coach/
```

Current localhost files in that directory include:
- `parsed.json` and `meta.json` for parsed analytics cache,
- `sidebar-stats.json` for lightweight sidebar summaries,
- `view-state.json` for persisted Level Up learning/achievement state,
- `settings.json` for privacy settings such as full-prompt persistence preference.

## Local Privacy Controls

The localhost Privacy page exposes:
- read-location inventory from configured local log directories,
- write-location inventory for the app-owned cache/state/settings files,
- offline mode status with MVP uploads shown as `none`,
- cache clearing through `POST /api/cache/clear`,
- full-prompt persistence preference stored locally in `settings.json`,
- redacted JSON export through `GET /api/privacy/export`.

Redacted exports are local downloads only. They keep aggregate counts and non-sensitive analytics metadata. They replace raw session IDs, request IDs, and workspace identifiers with per-export aliases (`session-N`, `request-N`, `workspace-N`) and remove prompt text, response text, file paths, workspace names, exact timestamps, code snippets, tool confirmations, TODO snapshots, and custom instructions.

Redacted exports also include aggregate Token Economy totals, savings summary, and confidence breakdowns. These aggregates keep token counts, local pricing estimates, harness/model buckets, waste/savings/calls-saved scores, and measured/tokenized/estimated/unknown labels, but do not include raw prompts, responses, file paths, workspace names, exact timestamps, raw session IDs, or raw request IDs.

## MVP Network Rules

MVP must not call:
- GitHub APIs,
- Microsoft services,
- Copilot LLM APIs,
- OpenAI/Anthropic APIs,
- remote catalogs,
- social sharing endpoints,
- leaderboard endpoints.

Any future network feature must:
- be opt-in,
- show provider and payload category,
- have a visible disabled/offline state,
- preserve local-only operation when disabled.

## Phase 2 Upload Rules

Allowed aggregate payload fields:
- app version,
- anonymous user id,
- week id,
- aggregate XP,
- achievement ids,
- score buckets,
- harness percentages,
- total session/request buckets,
- local-only badge.

Forbidden upload fields:
- prompt text,
- response text,
- file paths,
- repo names,
- workspace names,
- screenshots,
- exact timestamps,
- raw session records,
- auth tokens,
- environment variables.

## Blocker Policy

If a task needs unclear privacy policy, cloud credentials, external service setup, or potentially sensitive data movement, stop and request human decision before implementation.

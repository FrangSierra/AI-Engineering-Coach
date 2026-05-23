# Token Economy

Token Economy is a full MVP feature for measuring and explaining token usage, waste, savings, and ROI from better agent harnessing. It should feel like the existing dashboard style: charts, score cards, drilldowns, evidence, history, and confidence labels.

## References

- JuliusBrussee/caveman: https://github.com/JuliusBrussee/caveman
- caveman-stats skill: https://github.com/JuliusBrussee/caveman/tree/main/skills/caveman-stats
- caveman-stats implementation note: https://raw.githubusercontent.com/JuliusBrussee/caveman/main/skills/caveman-stats/SKILL.md

The key lesson from caveman-stats is to prefer real session log counters over model self-estimation. When estimates are necessary, the UI must label them as estimates and show the basis.

## Product Goals

- Show total token usage over time by tool, model, workspace, and task type.
- Show where tokens are spent: user input, model output, context/instructions, tool calls, retries, compactions, repeated prompts, and review loops.
- Show token savings from compression, skills, reusable prompts, hardening, and fewer repeated corrections.
- Turn token savings into practical value: time saved, cost estimate, context-window headroom, fewer calls, and fewer failed loops.
- Keep privacy local by default and avoid raw prompt persistence unless the user opted in.

## Measurement Classes

Every metric must carry one of these confidence labels:

- `measured`: directly reported by logs or parsed metadata.
- `tokenized`: computed locally from text the app is allowed to read.
- `estimated`: inferred from before/after comparisons or model-specific tokenizer approximation.
- `correlated`: linked to hardening improvements but not causally proven.
- `unknown`: unavailable because logs, privacy settings, or tokenizer support are missing.

The UI must not mix these labels into one fake-exact number without drilldown.

## Required Surfaces

### Token Economy Tab

Add a top-level Measure or Improve tab named Token Economy. It should include:

- total tokens, input tokens, output tokens, and context tokens,
- token usage trend,
- cost estimate with editable local pricing assumptions,
- context-window headroom trend,
- waste score,
- savings score,
- calls saved estimate,
- top token sinks,
- top savings opportunities,
- tool/model/workspace filters,
- measured vs estimated breakdown.

### Savings Drilldowns

Each savings claim must show:

- current value,
- previous comparable period,
- delta,
- source evidence,
- confidence label,
- formula or explanation,
- privacy limitations.

### Hardening ROI

Hardening ROI should connect Token Economy to harness hardening:

- repeated prompts reduced after adding skills or instructions,
- fewer retries after adding verification steps,
- fewer abandoned sessions after adding handoff state,
- smaller startup context after splitting giant instruction files,
- fewer compactions after progressive disclosure,
- fewer manual corrections after adding rules/tests.

These can be correlated estimates unless direct before/after proof exists.

## Metrics

| Metric | Meaning | Preferred Source |
| --- | --- | --- |
| Total tokens | Sum of input, output, and known reasoning/context tokens. | Log-reported counters. |
| Input tokens | User prompt plus injected context where available. | Log-reported counters or local tokenizer. |
| Output tokens | Model-visible response tokens. | Log-reported counters. |
| Context overhead | Tokens spent on instructions, docs, tools, memory, and repeated context. | Local tokenizer over allowed context files plus logs. |
| Repeated prompt waste | Token cost of near-duplicate prompts and re-explanations. | Workflow clusters and token counters. |
| Retry waste | Tokens spent after failed verification or repeated same-error loops. | Session events plus verification/error markers. |
| Compaction pressure | Context usage near ceiling and compaction events. | Context Health data. |
| Skill savings | Difference between repeated raw prompts and use of skills/prompts/templates. | Before/after history, skill detection, tokenizer estimates. |
| Compression savings | Original vs compressed instruction/memory/tokenized text. | Local tokenizer over permitted files. |
| Hardening savings | Reduced retries, repeated prompts, compactions, and abandoned work after hardening changes. | Correlated before/after history. |
| Calls saved | Estimated avoided agent turns/calls from fewer repeats and retries. | Session history comparison. |
| Cost estimate | Tokens multiplied by user-selected or known local pricing table. | Local settings, no network pricing dependency. |

## Privacy Rules

- Do not require full-prompt persistence for measured log token counters.
- If full-prompt persistence is off, use aggregate counters and metadata only.
- Tokenizing raw prompt text is allowed only when the user has enabled local full-prompt persistence or the text already exists in allowed repo files.
- Exports must keep aggregate token and savings metrics but omit raw prompts, responses, paths, workspace names, exact timestamps, and raw session IDs.
- Pricing assumptions are local settings and must not trigger network calls.

## Implementation Phases

1. Data model and parser normalization: create a common token ledger across supported tools with source and confidence.
2. Savings estimators: implement repeated-prompt, retry, compression, skill, hardening, and call-saved estimates with formulas.
3. UI and visualizations: build the Token Economy tab with charts, score cards, drilldowns, history, and filters.
4. Verification and trust pass: test measured vs estimated labeling, privacy behavior, missing-data states, and usefulness.

## Current Implementation

The core data-model and savings-estimator phases are implemented in `src/core/token-economy.ts`.
The dashboard projection is implemented in `src/core/token-economy-dashboard.ts`, exposed through local/VS Code webview RPC as `getTokenEconomyDashboard`, and rendered by the Token Economy Measure tab.

The ledger:
- creates one entry per request,
- uses log-reported counters as `measured`,
- attributes session shutdown `modelUsage` counters across requests as `measured` with `session-aggregate` source,
- tokenizes prompt/response text locally only when full-prompt persistence is enabled,
- keeps missing token data as `unknown` when raw text cannot be used,
- applies local static pricing assumptions without network calls,
- exports aggregate-only Token Economy summaries through redacted privacy export.

The savings report:
- computes repeated-prompt waste only when local prompt-text analysis is explicitly allowed,
- computes retry waste from canceled, errored, pending, and retry/failure-marked turns,
- computes compression savings from provided original/compressed token counts or allowed text,
- estimates skill savings from skill-tagged requests against a non-skill baseline,
- estimates hardening ROI as a `correlated` before/after reduction in repeated-prompt, retry, and compaction waste per request,
- converts aggregate savings into calls saved, cost savings, context headroom, waste score, and savings score,
- preserves one decimal place for savings score so small but nonzero savings are not displayed as `0%`,
- includes formula, basis, evidence, and confidence labels on every estimate,
- adds aggregate savings metrics to redacted privacy exports without prompt/response text or raw local identifiers.

The Token Economy dashboard:
- shows total, input, output, context, cost, waste, savings, calls-saved, and savings-token score cards,
- shows usage trend, measured/tokenized/estimated/unknown confidence breakdown, cost-by-model graphics, top token sinks, savings opportunities, and savings history,
- supports global workspace/harness filters plus page-level model and work-type filters,
- provides drilldowns with formula, basis, evidence, previous comparable period when available, confidence labels, and privacy limits,
- exposes local what-if pricing controls for the visible pricing assumptions without network lookup or persistence.

Phase 2 upload previews are not implemented yet.

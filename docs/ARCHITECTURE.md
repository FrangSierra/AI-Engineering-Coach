# Target Architecture

## Module Boundaries

The port should separate reusable logic from runtime-specific adapters.

```text
packages/core
  parsers
  analyzers
  rule engine
  achievements
  data schemas

packages/ui
  current webview pages
  shared components
  browser-safe client API

apps/local
  Node localhost server
  static UI host
  local file/cache adapters

apps/vscode
  current VS Code extension adapter
  VS Code webview bridge
  VS Code auth/LLM integrations
```

Current repo may evolve toward this structure incrementally. Do not move files broadly until a task requires it.

## Adapter Interfaces

The UI should call a runtime-neutral client:

```ts
interface AppClient {
  request<T>(method: string, params?: Record<string, unknown>): Promise<T>;
}
```

Adapters:
- VS Code: `postMessage` bridge.
- Local app: `fetch('/api/rpc')` or focused REST endpoints.

LLM providers should be optional:
- `none`,
- `rules`,
- `ollama`,
- `lmstudio`,
- `openai`,
- `copilot-vscode`.

Catalog providers should be optional:
- bundled snapshot,
- local folder,
- remote GitHub.

## Server Shape

Local server should expose small endpoints:
- `GET /api/health`
- `POST /api/reload`
- `GET /api/dashboard`
- `GET /api/session/:id`
- `GET /api/images`
- `GET /api/privacy/inventory`
- `POST /api/cache/clear`

Exact API can change during implementation, but every endpoint must be covered by tests or Playwright if user-visible.

## Data Flow

```text
local logs -> parser -> analyzer -> local cache -> API -> reused UI
```

No MVP data flow may require network access.

## Scope Guard

When porting, prefer adapter extraction over UI rewrite. Preserve existing page behavior unless the selected task requires a product change.

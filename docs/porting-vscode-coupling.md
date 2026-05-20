# VS Code Coupling Map

Task: `M1-01` map every current VS Code import/API dependency before localhost port work starts.

## Scan Method

- Searched runtime code with `rg -n "import \* as vscode|require\('vscode'\)|acquireVsCodeApi|--vscode-" src package.json`.
- Read each hit to classify the dependency as `core leak`, `UI bridge`, `storage`, `auth`, `LLM`, or `command shell`.
- Did not rely on graph artifacts. None exist yet in this repo.

## Summary

- `core leak`: `src/core/rule-compiler.ts`
- `UI bridge`: `src/webview/panel.ts`, `src/webview/panel-html.ts`, `src/webview/panel-sidebar.ts`, `src/webview/panel-shared.ts`, `src/webview/shared.ts`, `src/webview/styles.css`, `src/webview/styles-pages.css`, `src/webview/app.ts`, `src/webview/page-antipatterns.ts`
- `storage`: `src/extension.ts`, `src/webview/page-learning-state.ts`, `src/webview/page-achievements.ts`, `src/webview/page-burndown.ts`, `src/webview/page-experiments.ts`, `src/webview/panel-rpc.ts`, `src/webview/panel-request-service.ts`
- `auth`: `src/webview/panel-request-service.ts`
- `LLM`: `src/core/rule-compiler.ts`, `src/webview/panel-llm.ts`, `src/webview/panel-rpc.ts`, `src/webview/panel-request-service.ts`
- `command shell`: `package.json`, `src/extension.ts`, `src/webview/panel.ts`, `src/webview/panel-sidebar.ts`, `src/webview/panel-rpc.ts`, `src/webview/panel-request-service.ts`
- test-only bridge references: `src/webview/webview-smoke.test.ts`, `src/webview/html-tag.test.ts`

## Coupling Inventory

| File | Class | VS Code dependency | Why coupled now | Porting note |
| --- | --- | --- | --- | --- |
| `package.json:36-75` | command shell | `activationEvents`, extension `main`, contributed commands, activity-bar container, webview view | Extension only starts inside VS Code command + view lifecycle. | Local app needs its own entrypoint and routes; these manifest contributions disappear from MVP localhost runtime. |
| `src/extension.ts:9,31-66,72-167` | command shell, storage | `ExtensionContext`, `window.showWarningMessage`, `showQuickPick`, `showInformationMessage`, `createOutputChannel`, `workspace.workspaceFolders`, `commands.registerCommand`, `registerWebviewViewProvider`, `globalState`, `extensionUri`, `subscriptions` | Main extension bootstrap, trust approval UI, command registration, sidebar registration, persistent store injection. | Split into localhost bootstrap + local persistence adapter. Trust approval should become app UI, not modal VS Code chrome. |
| `src/webview/panel.ts:8,28-29,31,42,66-86,197,238,272` | UI bridge, command shell, storage | `WebviewPanel`, `Webview`, `ViewColumn`, `window.createWebviewPanel`, `Uri.joinPath`, `workspace.name`, `env.openExternal`, `Memento` | Dashboard only exists as VS Code webview panel and reads VS Code workspace metadata. | Replace with browser route + HTTP/static asset host. Move persisted panel state behind runtime-neutral app storage. |
| `src/webview/panel-html.ts:6,10-18` | UI bridge | `Webview`, `Uri.joinPath`, `webview.asWebviewUri`, `webview.cspSource` | HTML shell assumes VS Code resource URI rewriting and webview CSP. | Localhost can serve normal `/assets/...` paths and standard CSP headers. |
| `src/webview/panel-sidebar.ts:6,10-33,64-131` | UI bridge, command shell | `WebviewViewProvider`, `WebviewView`, `Uri.joinPath`, `commands.executeCommand`, inline `acquireVsCodeApi()`, VS Code theme vars | Welcome/sidebar card only works as activity-bar webview view. | Re-express as normal page/sidebar component. Button actions should call browser client methods, not extension commands. |
| `src/webview/shared.ts:8-9,35,106-108` | UI bridge, storage | `acquireVsCodeApi()`, `postMessage`, `getState`, `setState`, `--vscode-*` theme vars | Client RPC and transient state assume VS Code webview host API. | Introduce runtime-neutral `AppClient` and browser-safe state store. Theme tokens need app-owned CSS variables. |
| `src/webview/panel-shared.ts:7,42-50` | UI bridge | `vscode.Webview` typing and `webview.postMessage(...)` | Helper layer is bound to VS Code message transport. | Keep message shape, swap transport to browser client/server boundary. |
| `src/webview/page-learning-state.ts:177,199-200` | storage | `vscode.getState()`, `vscode.setState()` | Learning page state cached in webview host state. | Replace with browser storage abstraction; likely `localStorage` or server-backed settings cache. |
| `src/webview/page-achievements.ts:57,63-64` | storage | `vscode.getState()`, `vscode.setState()` | Achievement unlock state cached in webview host state. | Move to neutral page-state adapter. |
| `src/webview/page-burndown.ts:81,92-93,112-117` | storage | `vscode.getState()`, `vscode.setState()` | Model budgets use webview state as fast cache before RPC persistence. | Keep logic, swap transient cache layer. Disk persistence should move to local app settings API. |
| `src/webview/page-experiments.ts:75,85-87,96,101-102,211` | storage | `vscode.getState()`, `vscode.setState()` | Feature lab toggles and active tab rely on webview state. | Move to neutral client-side state persistence. |
| `src/webview/panel-rpc.ts:741-742,855-856,910,933-934,1006,1010-1023` | storage, command shell, LLM | dynamic `require('vscode')`, `workspace.workspaceFolders`, `commands.executeCommand`, `LanguageModelChatMessage` | RPC layer reaches back into extension APIs for rule-layer discovery, review command dispatch, and Copilot prompts. | Split: storage lookups go behind app/server adapter; review action becomes local UI flow; LLM flows stay disabled/offline for MVP or move behind explicit provider adapters later. |
| `src/webview/panel-llm.ts:8,313-393` | LLM | `vscode.lm.selectChatModels`, `LanguageModelChat`, `LanguageModelChatMessage`, `CancellationTokenSource`, `CancellationError` | All AI generation/review helpers are hard-wired to Copilot chat model API. | Extract provider interface. MVP should preserve offline default by leaving provider unset/disabled. |
| `src/webview/panel-request-service.ts:8,121,275-277,317-318,340-341,413-414,474,527,595-596,631-632,692-693,784-785,896-897,1119` | command shell, LLM, storage, auth | `vscode.Webview`, `commands.executeCommand('workbench.action.chat.open')`, many `LanguageModelChatMessage` builders, `workspace.fs.writeFile`, `Uri.file`, `authentication.getSession('github', ...)` | Service mixes Copilot chat launch, Copilot model prompts, disk writes through VS Code FS, and GitHub auth token retrieval for remote catalog/PR stats. | Needs hardest separation. For MVP localhost keep local file writes via Node FS, gate/omit GitHub + Copilot flows, and move any future online path behind explicit opt-in adapters. |
| `src/core/rule-compiler.ts:77-94` | core leak, LLM | dynamic `require('vscode')`, `vscode.lm`, `LanguageModelChatMessage`, `model.sendRequest` | Core module depends on VS Code runtime to compile NL rules. | First core API extraction target. Move this behind injected provider or adapter so `src/core` has zero `vscode` imports. |
| `src/webview/styles.css:9-36,49-50,2152-2390,2521-2546,2675-2677,3733-3772` | UI bridge | `--vscode-*` theme tokens for colors, fonts, inputs, progress, code blocks, scrollbars | Main UI palette inherits VS Code theme variables. | Replace with app-owned design tokens; keep dark defaults as fallback only. |
| `src/webview/styles-pages.css:807-814,834-835,873-884,1039-1303` | UI bridge | `--vscode-editor-*`, `--vscode-font-family` | Page-specific code blocks and explorer widgets inherit editor tokens. | Swap to app tokens during localhost theming pass. |
| `src/webview/app.ts:220-224` | UI bridge | `--vscode-editor-background`, `--vscode-progressBar-background` in computed CSS vars | Runtime-generated calendar colors assume VS Code theme tokens exist. | Compute against app tokens instead. |
| `src/webview/page-antipatterns.ts:752` | UI bridge | `var(--vscode-font-family, sans-serif)` inside SVG text | One chart label still binds directly to VS Code font variable. | Fold into shared typography token. |
| `src/webview/webview-smoke.test.ts:12-21` | UI bridge (test-only) | stubs `acquireVsCodeApi()` before importing `shared.ts` | Test harness simulates webview host so `shared.ts` can load under JSDOM. | Keep until browser-safe client bootstrap no longer imports host API at module load. |
| `src/webview/html-tag.test.ts:8-10` | UI bridge (test-only) | comment notes `shared.ts` depends on `acquireVsCodeApi` and browser globals | No runtime VS Code call here, but test exists because webview helpers are host-coupled. | After transport bootstrap is neutral, this test can import shared helpers directly. |

## Class Notes

### Core leak

- `src/core/rule-compiler.ts` is only runtime `src/core` file currently calling `require('vscode')`.
- `src/core/rule-trust.ts` mentions `vscode.Memento` in a comment/type description only; no runtime `vscode` import there.
- This makes `rule-compiler` first blocker for a clean public core API in `M1-02`.

### UI bridge

- Webview host contract has 3 layers:
  - shell creation: `panel.ts`, `panel-html.ts`, `panel-sidebar.ts`
  - client transport/state: `shared.ts`, `panel-shared.ts`
  - theme inheritance: `styles.css`, `styles-pages.css`, `app.ts`, one SVG label in `page-antipatterns.ts`
- Test harnesses already expose this coupling:
  - `webview-smoke.test.ts` stubs `acquireVsCodeApi()`
  - `html-tag.test.ts` avoids importing `shared.ts` because host globals are required at module load
- Browser port can preserve page behavior if it replaces host APIs, not page logic.

### Storage

- Current storage splits across:
  - `context.globalState` / `vscode.Memento` in extension host
  - `vscode.workspace.fs.writeFile(...)` for installed skills/catalog items
  - `acquireVsCodeApi().getState()/setState()` for transient webview state
  - `vscode.workspace.workspaceFolders` / `workspace.name` for workspace identity
- Localhost app needs one explicit storage adapter for each: settings, file writes, transient UI state, workspace selection.

### Auth

- Only confirmed auth dependency is GitHub session retrieval in `src/webview/panel-request-service.ts:1119`.
- That auth path supports GitHub PR/collaborator/catalog fetches and is incompatible with MVP offline defaults.

### LLM

- Confirmed VS Code Copilot model dependencies:
  - `src/core/rule-compiler.ts`
  - `src/webview/panel-llm.ts`
  - `src/webview/panel-rpc.ts`
  - `src/webview/panel-request-service.ts`
- These flows must stay disabled or adapter-backed in MVP because product + privacy docs forbid default network use.

### Command shell

- Manifest + `extension.ts` own VS Code lifecycle.
- Sidebar + panel code dispatch VS Code commands instead of calling a runtime-neutral app client.
- `workbench.action.chat.open` in `panel-request-service.ts` is pure VS Code shell behavior and has no localhost equivalent.

## Recommended Extraction Order

1. `M1-02`: define core public API around parser/analyzer/rule engine without `vscode` types.
2. Lift `src/core/rule-compiler.ts` behind injected provider boundary first; it is only clear core leak.
3. Replace `shared.ts` transport contract with runtime-neutral `AppClient`.
4. Move webview-state persistence to neutral browser/local settings adapter.
5. Cut or gate GitHub auth + Copilot LLM flows behind explicit non-MVP adapters.

## Verification Notes

- Coverage for this map was checked against current grep hits, including:
  - runtime imports / requires of `vscode`
  - `acquireVsCodeApi()` calls
  - direct `--vscode-*` theme token usage
- No source files changed for this task.

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createReadStream, existsSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join, normalize } from 'node:path';
import { createCorePublicApi, type AnalyzerInput, type CorePublicApi } from '../core/public-api';
import type { DateFilter } from '../core/types';

export interface LocalResponse {
  statusCode: number;
  contentType: string;
  body: string;
}

export interface LocalServerOptions {
  core?: CorePublicApi;
  logsDirs?: string[];
  now?: () => number;
}

export interface LocalApp {
  routeLocalRequest(method: string, path: string, body?: string): Promise<LocalResponse>;
  createServer(): Server;
}

const HEALTH_PAYLOAD = {
  status: 'ok',
  service: 'ai-engineer-coach-local',
  offline: true,
};

const LOCAL_APP_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AI Engineering Coach</title>
  <link href="/dist/webview/styles.css" rel="stylesheet">
  <style>
    :root {
      --vscode-editor-background: #1e1e1e;
      --vscode-editor-foreground: #d4d4d4;
      --vscode-sideBar-background: #252526;
      --vscode-button-background: #0e639c;
      --vscode-button-foreground: #ffffff;
      --vscode-badge-background: #4d4d4d;
      --vscode-badge-foreground: #ffffff;
      --vscode-input-background: #3c3c3c;
      --vscode-input-foreground: #cccccc;
      --vscode-input-border: #3c3c3c;
      --vscode-list-hoverBackground: #2a2d2e;
      --vscode-focusBorder: #007fd4;
      --vscode-foreground: #cccccc;
      --vscode-descriptionForeground: #969696;
      --vscode-textLink-foreground: #3794ff;
      --vscode-charts-red: #f14c4c;
      --vscode-charts-green: #89d185;
      --vscode-charts-blue: #3794ff;
      --vscode-charts-yellow: #cca700;
      --vscode-charts-orange: #d18616;
      --vscode-charts-purple: #b180d7;
    }
    body { background: var(--vscode-editor-background); color: var(--vscode-editor-foreground); margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  </style>
</head>
<body>
  <div id="app">
    <nav id="sidebar">
      <ul class="nav-links">
        <li class="nav-group-header">Observe</li>
        <li><a href="#" data-page="dashboard" class="active"><span class="nav-icon">&#9632;</span> Dashboard</a></li>
        <li><a href="#" data-page="timeline"><span class="nav-icon">&#9472;</span> Timeline<span class="nav-badge" id="badge-sessions"></span></a></li>
        <li><a href="#" data-page="image-gallery"><span class="nav-icon">&#9633;</span> Coding Moments</a></li>
        <li class="nav-group-header">Measure</li>
        <li><a href="#" data-page="output"><span class="nav-icon">&#9650;</span> Output<span class="nav-badge" id="badge-output"></span></a></li>
        <li><a href="#" data-page="patterns"><span class="nav-icon">&#9632;</span> Patterns</a></li>
        <li class="nav-group-header">Improve</li>
        <li><a href="#" data-page="anti-patterns"><span class="nav-icon">&#9888;</span> Anti-Patterns<span class="nav-badge" id="badge-antipatterns"></span></a></li>
        <li><a href="#" data-page="skills"><span class="nav-icon">&#9733;</span> Skill Finder<span class="nav-badge" id="badge-skills"></span></a></li>
        <li><a href="#" data-page="config-health"><span class="nav-icon">&#9670;</span> Context Health</a></li>
        <li><a href="#" data-page="level-up"><span class="nav-icon">&#9733;</span> Level Up</a></li>
        <li class="nav-group-header">Explore</li>
        <li><a href="#" data-page="data-explorer"><span class="nav-icon">&#9776;</span> Data Explorer</a></li>
        <li><a href="#" data-page="rule-playground"><span class="nav-icon">&#9881;</span> Rule Playground</a></li>
      </ul>
      <div class="sidebar-filters">
        <div class="sidebar-filter">
          <label>Workspace</label>
          <div class="ws-toggle" id="ws-toggle">
            <button class="ws-toggle-btn active" data-ws="current">Current</button>
            <button class="ws-toggle-btn" data-ws="all">All</button>
          </div>
          <div class="combobox" id="ws-combobox">
            <input type="text" id="ws-filter-input" placeholder="Search workspaces..." autocomplete="off" />
            <div class="combobox-list" id="ws-filter-list"></div>
            <input type="hidden" id="ws-filter" />
          </div>
        </div>
        <div class="sidebar-filter">
          <label for="harness-filter">Harness</label>
          <select id="harness-filter"><option value="">All Harnesses</option></select>
        </div>
      </div>
    </nav>
    <main id="content"></main>
  </div>
  <script src="/dist/webview/app.js"></script>
</body>
</html>
`;

function send(res: ServerResponse, statusCode: number, contentType: string, body: string): void {
  res.writeHead(statusCode, {
    'content-type': contentType,
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}

function json(statusCode: number, payload: unknown): LocalResponse {
  return {
    statusCode,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(payload),
  };
}

function createDashboardPayload(parsed: AnalyzerInput, core: CorePublicApi, filter?: DateFilter): Record<string, unknown> {
  const analyzer = core.analyzer.create(parsed);
  return {
    stats: analyzer.getStats(filter),
    dailyActivity: analyzer.getDailyActivity(filter),
    workspaceBreakdown: analyzer.getWorkspaceBreakdown(filter),
    harnessBreakdown: analyzer.getHarnessBreakdown(filter),
    antiPatterns: analyzer.getAntiPatterns(filter),
    codeProduction: analyzer.getCodeProduction(filter),
    workspaces: analyzer.getWorkspaces(),
    harnesses: analyzer.getHarnesses(),
  };
}

function parseBody(body?: string): unknown {
  if (!body) {
    return {};
  }
  return JSON.parse(body) as unknown;
}

function rpcData(method: string, payload: Record<string, unknown>): unknown {
  switch (method) {
    case 'getStats': return payload.stats;
    case 'getDailyActivity': return payload.dailyActivity;
    case 'getWorkspaceBreakdown': return payload.workspaceBreakdown;
    case 'getHarnessBreakdown': return payload.harnessBreakdown;
    case 'getAntiPatterns': return payload.antiPatterns;
    case 'getCodeProduction': return payload.codeProduction;
    case 'getWorkspaces': return payload.workspaces;
    case 'getHarnesses': return payload.harnesses;
    default: return undefined;
  }
}

function staticResponse(pathname: string): LocalResponse | null {
  if (!pathname.startsWith('/dist/webview/')) {
    return null;
  }

  const relative = normalize(pathname.slice('/dist/webview/'.length));
  if (relative.startsWith('..')) {
    return json(404, { error: 'not_found' });
  }

  const filePath = join(process.cwd(), 'dist', 'webview', relative);
  if (!existsSync(filePath)) {
    return json(404, { error: 'not_found' });
  }

  const contentType = relative.endsWith('.css')
    ? 'text/css; charset=utf-8'
    : relative.endsWith('.js')
      ? 'application/javascript; charset=utf-8'
      : 'application/octet-stream';
  return {
    statusCode: 200,
    contentType,
    body: '',
  };
}

export function createLocalApp(options: LocalServerOptions = {}): LocalApp {
  const core = options.core ?? createCorePublicApi();
  const now = options.now ?? Date.now;
  let parsed: AnalyzerInput | null = null;
  let loadedAt: string | null = null;

  async function reload(): Promise<LocalResponse> {
    const logsDirs = options.logsDirs ?? core.parser.findLogsDirs();
    const { result } = await core.parser.parseAllLogsAsyncDetailed(logsDirs);
    parsed = result;
    loadedAt = new Date(now()).toISOString();

    const dashboard = createDashboardPayload(parsed, core);
    return json(200, {
      loadedAt,
      logsDirs,
      stats: dashboard.stats,
    });
  }

  function clearParsedState(): LocalResponse {
    core.parser.clearCache();
    parsed = null;
    loadedAt = null;
    return json(200, { cleared: true });
  }

  async function route(method: string, path: string, body?: string): Promise<LocalResponse> {
    const url = new URL(path, 'http://localhost');
    if (method === 'GET' && url.pathname === '/api/health') {
      return json(200, HEALTH_PAYLOAD);
    }

    if (method === 'POST' && url.pathname === '/api/reload') {
      return reload();
    }

    if (method === 'GET' && url.pathname === '/api/dashboard') {
      if (!parsed) {
        return json(409, { error: 'not_loaded' });
      }
      return json(200, {
        loadedAt,
        ...createDashboardPayload(parsed, core),
      });
    }

    if (method === 'POST' && url.pathname === '/api/rpc') {
      if (!parsed) {
        return json(409, { error: 'not_loaded' });
      }
      const request = parseBody(body) as { method?: unknown; params?: unknown };
      if (typeof request.method !== 'string') {
        return json(400, { error: 'invalid_rpc_method' });
      }
      const filter = request.params && typeof request.params === 'object'
        ? request.params as DateFilter
        : undefined;
      const payload = createDashboardPayload(parsed, core, filter);
      const data = rpcData(request.method, payload);
      return data === undefined
        ? json(404, { error: 'unknown_rpc_method' })
        : json(200, { data });
    }

    if (method === 'POST' && url.pathname === '/api/cache/clear') {
      return clearParsedState();
    }

    if (method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return {
        statusCode: 200,
        contentType: 'text/html; charset=utf-8',
        body: LOCAL_APP_HTML,
      };
    }

    const staticFile = method === 'GET' ? staticResponse(url.pathname) : null;
    if (staticFile) {
      return staticFile;
    }

    return json(404, { error: 'not_found' });
  }

  function handleRequest(req: IncomingMessage, res: ServerResponse): void {
    const chunks: Buffer[] = [];
    req.on('data', chunk => chunks.push(Buffer.from(chunk)));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      void route(req.method ?? 'GET', req.url ?? '/', body)
        .then(response => {
          if (response.body === '' && req.url?.startsWith('/dist/webview/')) {
            const pathname = new URL(req.url, 'http://localhost').pathname;
            const relative = normalize(pathname.slice('/dist/webview/'.length));
            createReadStream(join(process.cwd(), 'dist', 'webview', relative))
              .on('error', () => send(res, 404, 'application/json; charset=utf-8', JSON.stringify({ error: 'not_found' })))
              .once('open', () => {
                res.writeHead(response.statusCode, {
                  'content-type': response.contentType,
                  'cache-control': 'no-store',
                });
              })
              .pipe(res);
            return;
          }
          send(res, response.statusCode, response.contentType, response.body);
        })
        .catch(error => {
          const message = error instanceof Error ? error.message : String(error);
          const response = json(500, { error: 'internal_error', message });
          send(res, response.statusCode, response.contentType, response.body);
        });
    });
  }

  return {
    routeLocalRequest: route,
    createServer() {
      return createServer(handleRequest);
    },
  };
}

export function routeLocalRequest(method: string, path: string, body?: string): Promise<LocalResponse> {
  const app = createLocalApp();
  return app.routeLocalRequest(method, path, body);
}

export function createLocalServer(options: LocalServerOptions = {}): Server {
  return createLocalApp(options).createServer();
}

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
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
  routeLocalRequest(method: string, path: string): Promise<LocalResponse>;
  createServer(): Server;
}

const HEALTH_PAYLOAD = {
  status: 'ok',
  service: 'ai-engineer-coach-local',
  offline: true,
};

const STATIC_PLACEHOLDER_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AI Engineering Coach</title>
</head>
<body>
  <main id="app">AI Engineering Coach local app placeholder</main>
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

  async function route(method: string, path: string): Promise<LocalResponse> {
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

    if (method === 'POST' && url.pathname === '/api/cache/clear') {
      return clearParsedState();
    }

    if (method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return {
        statusCode: 200,
        contentType: 'text/html; charset=utf-8',
        body: STATIC_PLACEHOLDER_HTML,
      };
    }

    return json(404, { error: 'not_found' });
  }

  function handleRequest(req: IncomingMessage, res: ServerResponse): void {
    void route(req.method ?? 'GET', req.url ?? '/')
      .then(response => send(res, response.statusCode, response.contentType, response.body))
      .catch(error => {
        const message = error instanceof Error ? error.message : String(error);
        const response = json(500, { error: 'internal_error', message });
        send(res, response.statusCode, response.contentType, response.body);
      });
  }

  return {
    routeLocalRequest: route,
    createServer() {
      return createServer(handleRequest);
    },
  };
}

export function routeLocalRequest(method: string, path: string): Promise<LocalResponse> {
  const app = createLocalApp();
  return app.routeLocalRequest(method, path);
}

export function createLocalServer(options: LocalServerOptions = {}): Server {
  return createLocalApp(options).createServer();
}

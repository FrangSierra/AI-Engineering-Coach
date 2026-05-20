/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from 'vitest';
import { createCorePublicApi, type CorePublicApi } from '../core/public-api';
import type { Session, SessionRequest } from '../core/types';
import { createLocalApp, createLocalServer, routeLocalRequest } from './server';

function makeRequest(overrides: Partial<SessionRequest> = {}): SessionRequest {
  return {
    requestId: 'req-1',
    timestamp: Date.UTC(2026, 0, 2, 10),
    messageText: 'Implement dashboard API',
    responseText: 'Done',
    isCanceled: false,
    agentName: 'Codex',
    agentMode: 'agent',
    modelId: 'gpt-5',
    toolsUsed: [],
    editedFiles: [],
    referencedFiles: [],
    slashCommand: '',
    variableKinds: {},
    customInstructions: [],
    skillsUsed: [],
    firstProgress: 100,
    totalElapsed: 500,
    messageLength: 24,
    responseLength: 4,
    userCode: [],
    aiCode: [{ language: 'typescript', loc: 12 }],
    toolConfirmations: [],
    promptTokens: null,
    completionTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    compaction: null,
    todoSnapshot: null,
    workType: 'feature',
    ...overrides,
  };
}

function makeSession(overrides: Partial<Session> = {}): Session {
  const requests = overrides.requests ?? [makeRequest()];
  return {
    sessionId: 'sess-1',
    workspaceId: 'ws-1',
    workspaceName: 'coach-fixture',
    location: 'local',
    harness: 'Codex',
    creationDate: Date.UTC(2026, 0, 2, 9),
    lastMessageDate: Date.UTC(2026, 0, 2, 10),
    requestCount: requests.length,
    requests,
    ...overrides,
  };
}

function makeFixtureCore(): CorePublicApi {
  const core = createCorePublicApi();
  return {
    ...core,
    parser: {
      ...core.parser,
      clearCache: vi.fn(),
      findLogsDirs: () => ['/fixture/logs'],
      parseAllLogsAsyncDetailed: async () => ({
        result: {
          sessions: [
            makeSession({
              requests: [
                makeRequest(),
                makeRequest({
                  requestId: 'req-2',
                  timestamp: Date.UTC(2026, 0, 3, 11),
                }),
              ],
            }),
          ],
          editLocIndex: new Map(),
          workspaces: new Map([['ws-1', { id: 'ws-1', name: 'coach-fixture', path: '/fixture/workspace' }]]),
          sessionSourceIndex: new Map(),
        },
        dirMetas: {},
      }),
    },
  };
}

describe('local server', () => {
  it('serves GET /api/health for local readiness checks', async () => {
    const response = await routeLocalRequest('GET', '/api/health');

    expect(response.statusCode).toBe(200);
    expect(response.contentType).toContain('application/json');
    expect(JSON.parse(response.body)).toEqual({
      status: 'ok',
      service: 'ai-engineer-coach-local',
      offline: true,
    });
  });

  it('serves POST /api/reload and caches parsed fixture data for dashboard reads', async () => {
    const app = createLocalApp({
      core: makeFixtureCore(),
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    const reload = await app.routeLocalRequest('POST', '/api/reload');
    const reloaded = JSON.parse(reload.body);

    expect(reload.statusCode).toBe(200);
    expect(reloaded).toMatchObject({
      loadedAt: '2026-01-03T12:00:00.000Z',
      logsDirs: ['/fixture/logs'],
      stats: {
        totalSessions: 1,
        totalWorkspaces: 1,
        totalRequests: 2,
      },
    });

    const dashboard = await app.routeLocalRequest('GET', '/api/dashboard');
    const payload = JSON.parse(dashboard.body);

    expect(dashboard.statusCode).toBe(200);
    expect(payload.stats).toEqual({
      totalSessions: 1,
      totalWorkspaces: 1,
      totalRequests: 2,
    });
    expect(payload.dailyActivity.labels).toEqual(['2026-01-02', '2026-01-03']);
    expect(payload.workspaceBreakdown).toEqual({ labels: ['coach-fixture'], values: [2] });
    expect(payload.harnessBreakdown).toEqual({ labels: ['Codex'], sessions: [1], requests: [2] });
  });

  it('serves browser AppClient RPC methods from parsed local state', async () => {
    const app = createLocalApp({
      core: makeFixtureCore(),
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const stats = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getStats', params: {} }));
    expect(stats.statusCode).toBe(200);
    expect(JSON.parse(stats.body)).toEqual({
      data: {
        totalSessions: 1,
        totalWorkspaces: 1,
        totalRequests: 2,
      },
    });

    const harnesses = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getHarnesses' }));
    expect(harnesses.statusCode).toBe(200);
    expect(JSON.parse(harnesses.body)).toEqual({ data: ['Codex'] });
  });

  it('requires reload before serving browser AppClient RPC data', async () => {
    const app = createLocalApp({ core: makeFixtureCore() });

    const response = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getStats' }));

    expect(response.statusCode).toBe(409);
    expect(JSON.parse(response.body)).toEqual({ error: 'not_loaded' });
  });

  it('requires reload before serving dashboard data', async () => {
    const app = createLocalApp({ core: makeFixtureCore() });

    const response = await app.routeLocalRequest('GET', '/api/dashboard');

    expect(response.statusCode).toBe(409);
    expect(JSON.parse(response.body)).toEqual({ error: 'not_loaded' });
  });

  it('clears parser cache and in-memory dashboard state', async () => {
    const core = makeFixtureCore();
    const app = createLocalApp({
      core,
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const cleared = await app.routeLocalRequest('POST', '/api/cache/clear');

    expect(cleared.statusCode).toBe(200);
    expect(JSON.parse(cleared.body)).toEqual({ cleared: true });
    expect(core.parser.clearCache).toHaveBeenCalledTimes(1);

    const dashboard = await app.routeLocalRequest('GET', '/api/dashboard');
    expect(dashboard.statusCode).toBe(409);
    expect(JSON.parse(dashboard.body)).toEqual({ error: 'not_loaded' });
  });

  it('serves a static host placeholder', async () => {
    const response = await routeLocalRequest('GET', '/');

    expect(response.statusCode).toBe(200);
    expect(response.contentType).toContain('text/html');
    expect(response.body).toContain('<main id="content"></main>');
    expect(response.body).toContain('/dist/webview/app.js');
  });

  it('creates a Node HTTP server for the routed local app', () => {
    const server = createLocalServer();

    expect(server.listening).toBe(false);
    server.close();
  });
});

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { createCorePublicApi, type CorePublicApi } from '../core/public-api';
import type { Session, SessionRequest } from '../core/types';
import { createLocalApp, createLocalServer, routeLocalRequest } from './server';

const IMAGE_SESSION_FIXTURE_PATH = join(process.cwd(), 'tests', 'fixtures', 'image-session.json');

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
                makeRequest({
                  variableKinds: { image: 1 },
                }),
                makeRequest({
                  requestId: 'req-2',
                  timestamp: Date.UTC(2026, 0, 3, 11),
                }),
              ],
            }),
          ],
          editLocIndex: new Map(),
          workspaces: new Map([['ws-1', { id: 'ws-1', name: 'coach-fixture', path: process.cwd() }]]),
          sessionSourceIndex: new Map([['sess-1', {
            kind: 'vscode-session-file',
            filePath: IMAGE_SESSION_FIXTURE_PATH,
            workspaceId: 'ws-1',
            workspaceName: 'coach-fixture',
            harness: 'Codex',
          }]]),
        },
        dirMetas: {},
      }),
    },
  };
}

function makeSkillFinderCore(): CorePublicApi {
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
              sessionId: 'skill-sess-1',
              creationDate: Date.UTC(2026, 0, 5, 9),
              lastMessageDate: Date.UTC(2026, 0, 5, 10),
              requests: [
                makeRequest({
                  requestId: 'skill-req-1',
                  timestamp: Date.UTC(2026, 0, 5, 9, 0),
                  messageText: 'Package coach extension build workflow',
                  messageLength: 38,
                }),
                makeRequest({
                  requestId: 'skill-req-2',
                  timestamp: Date.UTC(2026, 0, 5, 9, 30),
                  messageText: 'Package coach extension build workflow',
                  messageLength: 38,
                }),
              ],
            }),
            makeSession({
              sessionId: 'skill-sess-2',
              creationDate: Date.UTC(2026, 0, 6, 9),
              lastMessageDate: Date.UTC(2026, 0, 6, 10),
              requests: [
                makeRequest({
                  requestId: 'skill-req-3',
                  timestamp: Date.UTC(2026, 0, 6, 9, 0),
                  messageText: 'Package coach extension build workflow',
                  messageLength: 38,
                }),
                makeRequest({
                  requestId: 'skill-req-4',
                  timestamp: Date.UTC(2026, 0, 6, 9, 30),
                  messageText: 'Package coach extension build workflow',
                  messageLength: 38,
                }),
              ],
            }),
          ],
          editLocIndex: new Map(),
          workspaces: new Map([['ws-1', { id: 'ws-1', name: 'coach-fixture', path: process.cwd() }]]),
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

  it('persists learning and achievement view state across local app instances', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'coach-view-state-'));
    const viewStateFile = join(tempDir, 'view-state.json');

    try {
      const app = createLocalApp({
        core: makeFixtureCore(),
        viewStateFile,
      });

      const save = await app.routeLocalRequest('POST', '/api/view-state', JSON.stringify({
        state: {
          learningState: {
            xp: 25,
            solved: 2,
            cachedQuizKey: 'q:typescript',
            cachedQuizzes: [{ question: 'Q1' }],
          },
          achievementState: { unlockDates: { 'ten-k-requests': 123 } },
          ignored: 'drop-me',
        },
      }));

      expect(save.statusCode).toBe(200);
      expect(JSON.parse(readFileSync(viewStateFile, 'utf-8'))).toEqual({
        learningState: {
          xp: 25,
          solved: 2,
          cachedQuizKey: 'q:typescript',
          cachedQuizzes: [{ question: 'Q1' }],
        },
        achievementState: { unlockDates: { 'ten-k-requests': 123 } },
      });

      const nextApp = createLocalApp({
        core: makeFixtureCore(),
        viewStateFile,
      });
      const state = await nextApp.routeLocalRequest('GET', '/api/view-state');

      expect(state.statusCode).toBe(200);
      expect(JSON.parse(state.body)).toEqual({
        state: {
          learningState: {
            xp: 25,
            solved: 2,
            cachedQuizKey: 'q:typescript',
            cachedQuizzes: [{ question: 'Q1' }],
          },
          achievementState: { unlockDates: { 'ten-k-requests': 123 } },
        },
      });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('serves primary observe and measure page RPC data from parsed local state', async () => {
    const app = createLocalApp({
      core: makeFixtureCore(),
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const dayTimeline = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getDayTimeline',
      params: { date: '2026-01-03', filter: {} },
    }));
    expect(dayTimeline.statusCode).toBe(200);
    expect(JSON.parse(dayTimeline.body).data).toMatchObject({
      date: '2026-01-03',
      sessionCount: 1,
    });

    const sessions = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getSessions',
      params: { page: 1, pageSize: 10, filter: {}, search: 'coach' },
    }));
    expect(sessions.statusCode).toBe(200);
    expect(JSON.parse(sessions.body).data).toMatchObject({
      total: 1,
      pageSize: 10,
    });

    const detail = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getSessionDetail',
      params: { sessionId: 'sess-1' },
    }));
    expect(detail.statusCode).toBe(200);
    expect(JSON.parse(detail.body).data).toMatchObject({
      sessionId: 'sess-1',
      workspaceName: 'coach-fixture',
    });

    const heatmap = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getHeatmap', params: {} }));
    expect(heatmap.statusCode).toBe(200);
    expect(JSON.parse(heatmap.body).data.heatmap).toHaveLength(7);

    const workLife = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getWorkLifeBalance', params: {} }));
    expect(workLife.statusCode).toBe(200);
    expect(JSON.parse(workLife.body).data).toMatchObject({
      totalRequests: 2,
      weekdayReqs: 1,
    });

    const calendar = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getCalendarActivity', params: {} }));
    expect(calendar.statusCode).toBe(200);
    expect(JSON.parse(calendar.body).data.days.length).toBeGreaterThan(0);

    const projectOverview = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getProjectOverview', params: {} }));
    expect(projectOverview.statusCode).toBe(200);
    expect(JSON.parse(projectOverview.body).data).toHaveProperty('projects');
  });

  it('serves localhost Level Up analytics primitives from parsed local state', async () => {
    const app = createLocalApp({
      core: makeFixtureCore(),
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const flowState = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getFlowState',
      params: {},
    }));
    expect(flowState.statusCode).toBe(200);
    expect(JSON.parse(flowState.body).data).toMatchObject({
      overallFlowScore: expect.any(Number),
      avgFollowUpSec: expect.any(Number),
      suggestions: expect.any(Array),
    });

    const hourly = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getHourlyDistribution',
      params: {},
    }));
    expect(hourly.statusCode).toBe(200);
    expect(JSON.parse(hourly.body).data).toMatchObject({
      hours: expect.any(Array),
      byType: expect.any(Object),
    });

    const consumption = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getConsumption',
      params: {},
    }));
    expect(consumption.statusCode).toBe(200);
    expect(JSON.parse(consumption.body).data).toMatchObject({
      totalRequests: 2,
      modelTotals: expect.objectContaining({ 'gpt-5': 2 }),
    });

    const tokenEconomy = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getTokenEconomyDashboard',
      params: {},
    }));
    expect(tokenEconomy.statusCode).toBe(200);
    expect(JSON.parse(tokenEconomy.body).data).toMatchObject({
      metrics: expect.arrayContaining([
        expect.objectContaining({ id: 'totalTokens', confidence: 'unknown' }),
      ]),
      missingState: expect.stringContaining('No measured or tokenized token counters'),
      confidenceBreakdown: expect.any(Array),
      pricing: expect.objectContaining({ source: 'local-static-table' }),
    });

    const deps = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getWorkspaceDeps',
      params: { limit: 1 },
    }));
    expect(deps.statusCode).toBe(200);
    expect(JSON.parse(deps.body).data).toMatchObject({
      deps: [
        expect.objectContaining({
          workspace: 'coach-fixture',
          dependencies: expect.any(Array),
          devDependencies: expect.any(Array),
        }),
      ],
    });
  });

  it('serves offline learning generator RPC data from parsed local state', async () => {
    const app = createLocalApp({
      core: makeFixtureCore(),
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const quiz = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'generateLearningQuiz',
      params: {
        languages: ['TypeScript'],
        topics: ['Testing & QA'],
        difficulty: 'medium',
        packageDeps: ['vitest', 'playwright'],
      },
    }));
    expect(quiz.statusCode).toBe(200);
    expect(JSON.parse(quiz.body).data).toMatchObject({
      questions: expect.arrayContaining([
        expect.objectContaining({
          topic: expect.any(String),
          difficulty: 'medium',
          choices: expect.any(Array),
        }),
      ]),
    });

    const resources = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'generateLearningResources',
      params: {
        languages: ['TypeScript'],
        gaps: ['Async & Concurrency (TypeScript)'],
        focusConcepts: ['Testing & QA'],
        packageDeps: ['playwright', 'vitest'],
        workspaces: ['coach-fixture'],
      },
    }));
    expect(resources.statusCode).toBe(200);
    expect(JSON.parse(resources.body).data).toMatchObject({
      resources: expect.arrayContaining([
        expect.objectContaining({
          title: expect.any(String),
          url: expect.stringMatching(/^https:\/\//),
          reason: expect.any(String),
        }),
      ]),
    });

    const codeReview = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'generateCodeComparison',
      params: {
        languages: ['TypeScript'],
        difficulty: 'hard',
        seenTopics: ['Build user search link'],
      },
    }));
    expect(codeReview.statusCode).toBe(200);
    expect(JSON.parse(codeReview.body).data).toMatchObject({
      rounds: expect.arrayContaining([
        expect.objectContaining({
          title: expect.any(String),
          betterSnippet: expect.stringMatching(/^(A|B)$/),
          language: 'TypeScript',
        }),
      ]),
    });

    const didYouKnow = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'generateDidYouKnow',
      params: {
        languages: ['TypeScript'],
        packageDeps: ['vitest', 'preact'],
        workspaces: ['coach-fixture'],
      },
    }));
    expect(didYouKnow.statusCode).toBe(200);
    expect(JSON.parse(didYouKnow.body).data).toMatchObject({
      facts: expect.arrayContaining([
        expect.objectContaining({
          fact: expect.any(String),
          project: expect.any(String),
          category: expect.any(String),
        }),
      ]),
    });
  });

  it('serves Coding Moments gallery and session image RPC data from parsed local state', async () => {
    const app = createLocalApp({
      core: makeFixtureCore(),
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const gallery = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getImageGallery',
      params: {},
    }));
    expect(gallery.statusCode).toBe(200);
    expect(JSON.parse(gallery.body).data).toMatchObject({
      moments: [
        expect.objectContaining({
          id: 'req-1',
          sessionId: 'sess-1',
          workspace: 'coach-fixture',
          imageCount: 1,
        }),
      ],
      summary: expect.objectContaining({
        totalImages: 1,
        totalMoments: 1,
      }),
    });

    const sessionImages = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getSessionImages',
      params: { sessionId: 'sess-1', requestId: 'req-1' },
    }));
    expect(sessionImages.statusCode).toBe(200);
    expect(JSON.parse(sessionImages.body).data).toEqual({
      images: ['data:image/png;base64,iVBORw0KGgo='],
    });
  });

  it('serves local data explorer schema and field distributions', async () => {
    const app = createLocalApp({
      core: makeFixtureCore(),
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const fields = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getDataExplorerFields',
      params: {},
    }));
    expect(fields.statusCode).toBe(200);
    const fieldsData = JSON.parse(fields.body).data;
    expect(fieldsData).toMatchObject({
      requestCount: 2,
      sessionCount: 1,
    });
    expect(fieldsData.fields.some((field: { name: string }) => field.name === 'messageLength')).toBe(true);

    const detail = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getDataExplorer',
      params: { field: 'messageLength', filter: {} },
    }));
    expect(detail.statusCode).toBe(200);
    expect(JSON.parse(detail.body).data).toMatchObject({
      field: { name: 'messageLength' },
      count: 2,
      stats: {
        min: 24,
        max: 24,
      },
    });
  });

  it('serves local rules, playground, and static context health RPC data', async () => {
    const app = createLocalApp({
      core: makeFixtureCore(),
      now: () => Date.UTC(2026, 0, 3, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const ruleEditor = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getRuleEditor',
      params: {},
    }));
    expect(ruleEditor.statusCode).toBe(200);
    const ruleEditorData = JSON.parse(ruleEditor.body).data;
    expect(ruleEditorData.rules.length).toBeGreaterThan(0);
    expect(ruleEditorData.layers.map((layer: { layer: string }) => layer.layer)).toContain('personal');
    expect(Array.isArray(ruleEditorData.pending)).toBe(true);

    const fieldSchema = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getFieldSchema' }));
    expect(fieldSchema.statusCode).toBe(200);
    expect(JSON.parse(fieldSchema.body).data.fields.some((field: { name: string }) => field.name === 'messageLength')).toBe(true);

    const functions = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getFunctionCatalog' }));
    expect(functions.statusCode).toBe(200);
    expect(JSON.parse(functions.body).data.functions.length).toBeGreaterThan(0);

    const metrics = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getMetricList' }));
    expect(metrics.statusCode).toBe(200);
    expect(JSON.parse(metrics.body).data.metrics.length).toBeGreaterThan(0);

    const parserCoverage = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({ method: 'getParserCoverage' }));
    expect(parserCoverage.statusCode).toBe(200);
    expect(JSON.parse(parserCoverage.body).data).toMatchObject({
      harnesses: ['Codex'],
      matrix: {
        modelId: {
          Codex: {
            populated: 2,
            total: 2,
          },
        },
      },
    });

    const parserPreview = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getParserPreview',
      params: { focusField: 'variableKinds' },
    }));
    expect(parserPreview.statusCode).toBe(200);
    expect(JSON.parse(parserPreview.body).data).toMatchObject({
      samples: [
        expect.objectContaining({
          harness: 'Codex',
          requestIndex: 0,
          fields: expect.objectContaining({
            variableKinds: expect.objectContaining({
              populated: true,
              value: '{image}',
            }),
          }),
        }),
      ],
    });

    const evaluated = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'evaluateExpression',
      params: { expr: 'messageLength >= 24', scope: 'requests' },
    }));
    expect(evaluated.statusCode).toBe(200);
    expect(JSON.parse(evaluated.body).data).toMatchObject({
      matched: 2,
      total: 2,
      ratio: 100,
    });

    const compiled = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'compileNlRule',
      params: { prompt: 'short prompts', scope: 'requests' },
    }));
    expect(compiled.statusCode).toBe(200);
    expect(JSON.parse(compiled.body).data).toMatchObject({
      valid: true,
      usedLlm: false,
    });

    const configHealth = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getConfigHealth',
      params: {},
    }));
    expect(configHealth.statusCode).toBe(200);
    expect(JSON.parse(configHealth.body).data).toMatchObject({
      toolProfile: {
        effective: 'codex',
        source: 'inferred',
      },
      overallScore: expect.any(Number),
      workspaces: expect.any(Array),
    });

    const contextAvailability = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getContextRangeAvailability',
      params: { filter: {} },
    }));
    expect(contextAvailability.statusCode).toBe(200);
    expect(JSON.parse(contextAvailability.body).data).toMatchObject({
      rangesWithTokens: expect.any(Array),
      matchingSessions: 1,
    });

    const contextReview = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'reviewContextFiles',
      params: { workspaceIds: ['ws-1'], count: 1 },
    }));
    expect(contextReview.statusCode).toBe(200);
    expect(JSON.parse(contextReview.body).data.reviews[0]).toMatchObject({
      workspaceId: 'ws-1',
      overallGrade: expect.any(String),
      summary: expect.stringContaining('Local static review'),
    });
  });

  it('serves offline skill finder triage and draft generation RPCs', async () => {
    const app = createLocalApp({
      core: makeSkillFinderCore(),
      now: () => Date.UTC(2026, 0, 6, 12),
    });

    await app.routeLocalRequest('POST', '/api/reload');

    const workflows = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'getWorkflowOptimization',
      params: {},
    }));
    expect(workflows.statusCode).toBe(200);
    const workflowData = JSON.parse(workflows.body).data;
    expect(workflowData.clusters.length).toBeGreaterThan(0);

    const triage = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'triageSkills',
      params: {
        clusters: workflowData.clusters.map((cluster: Record<string, unknown>) => ({
          id: cluster.id,
          label: cluster.label,
          occurrences: cluster.occurrences,
          sessions: cluster.sessions,
          cancelRate: cluster.cancelRate,
          avgCorrectionTurns: cluster.avgCorrectionTurns,
          examples: cluster.examples,
        })),
      },
    }));
    expect(triage.statusCode).toBe(200);
    const triageData = JSON.parse(triage.body).data;
    expect(triageData.triaged[0]).toMatchObject({
      verdict: 'strong',
      suggestedSkillName: expect.stringContaining('Package'),
    });

    const cluster = workflowData.clusters[0];
    const draft = await app.routeLocalRequest('POST', '/api/rpc', JSON.stringify({
      method: 'generateSkillContent',
      params: {
        label: triageData.triaged[0].suggestedSkillName,
        pattern: cluster.label,
        occurrences: cluster.occurrences,
        sessions: cluster.sessions,
        examples: cluster.examples,
        skillDraft: cluster.skillDraft,
      },
    }));
    expect(draft.statusCode).toBe(200);
    expect(JSON.parse(draft.body).data).toMatchObject({
      filename: expect.stringContaining('/SKILL.md'),
      content: expect.stringContaining('## Guidelines'),
    });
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

  it('serves privacy inventory and persists privacy settings', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'coach-privacy-server-'));
    const viewStateFile = join(tempDir, 'view-state.json');
    const privacySettingsFile = join(tempDir, 'settings.json');
    const app = createLocalApp({
      core: makeFixtureCore(),
      viewStateFile,
      privacySettingsFile,
    });

    try {
      const inventory = await app.routeLocalRequest('GET', '/api/privacy/inventory');
      expect(inventory.statusCode).toBe(200);
      expect(JSON.parse(inventory.body).inventory).toMatchObject({
        offlineMode: true,
        readLocations: ['/fixture/logs'],
        network: {
          default: 'disabled',
          mvpUploads: 'none',
        },
        writeLocations: {
          viewState: viewStateFile,
          settings: privacySettingsFile,
        },
        controls: {
          clearCache: true,
          redactedExport: true,
          fullPromptPersistence: false,
        },
      });

      const save = await app.routeLocalRequest('POST', '/api/privacy/settings', JSON.stringify({
        settings: { fullPromptPersistence: true, ignored: true },
      }));
      expect(save.statusCode).toBe(200);
      expect(JSON.parse(save.body)).toEqual({ settings: { fullPromptPersistence: true } });
      expect(JSON.parse(readFileSync(privacySettingsFile, 'utf-8'))).toEqual({ fullPromptPersistence: true });

      const load = await app.routeLocalRequest('GET', '/api/privacy/settings');
      expect(load.statusCode).toBe(200);
      expect(JSON.parse(load.body)).toEqual({ settings: { fullPromptPersistence: true } });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('serves a redacted privacy export after reload', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'coach-privacy-export-'));
    const app = createLocalApp({
      core: makeFixtureCore(),
      privacySettingsFile: join(tempDir, 'settings.json'),
      now: () => Date.UTC(2026, 4, 21, 12),
    });

    try {
      const notLoaded = await app.routeLocalRequest('GET', '/api/privacy/export');
      expect(notLoaded.statusCode).toBe(409);

      await app.routeLocalRequest('POST', '/api/reload');
      const exported = await app.routeLocalRequest('GET', '/api/privacy/export');
      const payload = JSON.parse(exported.body);

      expect(exported.statusCode).toBe(200);
      expect(payload.export).toMatchObject({
        exportedAt: '2026-05-21T12:00:00.000Z',
        offlineMode: true,
        totals: {
          sessions: 1,
          requests: 2,
          workspaces: 1,
          harnesses: ['Codex'],
        },
      });
      expect(payload.export.sessions[0]).toMatchObject({
        sessionId: 'session-1',
        workspaceId: 'workspace-1',
        workspaceName: '[redacted]',
        location: '[redacted]',
        creationDate: null,
        lastMessageDate: null,
      });
      expect(payload.export.sessions[0].requests[0]).toMatchObject({
        requestId: 'request-1',
        timestamp: null,
        messageText: '[redacted]',
        responseText: '[redacted]',
        editedFiles: [],
        referencedFiles: [],
      });
      expect(JSON.stringify(payload.export)).not.toContain('coach-fixture');
      expect(JSON.stringify(payload.export)).not.toContain('Implement dashboard API');
      expect(JSON.stringify(payload.export)).not.toContain('sess-1');
      expect(JSON.stringify(payload.export)).not.toContain('req-1');
      expect(JSON.stringify(payload.export)).not.toContain('ws-1');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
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

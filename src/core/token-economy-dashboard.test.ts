/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import type { Session, SessionRequest } from './types/session-types';
import { createTokenEconomyLedger, createTokenEconomySavingsReport } from './token-economy';
import { createTokenEconomyDashboard } from './token-economy-dashboard';

function makeRequest(overrides: Partial<SessionRequest> = {}): SessionRequest {
  return {
    requestId: 'req-1',
    timestamp: Date.UTC(2026, 4, 20, 12),
    messageText: 'Package coach extension build workflow with jquery',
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
    totalElapsed: 1200,
    messageLength: 48,
    responseLength: 4,
    userCode: [],
    aiCode: [],
    toolConfirmations: [],
    promptTokens: 1000,
    completionTokens: 200,
    cacheReadTokens: 100,
    cacheWriteTokens: 0,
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
    workspaceName: 'coach',
    location: 'local',
    harness: 'Codex',
    creationDate: Date.UTC(2026, 4, 20, 11),
    lastMessageDate: Date.UTC(2026, 4, 20, 12),
    requestCount: requests.length,
    requests,
    ...overrides,
  };
}

describe('Token Economy dashboard projection', () => {
  it('builds cards, trends, buckets, sinks, opportunities, and confidence labels', () => {
    const sessions = [
      makeSession({
        sessionId: 's1',
        requests: [
          makeRequest({ requestId: 'r1', timestamp: Date.UTC(2026, 4, 20, 10), promptTokens: 1000, completionTokens: 200 }),
          makeRequest({ requestId: 'r2', timestamp: Date.UTC(2026, 4, 21, 10), promptTokens: 2000, completionTokens: 400, skillsUsed: ['build-workflow'] }),
        ],
      }),
      makeSession({
        sessionId: 's2',
        workspaceId: 'ws-2',
        workspaceName: 'other',
        harness: 'Claude Code',
        requests: [
          makeRequest({
            requestId: 'r3',
            timestamp: Date.UTC(2026, 4, 22, 10),
            modelId: 'claude-4-sonnet',
            promptTokens: 3000,
            completionTokens: 600,
            workType: 'bug fix',
          }),
        ],
      }),
    ];
    const ledger = createTokenEconomyLedger({ sessions, fullPromptPersistence: false });
    const report = createTokenEconomySavingsReport({ ledger, sessions, allowPromptTextAnalysis: true });

    const dashboard = createTokenEconomyDashboard(ledger, report, { harness: 'Codex' });

    expect(dashboard.metrics.find(metric => metric.id === 'totalTokens')).toMatchObject({
      value: 3600,
      confidence: 'measured',
    });
    expect(dashboard.trend.map(point => point.label)).toEqual(['2026-05-20', '2026-05-21']);
    expect(dashboard.byModel[0]).toMatchObject({ label: 'gpt-5', totalTokens: 3600 });
    expect(dashboard.byWorkspace[0]).toMatchObject({ label: 'coach', entries: 2 });
    expect(dashboard.topSinks[0]).toMatchObject({ requestId: 'r2', totalTokens: 2400, confidence: 'measured' });
    expect(dashboard.opportunities.map(item => item.id)).toContain('repeatedPromptWaste');
    expect(dashboard.confidenceBreakdown.find(bucket => bucket.confidence === 'measured')).toMatchObject({
      entries: 2,
      totalTokens: 3600,
      pct: 100,
    });
    expect(dashboard.options.harnesses).toEqual(['Claude Code', 'Codex']);
    expect(dashboard.emptyState).toBeNull();
    expect(dashboard.missingState).toBeNull();
  });

  it('surfaces missing-data state without inventing token totals', () => {
    const sessions = [
      makeSession({
        requests: [
          makeRequest({
            promptTokens: null,
            completionTokens: null,
            cacheReadTokens: null,
            cacheWriteTokens: null,
          }),
        ],
      }),
    ];
    const ledger = createTokenEconomyLedger({ sessions, fullPromptPersistence: false });
    const report = createTokenEconomySavingsReport({ ledger, sessions });

    const dashboard = createTokenEconomyDashboard(ledger, report);

    expect(dashboard.metrics.find(metric => metric.id === 'totalTokens')).toMatchObject({
      value: 0,
      confidence: 'unknown',
    });
    expect(dashboard.missingState).toContain('No measured or tokenized token counters');
    expect(dashboard.confidenceBreakdown.find(bucket => bucket.confidence === 'unknown')).toMatchObject({
      entries: 1,
    });
  });
});

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import type { Session, SessionRequest } from './types/session-types';
import {
  createTokenEconomyExportSummary,
  createTokenEconomyLedger,
  estimateTokensFromText,
} from './token-economy';

function makeRequest(overrides: Partial<SessionRequest> = {}): SessionRequest {
  return {
    requestId: 'req-1',
    timestamp: Date.UTC(2026, 4, 20, 12),
    messageText: 'Fix auth bug in /private/repo/src/auth.ts',
    responseText: 'Updated auth validator and tests.',
    isCanceled: false,
    agentName: 'Codex',
    agentMode: 'agent',
    modelId: 'gpt-5.4',
    toolsUsed: [],
    editedFiles: [],
    referencedFiles: [],
    slashCommand: '',
    variableKinds: {},
    customInstructions: [],
    skillsUsed: [],
    firstProgress: 100,
    totalElapsed: 1200,
    messageLength: 39,
    responseLength: 33,
    userCode: [],
    aiCode: [],
    toolConfirmations: [],
    promptTokens: null,
    completionTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    compaction: null,
    todoSnapshot: null,
    workType: 'bug fix',
    ...overrides,
  };
}

function makeSession(overrides: Partial<Session> = {}): Session {
  const requests = overrides.requests ?? [makeRequest()];
  return {
    sessionId: 'sess-1',
    workspaceId: 'workspace-secret',
    workspaceName: 'private-repo',
    location: '/private/repo',
    harness: 'Codex',
    creationDate: Date.UTC(2026, 4, 20, 11),
    lastMessageDate: Date.UTC(2026, 4, 20, 12),
    requestCount: requests.length,
    requests,
    ...overrides,
  };
}

describe('Token Economy ledger', () => {
  it('normalizes log-reported token counters with measured confidence and local pricing', () => {
    const ledger = createTokenEconomyLedger({
      sessions: [
        makeSession({
          requests: [
            makeRequest({
              promptTokens: 1000,
              completionTokens: 200,
              cacheReadTokens: 300,
              cacheWriteTokens: 100,
            }),
          ],
        }),
      ],
      fullPromptPersistence: false,
    });

    expect(ledger.entries).toHaveLength(1);
    expect(ledger.entries[0]).toMatchObject({
      status: 'complete',
      model: 'gpt-5.4',
      day: '2026-05-20',
      inputTokens: { value: 1000, confidence: 'measured', source: 'log-counter' },
      outputTokens: { value: 200, confidence: 'measured', source: 'log-counter' },
      contextTokens: { value: 400, confidence: 'measured' },
      totalTokens: { value: 1200, confidence: 'measured' },
      cost: { usd: 0.004825, confidence: 'measured', source: 'local-pricing' },
    });
    expect(ledger.totals).toMatchObject({
      entries: 1,
      completeEntries: 1,
      inputTokens: 1000,
      outputTokens: 200,
      contextTokens: 400,
      totalTokens: 1200,
      costUsd: 0.004825,
    });
    expect(ledger.pricingAssumptions.modelsWithKnownPricing).toEqual(['gpt-5.4']);
  });

  it('attributes session shutdown model usage across requests by output-token share', () => {
    const first = makeRequest({ requestId: 'req-1', completionTokens: 100 });
    const second = makeRequest({ requestId: 'req-2', completionTokens: 300 });
    const ledger = createTokenEconomyLedger({
      sessions: [
        makeSession({
          harness: 'GitHub Copilot CLI',
          requests: [first, second],
          modelUsage: {
            'gpt-5.4': {
              inputTokens: 4000,
              outputTokens: 1000,
              cacheReadTokens: 400,
              cacheWriteTokens: 0,
            },
          },
        }),
      ],
    });

    expect(ledger.entries.map(entry => ({
      requestId: entry.requestId,
      input: entry.inputTokens.value,
      output: entry.outputTokens.value,
      cacheRead: entry.cacheReadTokens.value,
      total: entry.totalTokens.value,
      source: entry.inputTokens.source,
    }))).toEqual([
      { requestId: 'req-1', input: 1100, output: 250, cacheRead: 100, total: 1350, source: 'session-aggregate' },
      { requestId: 'req-2', input: 3300, output: 750, cacheRead: 300, total: 4050, source: 'session-aggregate' },
    ]);
    expect(ledger.byConfidence.measured.entries).toBe(2);
  });

  it('tokenizes allowed prompt and response text locally when native counters are missing', () => {
    const messageText = 'a'.repeat(40);
    const responseText = 'b'.repeat(17);
    const ledger = createTokenEconomyLedger({
      sessions: [
        makeSession({
          requests: [makeRequest({ messageText, responseText })],
        }),
      ],
      fullPromptPersistence: true,
    });

    expect(estimateTokensFromText(messageText)).toBe(10);
    expect(ledger.entries[0]).toMatchObject({
      status: 'complete',
      inputTokens: { value: 10, confidence: 'tokenized', source: 'local-tokenizer' },
      outputTokens: { value: 5, confidence: 'tokenized', source: 'local-tokenizer' },
      totalTokens: { value: 15, confidence: 'tokenized' },
      cost: { confidence: 'estimated', source: 'local-pricing' },
    });
  });

  it('keeps prompt-derived token metrics unknown when full-prompt persistence is disabled', () => {
    const ledger = createTokenEconomyLedger({
      sessions: [
        makeSession({
          requests: [
            makeRequest({
              messageText: 'x'.repeat(80),
              responseText: 'y'.repeat(80),
              endState: 'no-data',
            }),
          ],
        }),
      ],
      fullPromptPersistence: false,
    });

    expect(ledger.entries[0]).toMatchObject({
      status: 'no-data',
      inputTokens: { value: null, confidence: 'unknown', source: 'not-reported' },
      outputTokens: { value: null, confidence: 'unknown', source: 'not-reported' },
      totalTokens: { value: null, confidence: 'unknown' },
      cost: { usd: null, confidence: 'unknown', source: 'insufficient-token-data' },
    });
    expect(ledger.totals.noDataEntries).toBe(1);
  });

  it('labels unknown model pricing without network lookup', () => {
    const ledger = createTokenEconomyLedger({
      sessions: [
        makeSession({
          requests: [
            makeRequest({
              modelId: 'experimental-local-model',
              promptTokens: 100,
              completionTokens: 50,
            }),
          ],
        }),
      ],
    });

    expect(ledger.entries[0]).toMatchObject({
      model: 'experimental-local-model',
      status: 'complete',
      cost: { usd: null, confidence: 'unknown', source: 'unknown-model' },
    });
    expect(ledger.pricingAssumptions.modelsWithUnknownPricing).toEqual(['experimental-local-model']);
  });

  it('exports aggregate token economy data without raw ids, paths, prompt text, or workspace names', () => {
    const ledger = createTokenEconomyLedger({
      sessions: [
        makeSession({
          sessionId: 'raw-session-id',
          workspaceId: 'raw-workspace-id',
          workspaceName: 'secret-workspace',
          requests: [
            makeRequest({
              requestId: 'raw-request-id',
              messageText: 'Private prompt mentioning /secret/path.ts',
              responseText: 'Private response',
              promptTokens: 100,
              completionTokens: 50,
            }),
          ],
        }),
      ],
      fullPromptPersistence: true,
    });

    const exported = createTokenEconomyExportSummary(ledger);
    const json = JSON.stringify(exported);

    expect(exported).toMatchObject({
      entries: 1,
      totalTokens: 150,
      inputTokens: 100,
      outputTokens: 50,
      byHarness: { Codex: { entries: 1, totalTokens: 150 } },
    });
    expect(json).not.toContain('raw-session-id');
    expect(json).not.toContain('raw-request-id');
    expect(json).not.toContain('raw-workspace-id');
    expect(json).not.toContain('secret-workspace');
    expect(json).not.toContain('Private prompt');
    expect(json).not.toContain('/secret/path.ts');
  });
});

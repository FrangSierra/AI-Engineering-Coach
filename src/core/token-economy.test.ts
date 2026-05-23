/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import type { Session, SessionRequest } from './types/session-types';
import {
  createTokenEconomyExportSummary,
  createTokenEconomyLedger,
  createTokenEconomySavingsReport,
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

describe('Token Economy savings estimators', () => {
  it('computes repeated-prompt waste, retry waste, compression savings, cost savings, calls saved, and headroom with labels', () => {
    const current = makeSession({
      requests: [
        makeRequest({
          requestId: 'r1',
          messageText: 'Fix the auth session expiry bug',
          promptTokens: 100,
          completionTokens: 20,
        }),
        makeRequest({
          requestId: 'r2',
          timestamp: Date.UTC(2026, 4, 20, 13),
          messageText: 'Fix the auth session expiry bug',
          promptTokens: 120,
          completionTokens: 30,
        }),
        makeRequest({
          requestId: 'r3',
          timestamp: Date.UTC(2026, 4, 20, 14),
          messageText: 'Tests failed, retry the auth fix',
          promptTokens: 50,
          completionTokens: 10,
        }),
      ],
    });
    const ledger = createTokenEconomyLedger({ sessions: [current] });

    const report = createTokenEconomySavingsReport({
      ledger,
      sessions: [current],
      allowPromptTextAnalysis: true,
      compressionSamples: [{ id: 'caveman', label: 'caveman prompt', originalTokens: 1000, compressedTokens: 250 }],
    });

    expect(report.estimates.repeatedPromptWaste).toMatchObject({
      value: 120,
      unit: 'tokens',
      confidence: 'estimated',
      formula: 'sum(input tokens for duplicate prompts after first occurrence)',
    });
    expect(report.estimates.retryWaste).toMatchObject({
      value: 60,
      confidence: 'estimated',
    });
    expect(report.estimates.compressionSavings).toMatchObject({
      value: 750,
      confidence: 'measured',
    });
    expect(report.estimates.callsSaved).toMatchObject({
      value: 6.8,
      unit: 'calls',
      confidence: 'estimated',
    });
    expect(report.estimates.costSavings.value).toBe(0.00358);
    expect(report.estimates.contextHeadroom).toMatchObject({
      value: 100,
      confidence: 'estimated',
    });
    expect(report.totals).toMatchObject({
      wasteTokens: 180,
      savingsTokens: 750,
      callsSaved: 6.8,
      wasteScore: 45,
    });
  });

  it('preserves sub-one-percent savings scores instead of rounding real savings to zero', () => {
    const session = makeSession({
      requests: [makeRequest({ requestId: 'bulk', promptTokens: 2_000_000, completionTokens: 0 })],
    });
    const ledger = createTokenEconomyLedger({ sessions: [session] });

    const report = createTokenEconomySavingsReport({
      ledger,
      sessions: [session],
      compressionSamples: [{ id: 'compressed-harness', originalTokens: 2_000, compressedTokens: 1_000 }],
    });

    expect(report.totals.savingsTokens).toBe(1_000);
    expect(report.totals.savingsScore).toBe(0.1);
  });

  it('does not inspect prompt text for repeated-prompt waste unless explicitly allowed', () => {
    const session = makeSession({
      requests: [
        makeRequest({ requestId: 'r1', messageText: 'Repeat this prompt', promptTokens: 100, completionTokens: 10 }),
        makeRequest({ requestId: 'r2', messageText: 'Repeat this prompt', promptTokens: 100, completionTokens: 10 }),
      ],
    });
    const ledger = createTokenEconomyLedger({ sessions: [session] });

    const report = createTokenEconomySavingsReport({ ledger, sessions: [session] });

    expect(report.estimates.repeatedPromptWaste).toMatchObject({
      value: null,
      confidence: 'unknown',
    });
    expect(report.totals.wasteTokens).toBe(0);
  });

  it('estimates skill savings from a comparable baseline and reports missing baseline as unknown', () => {
    const baseline = makeSession({
      sessionId: 'baseline',
      requests: [
        makeRequest({ requestId: 'b1', promptTokens: 400, completionTokens: 40 }),
        makeRequest({ requestId: 'b2', promptTokens: 400, completionTokens: 40 }),
      ],
    });
    const current = makeSession({
      requests: [
        makeRequest({ requestId: 's1', promptTokens: 100, completionTokens: 40, skillsUsed: ['token-economy'] }),
        makeRequest({ requestId: 's2', promptTokens: 100, completionTokens: 40, skillsUsed: ['token-economy'] }),
      ],
    });
    const currentLedger = createTokenEconomyLedger({ sessions: [current] });
    const baselineLedger = createTokenEconomyLedger({ sessions: [baseline] });

    const report = createTokenEconomySavingsReport({
      ledger: currentLedger,
      sessions: [current],
      baseline: { ledger: baselineLedger, sessions: [baseline], label: 'previous period' },
    });

    expect(report.estimates.skillSavings).toMatchObject({
      value: 600,
      confidence: 'estimated',
      formula: 'max(0, baseline avg input - skilled avg input) * skilled request count',
    });

    const missingBaseline = createTokenEconomySavingsReport({
      ledger: currentLedger,
      sessions: [current],
    });
    expect(missingBaseline.estimates.skillSavings).toMatchObject({
      value: null,
      confidence: 'unknown',
    });
  });

  it('correlates hardening ROI from before/after waste without claiming causality', () => {
    const baseline = makeSession({
      sessionId: 'baseline',
      requests: [
        makeRequest({ requestId: 'b1', messageText: 'Fix flaky checkout test', promptTokens: 100, completionTokens: 50 }),
        makeRequest({ requestId: 'b2', messageText: 'Fix flaky checkout test', promptTokens: 100, completionTokens: 50 }),
        makeRequest({ requestId: 'b3', messageText: 'Tests failed, retry checkout fix', promptTokens: 80, completionTokens: 20, isCanceled: true }),
      ],
    });
    const current = makeSession({
      requests: [
        makeRequest({ requestId: 'c1', messageText: 'Fix checkout test using harness notes', promptTokens: 60, completionTokens: 40 }),
        makeRequest({ requestId: 'c2', messageText: 'Add regression coverage', promptTokens: 50, completionTokens: 30 }),
      ],
    });

    const report = createTokenEconomySavingsReport({
      ledger: createTokenEconomyLedger({ sessions: [current] }),
      sessions: [current],
      baseline: {
        ledger: createTokenEconomyLedger({ sessions: [baseline] }),
        sessions: [baseline],
        label: 'pre-hardening',
      },
      allowPromptTextAnalysis: true,
    });

    expect(report.estimates.hardeningSavings).toMatchObject({
      value: 133,
      confidence: 'correlated',
    });
    expect(report.estimates.hardeningSavings.basis).toContain('does not prove causality');
    expect(report.comparison).toMatchObject({
      baselineRequestCount: 3,
      currentRequestCount: 2,
      baselineWastePerRequest: 66.7,
      currentWastePerRequest: 0,
    });
  });
});

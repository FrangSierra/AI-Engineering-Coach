/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import { createCorePublicApi } from './public-api';
import type { Session, SessionRequest } from './types';

const VALID_RULE_MARKDOWN = `---
id: api-rule
name: API Rule
group: prompt-quality
severity: medium
scope: requests
version: 1
tags: [custom]
thresholds:
  maxRatio: 0.3
  minSample: 5
---

# Description
Detect API usage.

# Filter
messageLength > 0

# Trigger
ratio > {{thresholds.maxRatio}} AND count > {{thresholds.minSample}}

# When Triggered
{{count}} of {{total}} items match.

# How to Improve
Write better prompts.

# Examples
"{{messageText | truncate:80}}"

# Test Cases
- input: { "messageLength": 10 }
  expect: flagged
- input: { "messageLength": 0 }
  expect: clean`;

function makeRequest(overrides: Partial<SessionRequest> = {}): SessionRequest {
  return {
    requestId: 'req-1',
    timestamp: Date.now(),
    messageText: 'Hello',
    responseText: 'Hi there',
    isCanceled: false,
    agentName: 'Copilot',
    agentMode: 'chat',
    modelId: 'gpt-4.1',
    toolsUsed: [],
    editedFiles: [],
    referencedFiles: [],
    slashCommand: '',
    variableKinds: {},
    customInstructions: [],
    skillsUsed: [],
    firstProgress: 100,
    totalElapsed: 500,
    messageLength: 5,
    responseLength: 8,
    userCode: [],
    aiCode: [{ language: 'typescript', loc: 10 }],
    toolConfirmations: [],
    promptTokens: null,
    completionTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    compaction: null,
    todoSnapshot: null,
    workType: 'other',
    ...overrides,
  };
}

function makeSession(overrides: Partial<Session> = {}): Session {
  const now = Date.now();
  const base = {
    sessionId: 'sess-1',
    workspaceId: 'ws-1',
    workspaceName: 'demo-project',
    location: 'panel',
    harness: 'Local Agent',
    creationDate: now - 3600000,
    lastMessageDate: now,
    requestCount: 1,
    requests: [makeRequest()],
    ...overrides,
  };
  base.requestCount = base.requests.length;
  return base;
}

describe('createCorePublicApi', () => {
  it('exposes parser entry points for adapters', () => {
    const api = createCorePublicApi();

    expect(typeof api.parser.findLogsDirs).toBe('function');
    expect(typeof api.parser.parseAllLogs).toBe('function');
    expect(typeof api.parser.parseAllLogsAsyncDetailed).toBe('function');
    expect(typeof api.parser.clearCache).toBe('function');
  });

  it('creates analyzer instances from parsed results', () => {
    const api = createCorePublicApi();
    const analyzer = api.analyzer.create({
      sessions: [
        makeSession({ sessionId: 's1', requests: [makeRequest(), makeRequest()] }),
        makeSession({ sessionId: 's2', workspaceId: 'ws-2', workspaceName: 'other-project' }),
      ],
      editLocIndex: new Map(),
      workspaces: new Map(),
    });

    const stats = analyzer.getStats();
    expect(stats.totalSessions).toBe(2);
    expect(stats.totalWorkspaces).toBe(2);
    expect(stats.totalRequests).toBe(3);
  });

  it('uses injected natural-language rule compiler for adapter-owned LLM access', async () => {
    const api = createCorePublicApi({
      nlRuleCompiler: async () => VALID_RULE_MARKDOWN,
    });

    const result = await api.rules.compileNaturalLanguageRule('Compile from adapter');

    expect(result.usedLlm).toBe(true);
    expect(result.rule?.id).toBe('api-rule');
    expect(api.rules.engine.getRule).toBeTypeOf('function');
  });
});

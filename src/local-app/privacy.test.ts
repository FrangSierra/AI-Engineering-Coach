/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Session, SessionRequest } from '../core/types';
import {
  createPrivacyInventory,
  createRedactedExport,
  readPrivacySettings,
  writePrivacySettings,
} from './privacy';

function makeRequest(overrides: Partial<SessionRequest> = {}): SessionRequest {
  return {
    requestId: 'req-1',
    timestamp: Date.UTC(2026, 0, 2, 10),
    messageText: 'Fix bug in /Users/durdin/private-repo/src/auth.ts',
    responseText: 'Edited /Users/durdin/private-repo/src/auth.ts',
    isCanceled: false,
    agentName: 'Codex',
    agentMode: 'agent',
    modelId: 'gpt-5',
    toolsUsed: ['read_file'],
    editedFiles: ['/Users/durdin/private-repo/src/auth.ts'],
    referencedFiles: ['/Users/durdin/private-repo/src/config.ts'],
    slashCommand: '',
    variableKinds: {},
    customInstructions: ['Private repo rules'],
    skillsUsed: [],
    firstProgress: 100,
    totalElapsed: 500,
    messageLength: 47,
    responseLength: 44,
    userCode: [{ language: 'typescript', loc: 4 }],
    aiCode: [{ language: 'typescript', loc: 8 }],
    toolConfirmations: [{ toolId: 'shell', confirmationType: 1, isTerminal: true, commandLine: 'cat /secret' }],
    promptTokens: 1000,
    completionTokens: 200,
    cacheReadTokens: 300,
    cacheWriteTokens: null,
    compaction: null,
    todoSnapshot: [{ id: 1, title: 'Private task', status: 'completed' }],
    workType: 'bug fix',
    ...overrides,
  };
}

function makeSession(overrides: Partial<Session> = {}): Session {
  const requests = overrides.requests ?? [makeRequest()];
  return {
    sessionId: 'sess-1',
    workspaceId: 'private-workspace-id',
    workspaceName: 'secret-repo',
    location: '/Users/durdin/private-repo',
    harness: 'Codex',
    creationDate: Date.UTC(2026, 0, 2, 9),
    lastMessageDate: Date.UTC(2026, 0, 2, 10),
    requestCount: requests.length,
    requests,
    ...overrides,
  };
}

describe('privacy settings', () => {
  it('sanitizes and persists full prompt persistence setting', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'coach-privacy-settings-'));
    const settingsFile = join(tempDir, 'settings.json');

    try {
      expect(readPrivacySettings(settingsFile)).toEqual({ fullPromptPersistence: false });
      expect(writePrivacySettings({ fullPromptPersistence: true, ignored: true }, settingsFile)).toEqual({
        fullPromptPersistence: true,
      });
      expect(JSON.parse(readFileSync(settingsFile, 'utf-8'))).toEqual({ fullPromptPersistence: true });
      expect(writePrivacySettings({ fullPromptPersistence: 'yes' }, settingsFile)).toEqual({
        fullPromptPersistence: false,
      });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe('privacy inventory', () => {
  it('lists offline read and write locations without scanning network providers', () => {
    const inventory = createPrivacyInventory({
      logsDirs: ['/logs/codex', '/logs/claude'],
      viewStateFile: '/app/view-state.json',
      settingsFile: '/app/settings.json',
      cachePaths: {
        rootDir: '/app',
        cacheFile: '/app/parsed.json',
        cacheMeta: '/app/meta.json',
        sidebarStatsFile: '/app/sidebar-stats.json',
      },
      settings: { fullPromptPersistence: false },
    });

    expect(inventory.offlineMode).toBe(true);
    expect(inventory.network).toEqual({ default: 'disabled', mvpUploads: 'none' });
    expect(inventory.readLocations).toEqual(['/logs/codex', '/logs/claude']);
    expect(inventory.writeLocations).toMatchObject({
      parsedCache: '/app/parsed.json',
      viewState: '/app/view-state.json',
      settings: '/app/settings.json',
    });
    expect(inventory.controls).toEqual({
      clearCache: true,
      redactedExport: true,
      fullPromptPersistence: false,
    });
  });
});

describe('redacted privacy export', () => {
  it('aliases raw identifiers and removes sensitive text, paths, timestamps, and code carriers', () => {
    const screenshotRequest = {
      ...makeRequest({ requestId: 'req-2' }),
      screenshots: ['data:image/png;base64,private-screenshot'],
    } as SessionRequest;
    const exported = createRedactedExport({
      sessions: [
        makeSession(),
        makeSession({
          sessionId: 'sess-2',
          requests: [screenshotRequest],
        }),
      ],
      settings: { fullPromptPersistence: false },
      exportedAt: '2026-05-21T12:00:00.000Z',
    });
    const json = JSON.stringify(exported);

    expect(exported.totals).toEqual({
      sessions: 2,
      requests: 2,
      workspaces: 1,
      harnesses: ['Codex'],
    });
    expect(exported.sessions[0]).toMatchObject({
      sessionId: 'session-1',
      workspaceId: 'workspace-1',
      workspaceName: '[redacted]',
      location: '[redacted]',
      creationDate: null,
      lastMessageDate: null,
    });
    expect(exported.sessions[1]).toMatchObject({
      sessionId: 'session-2',
      workspaceId: 'workspace-1',
    });
    expect(exported.tokenEconomy).toMatchObject({
      entries: 2,
      totalTokens: 2400,
      inputTokens: 2000,
      outputTokens: 400,
      byHarness: { Codex: { entries: 2, totalTokens: 2400 } },
      savings: {
        wasteTokens: 0,
        savingsTokens: 0,
        costSavingsUsd: null,
        callsSaved: 0,
        wasteScore: 100,
        savingsScore: 0,
        confidence: 'estimated',
      },
    });
    expect(exported.sessions[0].requests[0]).toMatchObject({
      requestId: 'request-1',
      timestamp: null,
      messageText: '[redacted]',
      responseText: '[redacted]',
      editedFiles: [],
      referencedFiles: [],
      customInstructions: [],
      toolConfirmations: [],
      todoSnapshot: null,
      userCode: [],
      aiCode: [],
    });
    expect(exported.sessions[1].requests[0].requestId).toBe('request-2');
    expect(json).not.toContain('sess-1');
    expect(json).not.toContain('sess-2');
    expect(json).not.toContain('req-1');
    expect(json).not.toContain('req-2');
    expect(json).not.toContain('private-workspace-id');
    expect(json).not.toContain('private-repo');
    expect(json).not.toContain('secret-repo');
    expect(json).not.toContain('Fix bug');
    expect(json).not.toContain('Edited');
    expect(json).not.toContain('Private repo rules');
    expect(json).not.toContain('/secret');
    expect(json).not.toContain('private-screenshot');
    expect(json).not.toContain(String(Date.UTC(2026, 0, 2, 10)));
  });
});

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { getLocalAppCachePaths, getLocalAppDataDir, type LocalAppCachePaths } from '../core/cache';
import type { Session, SessionRequest } from '../core/types';

export interface PrivacySettings {
  fullPromptPersistence: boolean;
}

export interface PrivacyInventory {
  offlineMode: true;
  network: {
    default: 'disabled';
    mvpUploads: 'none';
  };
  readLocations: string[];
  writeLocations: {
    appDataDir: string;
    parsedCache: string;
    cacheMeta: string;
    sidebarStats: string;
    viewState: string;
    settings: string;
  };
  controls: {
    clearCache: true;
    redactedExport: true;
    fullPromptPersistence: boolean;
  };
  forbiddenUploads: string[];
}

export interface RedactedExport {
  exportedAt: string;
  offlineMode: true;
  totals: {
    sessions: number;
    requests: number;
    workspaces: number;
    harnesses: string[];
  };
  settings: PrivacySettings;
  sessions: RedactedSession[];
}

export interface RedactedSession {
  sessionId: string;
  workspaceId: string;
  workspaceName: string;
  location: string;
  harness: string;
  creationDate: number | null;
  lastMessageDate: number | null;
  requestCount: number;
  requests: RedactedRequest[];
}

export type RedactedRequest = Omit<
  SessionRequest,
  'timestamp' | 'messageText' | 'responseText' | 'editedFiles' | 'referencedFiles' | 'customInstructions' | 'toolConfirmations' | 'todoSnapshot' | 'userCode' | 'aiCode'
> & {
  timestamp: null;
  messageText: '[redacted]';
  responseText: '[redacted]';
  editedFiles: string[];
  referencedFiles: string[];
  customInstructions: string[];
  toolConfirmations: [];
  todoSnapshot: null;
  userCode: [];
  aiCode: [];
};

export function getPrivacySettingsFilePath(): string {
  return join(getLocalAppDataDir(), 'settings.json');
}

export function defaultPrivacySettings(): PrivacySettings {
  return { fullPromptPersistence: false };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizePrivacySettings(value: unknown): PrivacySettings {
  const defaults = defaultPrivacySettings();
  if (!isRecord(value)) return defaults;
  return {
    fullPromptPersistence: typeof value.fullPromptPersistence === 'boolean'
      ? value.fullPromptPersistence
      : defaults.fullPromptPersistence,
  };
}

export function readPrivacySettings(filePath = getPrivacySettingsFilePath()): PrivacySettings {
  if (!existsSync(filePath)) return defaultPrivacySettings();
  try {
    return sanitizePrivacySettings(JSON.parse(readFileSync(filePath, 'utf-8')) as unknown);
  } catch {
    return defaultPrivacySettings();
  }
}

export function writePrivacySettings(settings: unknown, filePath = getPrivacySettingsFilePath()): PrivacySettings {
  const sanitized = sanitizePrivacySettings(settings);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(sanitized), 'utf-8');
  return sanitized;
}

export function createPrivacyInventory(options: {
  logsDirs: string[];
  viewStateFile: string;
  settingsFile: string;
  cachePaths?: LocalAppCachePaths;
  settings?: PrivacySettings;
}): PrivacyInventory {
  const cachePaths = options.cachePaths ?? getLocalAppCachePaths();
  const settings = options.settings ?? readPrivacySettings(options.settingsFile);
  return {
    offlineMode: true,
    network: {
      default: 'disabled',
      mvpUploads: 'none',
    },
    readLocations: [...options.logsDirs],
    writeLocations: {
      appDataDir: cachePaths.rootDir,
      parsedCache: cachePaths.cacheFile,
      cacheMeta: cachePaths.cacheMeta,
      sidebarStats: cachePaths.sidebarStatsFile,
      viewState: options.viewStateFile,
      settings: options.settingsFile,
    },
    controls: {
      clearCache: true,
      redactedExport: true,
      fullPromptPersistence: settings.fullPromptPersistence,
    },
    forbiddenUploads: [
      'prompt text',
      'response text',
      'file paths',
      'repo names',
      'workspace names',
      'screenshots',
      'exact timestamps',
      'raw session records',
      'auth tokens',
      'environment variables',
    ],
  };
}

function redactRequest(request: SessionRequest): RedactedRequest {
  return {
    requestId: request.requestId,
    timestamp: null,
    messageText: '[redacted]',
    responseText: '[redacted]',
    isCanceled: request.isCanceled,
    agentName: request.agentName,
    agentMode: request.agentMode,
    modelId: request.modelId,
    toolsUsed: [...request.toolsUsed],
    editedFiles: [],
    referencedFiles: [],
    slashCommand: request.slashCommand,
    variableKinds: { ...request.variableKinds },
    customInstructions: [],
    skillsUsed: [...request.skillsUsed],
    firstProgress: request.firstProgress,
    totalElapsed: request.totalElapsed,
    messageLength: request.messageLength,
    responseLength: request.responseLength,
    toolConfirmations: [],
    promptTokens: request.promptTokens,
    completionTokens: request.completionTokens,
    cacheReadTokens: request.cacheReadTokens,
    cacheWriteTokens: request.cacheWriteTokens,
    compaction: request.compaction,
    todoSnapshot: null,
    workType: request.workType,
    reasoningEffort: request.reasoningEffort,
    endState: request.endState,
    userCode: [],
    aiCode: [],
  };
}

export function createRedactedExport(options: {
  sessions: Session[];
  settings?: PrivacySettings;
  exportedAt?: string;
}): RedactedExport {
  const harnesses = [...new Set(options.sessions.map(session => session.harness))].sort();
  const workspaces = new Set(options.sessions.map(session => session.workspaceId));
  return {
    exportedAt: options.exportedAt ?? new Date().toISOString(),
    offlineMode: true,
    totals: {
      sessions: options.sessions.length,
      requests: options.sessions.reduce((sum, session) => sum + session.requests.length, 0),
      workspaces: workspaces.size,
      harnesses,
    },
    settings: options.settings ?? defaultPrivacySettings(),
    sessions: options.sessions.map((session, index) => ({
      sessionId: session.sessionId,
      workspaceId: `workspace-${index + 1}`,
      workspaceName: '[redacted]',
      location: '[redacted]',
      harness: session.harness,
      creationDate: null,
      lastMessageDate: null,
      requestCount: session.requestCount,
      requests: session.requests.map(redactRequest),
    })),
  };
}

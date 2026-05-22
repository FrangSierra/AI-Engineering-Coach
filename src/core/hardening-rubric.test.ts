/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { buildHarnessHardeningData } from './hardening-rubric';
import { createToolProfileState } from './tool-profile';
import type { ConfigFileInfo, WorkspaceConfigHealth } from './types';

function makeFile(overrides: Partial<ConfigFileInfo>): ConfigFileInfo {
  return {
    relativePath: 'AGENTS.md',
    kind: 'instruction',
    lines: 20,
    chars: 500,
    isMarkdown: true,
    markdownIssues: [],
    sizeVerdict: 'compact',
    lastModified: Date.now(),
    ...overrides,
  };
}

function makeWorkspace(overrides: Partial<WorkspaceConfigHealth> = {}): WorkspaceConfigHealth {
  const files = overrides.configFiles ?? [makeFile({ relativePath: 'AGENTS.md', kind: 'instruction' })];
  return {
    workspaceId: 'ws-1',
    workspaceName: 'App',
    rootPath: '/repo',
    harness: 'Codex',
    toolProfile: 'codex',
    activeToolProfiles: ['codex'],
    configFiles: files,
    hasInstructions: files.some(file => file.kind === 'instruction' || file.kind === 'claude-md'),
    hasPrompts: files.some(file => file.kind === 'prompt'),
    hasAgents: files.some(file => file.kind === 'agent'),
    hasSkills: files.some(file => file.kind === 'skill'),
    hasHooks: false,
    progressiveDisclosureScore: 50,
    instructionQualityScore: 90,
    hookCoverage: null,
    suggestions: [],
    sessionCount: 1,
    requestCount: 100,
    lastActivity: Date.now(),
    staleContext: false,
    staleDays: null,
    ...overrides,
  };
}

function fileExists(paths: string[]): (filePath: string) => boolean {
  const normalized = new Set(paths.map(filePath => path.normalize(filePath)));
  return filePath => normalized.has(path.normalize(filePath));
}

describe('buildHarnessHardeningData', () => {
  it('scores rubric dimensions with evidence and next action', () => {
    const rootFiles = [
      '/repo/AGENTS.md',
      '/repo/docs/PRODUCT.md',
      '/repo/docs/ARCHITECTURE.md',
      '/repo/docs/PRIVACY_MODEL.md',
      '/repo/feature_list.json',
      '/repo/progress.md',
      '/repo/session-handoff.md',
      '/repo/scripts/init.sh',
      '/repo/package.json',
      '/repo/tests/e2e-local/local-app.spec.ts',
      '/repo/src/local-app/server.ts',
      '/repo/playwright.local-app.config.ts',
      '/repo/src/core/rules/no-plan-mode.md',
    ];
    const workspace = makeWorkspace({
      configFiles: [
        makeFile({ relativePath: 'AGENTS.md', kind: 'instruction' }),
        makeFile({ relativePath: 'prompts/review.prompt.md', kind: 'prompt' }),
        makeFile({ relativePath: '.agents/skills/review/SKILL.md', kind: 'skill' }),
      ],
      hasPrompts: true,
      hasSkills: true,
      progressiveDisclosureScore: 100,
    });

    const result = buildHarnessHardeningData(
      [workspace],
      createToolProfileState('codex', ['codex'], ['Codex']),
      fileExists(rootFiles),
    );

    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.dimensions).toHaveLength(11);
    expect(result.dimensions.find(d => d.id === 'instructions')).toMatchObject({
      status: 'scored',
      score: 100,
      evidence: ['App: AGENTS.md'],
    });
    expect(result.dimensions.find(d => d.id === 'repository-system-of-record')?.evidence).toContain('repo: docs/PRODUCT.md');
    expect(result.nextAction).toBe(result.dimensions.find(d => d.score < 100)?.nextAction);
  });

  it('marks Claude hook checks not applicable for Codex profile', () => {
    const result = buildHarnessHardeningData(
      [makeWorkspace()],
      createToolProfileState('codex', ['codex'], ['Codex']),
      fileExists(['/repo/AGENTS.md']),
    );

    const safety = result.dimensions.find(d => d.id === 'tool-safety');
    expect(safety?.notApplicable).toContain('Claude hooks not applicable for active tool profile');
    expect(safety?.missing.some(item => item.includes('Claude'))).toBe(false);
  });

  it('scores Copilot and OpenCode profiles without requiring another tool entry point', () => {
    const cases = [
      {
        profile: 'copilot' as const,
        harness: 'VS Code',
        file: makeFile({ relativePath: '.github/copilot-instructions.md', kind: 'instruction' }),
        expectedEvidence: 'App: .github/copilot-instructions.md',
      },
      {
        profile: 'opencode' as const,
        harness: 'OpenCode',
        file: makeFile({ relativePath: 'AGENTS.md', kind: 'instruction' }),
        expectedEvidence: 'App: AGENTS.md',
      },
    ];

    for (const item of cases) {
      const result = buildHarnessHardeningData(
        [makeWorkspace({
          harness: item.harness,
          toolProfile: item.profile,
          activeToolProfiles: [item.profile],
          configFiles: [item.file],
        })],
        createToolProfileState(item.profile, [item.profile], [item.harness]),
        fileExists(['/repo/AGENTS.md', '/repo/.github/copilot-instructions.md']),
      );
      const instructions = result.dimensions.find(d => d.id === 'instructions');
      const safety = result.dimensions.find(d => d.id === 'tool-safety');

      expect(instructions?.score).toBe(100);
      expect(instructions?.evidence).toContain(item.expectedEvidence);
      expect(safety?.notApplicable).toContain('Claude hooks not applicable for active tool profile');
      expect(safety?.missing.some(missing => missing.includes('CLAUDE') || missing.includes('Claude'))).toBe(false);
    }
  });

  it('requires Claude hooks only when Claude profile applies', () => {
    const claudeWorkspace = makeWorkspace({
      harness: 'Claude Code',
      toolProfile: 'claude',
      activeToolProfiles: ['claude'],
      configFiles: [makeFile({ relativePath: 'CLAUDE.md', kind: 'claude-md' })],
      hasHooks: false,
      hookCoverage: null,
    });

    const missingHooks = buildHarnessHardeningData(
      [claudeWorkspace],
      createToolProfileState('claude', ['claude'], ['Claude Code']),
      fileExists(['/repo/CLAUDE.md']),
    ).dimensions.find(d => d.id === 'tool-safety');

    const withHooks = buildHarnessHardeningData(
      [makeWorkspace({
        ...claudeWorkspace,
        hasHooks: true,
        hookCoverage: {
          hasPreToolUse: true,
          hasPostToolUse: true,
          hasSessionStart: true,
          hasPermissionRequest: false,
          totalHooks: 3,
          hookEvents: ['PreToolUse', 'PostToolUse', 'SessionStart'],
        },
      })],
      createToolProfileState('claude', ['claude'], ['Claude Code']),
      fileExists(['/repo/CLAUDE.md']),
    ).dimensions.find(d => d.id === 'tool-safety');

    expect(missingHooks?.score).toBe(0);
    expect(missingHooks?.missing).toContain('App: missing Claude PreToolUse/PostToolUse safety hooks');
    expect(withHooks?.score).toBe(100);
    expect(withHooks?.evidence).toContain('App: Claude hooks configured');
  });

  it('combines mixed profiles without penalizing each workspace for another tool files', () => {
    const codexWorkspace = makeWorkspace({
      workspaceName: 'CodexApp',
      rootPath: '/codex',
      activeToolProfiles: ['codex'],
    });
    const claudeWorkspace = makeWorkspace({
      workspaceName: 'ClaudeApp',
      rootPath: '/claude',
      harness: 'Claude Code',
      toolProfile: 'claude',
      activeToolProfiles: ['claude'],
      configFiles: [makeFile({ relativePath: 'CLAUDE.md', kind: 'claude-md' })],
      hasHooks: true,
      hookCoverage: {
        hasPreToolUse: true,
        hasPostToolUse: true,
        hasSessionStart: false,
        hasPermissionRequest: false,
        totalHooks: 2,
        hookEvents: ['PreToolUse', 'PostToolUse'],
      },
    });

    const result = buildHarnessHardeningData(
      [codexWorkspace, claudeWorkspace],
      createToolProfileState('mixed', ['codex', 'claude'], ['Codex', 'Claude Code']),
      fileExists(['/codex/AGENTS.md', '/claude/CLAUDE.md']),
    );

    const safety = result.dimensions.find(d => d.id === 'tool-safety');
    expect(safety?.score).toBeGreaterThanOrEqual(90);
    expect(safety?.notApplicable).toEqual(expect.arrayContaining([
      'ClaudeApp: codex guardrails not applicable',
      'CodexApp: Claude hooks not applicable',
    ]));
    expect(safety?.missing.some(item => item.includes('Copilot'))).toBe(false);
  });
});

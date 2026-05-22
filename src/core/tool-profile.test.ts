/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import type { ConfigFileInfo } from './types';
import {
  buildToolProfileState,
  filterConfigFilesForToolProfiles,
  getToolProfileRecommendation,
  hasInstructionFilesForToolProfiles,
} from './tool-profile';

function file(relativePath: string, kind: ConfigFileInfo['kind']): ConfigFileInfo {
  return {
    relativePath,
    kind,
    lines: 10,
    chars: 100,
    isMarkdown: true,
    markdownIssues: [],
    sizeVerdict: 'compact',
    lastModified: null,
  };
}

describe('tool-profile helpers', () => {
  it('infers Codex profile from Codex harnesses', () => {
    const state = buildToolProfileState(undefined, ['Codex']);
    expect(state.effective).toBe('codex');
    expect(state.source).toBe('inferred');
    expect(state.activeProfiles).toEqual(['codex']);
  });

  it('infers mixed profile from multiple harness families', () => {
    const state = buildToolProfileState(undefined, ['Codex', 'Claude Code']);
    expect(state.effective).toBe('mixed');
    expect(state.activeProfiles).toEqual(['codex', 'claude']);
  });

  it('filters out Claude and Copilot files for Codex scoring', () => {
    const files = [
      file('AGENTS.md', 'instruction'),
      file('CLAUDE.md', 'claude-md'),
      file('.github/copilot-instructions.md', 'instruction'),
    ];
    expect(filterConfigFilesForToolProfiles(files, ['codex']).map(entry => entry.relativePath)).toEqual(['AGENTS.md']);
  });

  it('keeps relevant files for mixed Copilot and Codex scoring without double-counting', () => {
    const files = [
      file('AGENTS.md', 'instruction'),
      file('.github/copilot-instructions.md', 'instruction'),
      file('CLAUDE.md', 'claude-md'),
    ];
    expect(filterConfigFilesForToolProfiles(files, ['codex', 'copilot']).map(entry => entry.relativePath)).toEqual([
      'AGENTS.md',
      '.github/copilot-instructions.md',
    ]);
  });

  it('treats AGENTS.md as sufficient instruction entry for Codex', () => {
    expect(hasInstructionFilesForToolProfiles([file('AGENTS.md', 'instruction')], ['codex'])).toBe(true);
    expect(hasInstructionFilesForToolProfiles([file('AGENTS.md', 'instruction')], ['copilot'])).toBe(true);
  });

  it('returns profile-specific setup recommendation text', () => {
    expect(getToolProfileRecommendation(buildToolProfileState('copilot', ['Codex']))).toContain('.github/copilot-instructions.md');
    expect(getToolProfileRecommendation(buildToolProfileState(undefined, ['Codex']))).toContain('AGENTS.md');
  });
});

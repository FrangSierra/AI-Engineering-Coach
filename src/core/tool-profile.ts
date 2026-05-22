/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ConfigFileInfo, ConcreteToolProfile, ToolProfile, ToolProfileState } from './types';

export const CONCRETE_TOOL_PROFILES: ConcreteToolProfile[] = ['codex', 'claude', 'copilot', 'opencode'];

export const TOOL_PROFILE_LABELS: Record<ToolProfile, string> = {
  codex: 'Codex',
  claude: 'Claude Code',
  copilot: 'GitHub Copilot',
  opencode: 'OpenCode',
  mixed: 'Mixed',
};

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function isToolNeutralFile(relativePath: string): boolean {
  return relativePath === 'AGENTS.md'
    || relativePath === 'AGENTS.override.md'
    || relativePath.startsWith('prompts/')
    || relativePath.startsWith('agents/')
    || relativePath.startsWith('.agents/skills/');
}

function isClaudeFile(relativePath: string): boolean {
  return relativePath === 'CLAUDE.md'
    || relativePath === 'CLAUDE.local.md'
    || relativePath === '.claude/settings.json'
    || relativePath === '.claude/settings.local.json'
    || relativePath.startsWith('.claude/skills/')
    || relativePath.startsWith('.claude/agents/');
}

function isCopilotFile(relativePath: string): boolean {
  return relativePath === '.github/copilot-instructions.md'
    || relativePath.startsWith('.github/instructions/')
    || relativePath.startsWith('.github/prompts/')
    || relativePath.startsWith('.github/agents/')
    || relativePath.startsWith('.github/skills/');
}

function profileAppliesToFile(relativePath: string, profile: ConcreteToolProfile): boolean {
  if (isToolNeutralFile(relativePath)) return true;
  if (profile === 'claude') return isClaudeFile(relativePath);
  if (profile === 'copilot') return isCopilotFile(relativePath);
  return false;
}

function profileHasToolSpecificInstruction(files: ConfigFileInfo[], profile: ConcreteToolProfile): boolean {
  if (profile === 'claude') {
    return files.some(file => file.relativePath === 'CLAUDE.md' || file.relativePath === 'CLAUDE.local.md');
  }
  if (profile === 'copilot') {
    return files.some(file =>
      file.relativePath === '.github/copilot-instructions.md'
      || file.relativePath.startsWith('.github/instructions/'),
    );
  }
  return files.some(file => file.relativePath === 'AGENTS.md' || file.relativePath === 'AGENTS.override.md');
}

export function getToolProfileLabel(profile: ToolProfile): string {
  return TOOL_PROFILE_LABELS[profile];
}

export function getToolProfileFromActiveProfiles(activeProfiles: ConcreteToolProfile[]): ToolProfile {
  return activeProfiles.length === 1 ? activeProfiles[0] : 'mixed';
}

export function harnessToToolProfile(harness: string): ConcreteToolProfile | null {
  if (/codex/i.test(harness)) return 'codex';
  if (/claude/i.test(harness)) return 'claude';
  if (/opencode/i.test(harness)) return 'opencode';
  if (/copilot/i.test(harness) || /vs code/i.test(harness) || /local agent/i.test(harness) || /xcode/i.test(harness)) {
    return 'copilot';
  }
  return null;
}

export function inferActiveToolProfiles(harnesses: string[]): ConcreteToolProfile[] {
  return unique(harnesses.map(harnessToToolProfile).filter((profile): profile is ConcreteToolProfile => profile !== null));
}

export function createToolProfileState(
  selected: ToolProfile | undefined,
  inferredActiveProfiles: ConcreteToolProfile[],
  inferredHarnesses: string[] = [],
): ToolProfileState {
  const selectedValue = selected ?? null;
  const inferred = getToolProfileFromActiveProfiles(inferredActiveProfiles);
  let activeProfiles = inferredActiveProfiles;

  if (selectedValue === 'mixed') {
    activeProfiles = inferredActiveProfiles.length >= 2 ? inferredActiveProfiles : [...CONCRETE_TOOL_PROFILES];
  } else if (selectedValue) {
    activeProfiles = [selectedValue];
  }

  return {
    selected: selectedValue,
    inferred,
    effective: selectedValue ?? inferred,
    source: selectedValue ? 'selected' : 'inferred',
    activeProfiles,
    inferredHarnesses: unique(inferredHarnesses),
  };
}

export function buildToolProfileState(selected: ToolProfile | undefined, harnesses: string[]): ToolProfileState {
  return createToolProfileState(selected, inferActiveToolProfiles(harnesses), harnesses);
}

export function filterConfigFilesForToolProfiles(
  files: ConfigFileInfo[],
  activeProfiles: ConcreteToolProfile[],
): ConfigFileInfo[] {
  if (activeProfiles.length === 0) return files.filter(file => isToolNeutralFile(file.relativePath));
  return files.filter(file => activeProfiles.some(profile => profileAppliesToFile(file.relativePath, profile)));
}

export function hasInstructionFilesForToolProfiles(
  files: ConfigFileInfo[],
  activeProfiles: ConcreteToolProfile[],
): boolean {
  if (files.some(file => file.relativePath === 'AGENTS.md' || file.relativePath === 'AGENTS.override.md')) {
    return true;
  }
  return activeProfiles.some(profile => profileHasToolSpecificInstruction(files, profile));
}

export function getToolProfileRecommendation(state: ToolProfileState): string {
  const active = state.activeProfiles;
  if (active.length === 1) {
    switch (active[0]) {
      case 'codex':
        return 'Prefer `AGENTS.md`, repo docs, verification commands, and checked-in state files.';
      case 'claude':
        return 'Prefer `CLAUDE.md`, `.claude/settings.json`, hooks, Claude agents, and Claude skills.';
      case 'copilot':
        return 'Prefer `.github/copilot-instructions.md`, `.github/instructions/*.instructions.md`, `.github/prompts/*.prompt.md`, and `.github/agents/`.';
      case 'opencode':
        return 'Prefer `AGENTS.md`, tool-neutral docs, prompts, skills, and checked-in state files.';
    }
  }
  return 'Mixed profile: keep shared `AGENTS.md`, then add tool-specific entry points only for tools you actively use.';
}

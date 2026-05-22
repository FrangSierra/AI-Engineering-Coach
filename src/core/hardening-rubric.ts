/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/* Harness hardening rubric derived from docs/HARDENING_RULES.md. */

import * as path from 'path';
import type {
  HardeningDimensionId,
  HardeningDimensionScore,
  HarnessHardeningData,
  ToolProfileState,
  WorkspaceConfigHealth,
} from './types';

type FileExists = (filePath: string) => boolean;

interface DimensionInput {
  toolProfile: ToolProfileState;
  workspaces: WorkspaceConfigHealth[];
  fileExists: FileExists;
}

interface ScoreParts {
  earned: number;
  total: number;
  evidence?: string[];
  missing?: string[];
  notApplicable?: string[];
}

interface DimensionDefinition {
  id: HardeningDimensionId;
  label: string;
  weight: number;
  nextAction: string;
  score(input: DimensionInput): ScoreParts;
}

const DIMENSIONS: DimensionDefinition[] = [
  {
    id: 'instructions',
    label: 'Instructions',
    weight: 10,
    nextAction: 'Add or tighten a short project instruction entry point for the selected tools.',
    score: ({ workspaces }) => ratioScore(workspaces, workspace => workspace.hasInstructions && workspace.instructionQualityScore >= 70, {
      evidence: workspace => workspace.configFiles
        .filter(file => file.kind === 'instruction' || file.kind === 'claude-md')
        .map(file => `${workspace.workspaceName}: ${file.relativePath}`),
      missing: workspace => `${workspace.workspaceName}: no usable instruction entry point`,
    }),
  },
  {
    id: 'repository-system-of-record',
    label: 'Repository System Of Record',
    weight: 10,
    nextAction: 'Move durable product, architecture, privacy, and decision facts into repo docs.',
    score: input => pathChecklist(input, [
      'docs/PRODUCT.md',
      'docs/ARCHITECTURE.md',
      'docs/PRIVACY_MODEL.md',
    ]),
  },
  {
    id: 'progressive-disclosure',
    label: 'Progressive Disclosure',
    weight: 10,
    nextAction: 'Split large always-loaded rules into scoped docs, prompts, skills, or agents.',
    score: ({ workspaces }) => averageWorkspaceScore(workspaces, workspace => workspace.progressiveDisclosureScore, workspace => {
      const scoped = workspace.configFiles.filter(file =>
        file.kind === 'prompt'
        || file.kind === 'skill'
        || file.kind === 'agent'
        || file.relativePath.includes('/instructions/')
        || file.relativePath.includes('/prompts/'),
      );
      return {
        evidence: scoped.map(file => `${workspace.workspaceName}: ${file.relativePath}`),
        missing: workspace.progressiveDisclosureScore >= 70 ? [] : [`${workspace.workspaceName}: little scoped context beyond main instructions`],
      };
    }),
  },
  {
    id: 'state-continuity',
    label: 'State Continuity',
    weight: 10,
    nextAction: 'Add checked-in state, progress, handoff, or issue tracking so restarts know current work.',
    score: input => pathChecklist(input, ['feature_list.json', 'progress.md', 'session-handoff.md']),
  },
  {
    id: 'initialization',
    label: 'Initialization',
    weight: 8,
    nextAction: 'Add a startup workflow and setup script that agents run before edits.',
    score: input => pathChecklist(input, ['AGENTS.md', 'scripts/init.sh']),
  },
  {
    id: 'scope-control',
    label: 'Scope Control',
    weight: 8,
    nextAction: 'Track bounded ready/blocked/done work with dependencies and acceptance checks.',
    score: input => pathChecklist(input, ['feature_list.json']),
  },
  {
    id: 'verification-ladder',
    label: 'Verification Ladder',
    weight: 10,
    nextAction: 'Document and automate checks that match docs, unit, API, and UI risk.',
    score: input => pathChecklist(input, ['package.json', 'scripts/init.sh'], ['tests/e2e-local/local-app.spec.ts', 'src/core/analyzer.test.ts']),
  },
  {
    id: 'runtime-observability',
    label: 'Runtime Observability',
    weight: 8,
    nextAction: 'Expose local health checks, logs, diagnostics, screenshots, or browser automation for failures.',
    score: input => pathChecklist(input, ['src/local-app/server.ts'], ['playwright.local-app.config.ts', 'tests/e2e-local/local-app.spec.ts']),
  },
  {
    id: 'tool-safety',
    label: 'Tool Safety',
    weight: 10,
    nextAction: 'Add selected-tool guardrails for permissions, secrets, destructive commands, and generated files.',
    score: scoreToolSafety,
  },
  {
    id: 'feedback-promotion',
    label: 'Feedback Promotion',
    weight: 8,
    nextAction: 'Promote repeated review comments and defects into docs, tests, rules, or skills.',
    score: input => pathChecklist(input, ['src/core/rules/no-plan-mode.md'], ['tests/e2e-local/local-app.spec.ts', 'src/core/analyzer.test.ts']),
  },
  {
    id: 'clean-exit',
    label: 'Clean Exit',
    weight: 8,
    nextAction: 'End each session with updated state, verification notes, blockers, and exact next task.',
    score: input => pathChecklist(input, ['progress.md', 'session-handoff.md']),
  },
];

export function buildHarnessHardeningData(
  workspaces: WorkspaceConfigHealth[],
  toolProfile: ToolProfileState,
  fileExists: FileExists,
): HarnessHardeningData {
  const input = { workspaces, toolProfile, fileExists };
  const dimensions = DIMENSIONS.map(definition => scoreDimension(definition, input));
  const applicable = dimensions.filter(dimension => dimension.status !== 'not_applicable');
  const totalWeight = applicable.reduce((sum, dimension) => sum + dimension.weight, 0);
  const weighted = applicable.reduce((sum, dimension) => sum + dimension.score * dimension.weight, 0);
  const score = totalWeight > 0 ? Math.round(weighted / totalWeight) : 0;
  const weakest = [...applicable].sort((a, b) => a.score - b.score)[0];

  return {
    score,
    dimensions,
    toolProfile,
    nextAction: weakest?.nextAction ?? 'No applicable hardening dimensions found for the active tool profile.',
  };
}

function scoreDimension(definition: DimensionDefinition, input: DimensionInput): HardeningDimensionScore {
  const result = definition.score(input);
  const score = result.total > 0 ? Math.round(result.earned / result.total * 100) : 0;
  return {
    id: definition.id,
    label: definition.label,
    weight: definition.weight,
    score,
    status: result.total > 0 ? 'scored' : 'not_applicable',
    evidence: unique(result.evidence ?? []),
    missing: unique(result.missing ?? []),
    notApplicable: unique(result.notApplicable ?? []),
    nextAction: definition.nextAction,
  };
}

function ratioScore(
  workspaces: WorkspaceConfigHealth[],
  predicate: (workspace: WorkspaceConfigHealth) => boolean,
  details: {
    evidence: (workspace: WorkspaceConfigHealth) => string[];
    missing: (workspace: WorkspaceConfigHealth) => string;
  },
): ScoreParts {
  if (workspaces.length === 0) return { earned: 0, total: 0, notApplicable: ['No resolved workspaces in range'] };
  const evidence: string[] = [];
  const missing: string[] = [];
  let earned = 0;

  for (const workspace of workspaces) {
    if (predicate(workspace)) {
      earned++;
      evidence.push(...details.evidence(workspace));
    } else {
      missing.push(details.missing(workspace));
    }
  }

  return { earned, total: workspaces.length, evidence, missing };
}

function averageWorkspaceScore(
  workspaces: WorkspaceConfigHealth[],
  score: (workspace: WorkspaceConfigHealth) => number,
  details: (workspace: WorkspaceConfigHealth) => { evidence: string[]; missing: string[] },
): ScoreParts {
  if (workspaces.length === 0) return { earned: 0, total: 0, notApplicable: ['No resolved workspaces in range'] };
  const evidence: string[] = [];
  const missing: string[] = [];
  let earned = 0;

  for (const workspace of workspaces) {
    earned += Math.max(0, Math.min(100, score(workspace))) / 100;
    const detail = details(workspace);
    evidence.push(...detail.evidence);
    missing.push(...detail.missing);
  }

  return { earned, total: workspaces.length, evidence, missing };
}

function pathChecklist(input: DimensionInput, required: string[], optional: string[] = []): ScoreParts {
  const roots = workspaceRoots(input.workspaces);
  if (roots.length === 0) return { earned: 0, total: 0, notApplicable: ['No resolved workspaces in range'] };

  const evidence: string[] = [];
  const missing: string[] = [];
  let earned = 0;
  const total = roots.length * (required.length + Math.min(1, optional.length));

  for (const root of roots) {
    for (const relativePath of required) {
      if (exists(input, root, relativePath)) {
        earned++;
        evidence.push(`${labelRoot(root)}: ${relativePath}`);
      } else {
        missing.push(`${labelRoot(root)}: missing ${relativePath}`);
      }
    }
    if (optional.length > 0) {
      const found = optional.find(relativePath => exists(input, root, relativePath));
      if (found) {
        earned++;
        evidence.push(`${labelRoot(root)}: ${found}`);
      } else {
        missing.push(`${labelRoot(root)}: missing one of ${optional.join(', ')}`);
      }
    }
  }

  return { earned, total, evidence, missing };
}

function scoreToolSafety({ workspaces, toolProfile }: DimensionInput): ScoreParts {
  if (workspaces.length === 0) return { earned: 0, total: 0, notApplicable: ['No resolved workspaces in range'] };

  const evidence: string[] = [];
  const missing: string[] = [];
  const notApplicable: string[] = [];
  let earned = 0;
  let total = 0;

  if (!toolProfile.activeProfiles.includes('claude')) {
    notApplicable.push('Claude hooks not applicable for active tool profile');
  }

  for (const profile of toolProfile.activeProfiles) {
    if (profile === 'claude') {
      total += workspaces.length;
      for (const workspace of workspaces) {
        if (workspace.activeToolProfiles.includes('claude')) {
          const hookScore = hookCoverageScore(workspace);
          earned += hookScore;
          if (hookScore > 0) evidence.push(`${workspace.workspaceName}: Claude hooks configured`);
          if (hookScore < 1) missing.push(`${workspace.workspaceName}: missing Claude PreToolUse/PostToolUse safety hooks`);
        } else {
          notApplicable.push(`${workspace.workspaceName}: Claude hooks not applicable`);
          earned += 1;
        }
      }
      continue;
    }

    total += workspaces.length;
    for (const workspace of workspaces) {
      if (!workspace.activeToolProfiles.includes(profile)) {
        notApplicable.push(`${workspace.workspaceName}: ${profile} guardrails not applicable`);
        earned += 1;
        continue;
      }
      if (workspace.hasInstructions) {
        earned += 0.75;
        evidence.push(`${workspace.workspaceName}: ${profile} instructions can carry safety rules`);
      } else {
        missing.push(`${workspace.workspaceName}: missing ${profile} safety instructions`);
      }
    }
  }

  return { earned, total, evidence, missing, notApplicable };
}

function hookCoverageScore(workspace: WorkspaceConfigHealth): number {
  if (!workspace.hookCoverage) return 0;
  let score = 0.25;
  if (workspace.hookCoverage.hasPreToolUse) score += 0.4;
  if (workspace.hookCoverage.hasPostToolUse) score += 0.25;
  if (workspace.hookCoverage.hasPermissionRequest || workspace.hookCoverage.hasSessionStart) score += 0.1;
  return Math.min(1, score);
}

function workspaceRoots(workspaces: WorkspaceConfigHealth[]): string[] {
  return unique(workspaces.map(workspace => workspace.rootPath).filter(root => root.length > 0));
}

function exists(input: DimensionInput, root: string, relativePath: string): boolean {
  return input.fileExists(path.join(root, relativePath));
}

function labelRoot(root: string): string {
  return path.basename(root) || root;
}

function unique(values: string[]): string[] {
  return [...new Set(values)].filter(value => value.length > 0);
}

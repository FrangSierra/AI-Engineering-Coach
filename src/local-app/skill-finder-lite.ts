/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { SkillTriageResult, TriageVerdict } from '../core/types';

export interface OfflineSkillCluster {
  id: string;
  label: string;
  occurrences: number;
  sessions: number;
  cancelRate: number;
  avgCorrectionTurns: number;
  examples: string[];
}

export interface OfflineSkillDraftRequest {
  label: string;
  pattern: string;
  occurrences: number;
  sessions: number;
  examples: string[];
  skillDraft: string;
}

const NAME_STOP_WORDS = new Set([
  'a', 'an', 'and', 'for', 'from', 'into', 'of', 'the', 'to', 'with',
]);

function splitWords(value: string): string[] {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function titleCase(words: string[]): string {
  return words
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/-+/g, '-')
    .replaceAll(/^-|-$/g, '');
}

function sanitizeExample(example: string): string {
  return example.replaceAll(/\s+/g, ' ').trim();
}

function deriveSkillName(cluster: OfflineSkillCluster): string {
  const meaningful = splitWords(cluster.label)
    .filter(word => !NAME_STOP_WORDS.has(word))
    .slice(0, 6);
  if (meaningful.length === 0) {
    return cluster.label.trim() || `Workflow ${cluster.id}`;
  }
  return titleCase(meaningful);
}

function buildReason(cluster: OfflineSkillCluster): string {
  const details = [`seen ${cluster.occurrences} times across ${cluster.sessions} sessions`];
  if (cluster.avgCorrectionTurns >= 2) {
    details.push(`${cluster.avgCorrectionTurns} avg correction turns`);
  }
  if (cluster.cancelRate >= 15) {
    details.push(`${cluster.cancelRate}% cancel rate`);
  }
  return `${details.join(', ')}; stable workflow is worth capturing as a reusable skill.`;
}

export function triageSkillClusters(clusters: OfflineSkillCluster[]): SkillTriageResult {
  return {
    triaged: clusters
      .map(cluster => {
        const strong = cluster.occurrences >= 4
          || (cluster.occurrences >= 3 && cluster.sessions >= 2)
          || cluster.avgCorrectionTurns >= 2
          || cluster.cancelRate >= 20;
        const verdict: TriageVerdict = strong ? 'strong' : 'maybe';
        return {
          id: cluster.id,
          label: cluster.label,
          verdict,
          reason: strong
            ? buildReason(cluster)
            : `Only ${cluster.occurrences} repeats so far; gather more examples before codifying.`,
          suggestedSkillName: strong ? deriveSkillName(cluster) : null,
        };
      })
      .filter(cluster => cluster.verdict === 'strong')
      .slice(0, 10),
  };
}

export function generateSkillTemplate(input: OfflineSkillDraftRequest): { content: string; filename: string } {
  const displayName = input.label.trim() || 'Skill';
  const slug = slugify(displayName) || 'workflow-skill';
  const pattern = input.pattern.trim() || displayName;
  const examples = input.examples
    .map(sanitizeExample)
    .filter(Boolean)
    .slice(0, 5);
  const starterDraft = input.skillDraft.trim();

  const content = [
    '---',
    `name: ${JSON.stringify(displayName)}`,
    'description: >',
    `  Reusable workflow for repeated requests matching: ${pattern}`,
    'applyTo: "**/*"',
    '---',
    '',
    `# ${displayName}`,
    '',
    '## When to Use',
    `Use when requests match this repeated workflow: ${pattern}`,
    `Seen ${input.occurrences} times across ${input.sessions} sessions.`,
    '',
    '## Steps',
    '1. Restate target outcome, constraints, and expected deliverable.',
    '2. Inspect relevant files, commands, or logs before changing anything.',
    '3. Make smallest correct change that completes workflow end-to-end.',
    '4. Run focused verification and summarize concrete result.',
    '',
    '## Guidelines',
    '- Prefer existing project patterns over new abstractions.',
    '- Keep changes scoped to files needed for this workflow.',
    '- Call out blockers, missing inputs, or verification gaps explicitly.',
    '',
    '## Example prompts',
    ...(examples.length > 0 ? examples.map(example => `- "${example}"`) : ['- Add concrete examples from recent prompts.']),
    '',
    '## Starter draft',
    starterDraft || '- Capture repo-specific commands, paths, and verification here.',
    '',
  ].join('\n');

  return {
    content,
    filename: `${slug}/SKILL.md`,
  };
}

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import { generateSkillTemplate, triageSkillClusters } from './skill-finder-lite';

describe('skill-finder-lite', () => {
  it('triages repeated multi-session clusters into strong skill candidates', () => {
    const result = triageSkillClusters([
      {
        id: 'wf-1',
        label: 'Package coach extension for local testing',
        occurrences: 4,
        sessions: 2,
        cancelRate: 25,
        avgCorrectionTurns: 2.5,
        examples: ['Package coach extension for local testing'],
      },
      {
        id: 'wf-2',
        label: 'Ask one-off question about CSS',
        occurrences: 3,
        sessions: 1,
        cancelRate: 0,
        avgCorrectionTurns: 0,
        examples: ['Why is this CSS not working?'],
      },
    ]);

    expect(result.triaged).toHaveLength(1);
    expect(result.triaged[0]).toMatchObject({
      id: 'wf-1',
      verdict: 'strong',
      suggestedSkillName: 'Package Coach Extension Local Testing',
    });
    expect(result.triaged[0].reason).toContain('seen 4 times across 2 sessions');
  });

  it('builds deterministic SKILL.md template output', () => {
    const result = generateSkillTemplate({
      label: 'Package Coach Extension',
      pattern: 'Package coach extension for local testing',
      occurrences: 4,
      sessions: 2,
      examples: [
        'Package coach extension for local testing',
        'Package coach extension for smoke test',
      ],
      skillDraft: '# Skill: Package coach extension\n\n## When to use\nTriggered when packaging release artifacts.',
    });

    expect(result.filename).toBe('package-coach-extension/SKILL.md');
    expect(result.content).toContain('name: "Package Coach Extension"');
    expect(result.content).toContain('## When to Use');
    expect(result.content).toContain('Seen 4 times across 2 sessions.');
    expect(result.content).toContain('## Guidelines');
    expect(result.content).toContain('Package coach extension for smoke test');
    expect(result.content).toContain('## Starter draft');
  });
});

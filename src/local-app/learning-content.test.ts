/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import {
  generateOfflineCodeComparison,
  generateOfflineDidYouKnow,
  generateOfflineLearningQuiz,
  generateOfflineLearningResources,
} from './learning-content';

describe('learning-content', () => {
  it('generates deterministic offline quiz questions from requested focus areas', () => {
    const result = generateOfflineLearningQuiz({
      languages: ['TypeScript'],
      topics: ['Testing & QA'],
      focusSkills: ['Async & Concurrency'],
      difficulty: 'hard',
      packageDeps: ['vitest', 'playwright'],
    });

    expect(result).toHaveLength(5);
    expect(result.every(question => question.difficulty === 'hard')).toBe(true);
    expect(result.map(question => question.topic)).toContain('Testing & QA');
    expect(result.map(question => question.topic)).toContain('Async & Concurrency');
    expect(result[0]?.choices).toHaveLength(4);
    expect(result[0]?.correctIndex).toBeGreaterThanOrEqual(0);
    expect(new Set(result.map(question => question.correctIndex)).size).toBeGreaterThan(1);
  });

  it('rotates quiz questions away from seen samples and recycles after exhaustion', () => {
    const first = generateOfflineLearningQuiz({
      languages: ['TypeScript'],
      topics: ['Testing & QA'],
      difficulty: 'medium',
    });
    const second = generateOfflineLearningQuiz({
      languages: ['TypeScript'],
      topics: ['Testing & QA'],
      difficulty: 'medium',
      solvedSamples: [first[0].question],
    });
    const recycled = generateOfflineLearningQuiz({
      languages: ['TypeScript'],
      topics: ['Testing & QA'],
      difficulty: 'medium',
      solvedSamples: first.map(question => question.question),
    });

    expect(second).toHaveLength(5);
    expect(second[0].question).not.toBe(first[0].question);
    expect(recycled).toHaveLength(5);
    expect(recycled[0].question).toBeTruthy();
  });

  it('selects offline resources from languages, deps, and focus topics', () => {
    const result = generateOfflineLearningResources({
      languages: ['TypeScript'],
      gaps: ['Async & Concurrency (TypeScript)'],
      focusConcepts: ['Testing & QA'],
      packageDeps: ['playwright', 'vitest'],
      workspaces: ['coach-fixture'],
    });

    expect(result.length).toBeGreaterThanOrEqual(4);
    expect(result.some(resource => resource.url === 'https://playwright.dev/docs/intro')).toBe(true);
    expect(result.some(resource => resource.url === 'https://vitest.dev/guide/')).toBe(true);
    expect(result.every(resource => resource.url.startsWith('https://'))).toBe(true);
  });

  it('filters seen comparison topics and still returns offline rounds', () => {
    const result = generateOfflineCodeComparison({
      languages: ['Python'],
      difficulty: 'medium',
      seenTopics: ['Build user search link'],
    });

    expect(result).toHaveLength(3);
    expect(result.some(round => round.title === 'Build user search link')).toBe(false);
    expect(result.every(round => round.language === 'Python')).toBe(true);
    expect(result.some(round => round.betterSnippet === 'A')).toBe(true);
  });

  it('recycles code comparison rounds when every local template has been seen', () => {
    const first = generateOfflineCodeComparison({
      languages: ['TypeScript'],
      difficulty: 'medium',
    });
    const second = generateOfflineCodeComparison({
      languages: ['TypeScript'],
      difficulty: 'medium',
      seenTopics: ['Filter flagged records', 'Load JSON configs concurrently', 'Build user search link', 'Summarize API results'],
    });

    expect(first).toHaveLength(3);
    expect(second).toHaveLength(3);
    expect(second.every(round => round.language === 'TypeScript')).toBe(true);
  });

  it('filters seen facts and keeps facts tied to stack or workspace', () => {
    const result = generateOfflineDidYouKnow({
      languages: ['TypeScript'],
      packageDeps: ['vitest', 'preact'],
      workspaces: ['coach-fixture'],
      seenFacts: ['TypeScript `satisfies` checks config shape without widening literal types, so key maps stay precise during refactors.'],
    });

    expect(result).toHaveLength(5);
    expect(result.some(fact => fact.fact.includes('TypeScript `satisfies`'))).toBe(false);
    expect(result.every(fact => fact.project.length > 0)).toBe(true);
  });
});

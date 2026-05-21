/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import { getCodeReviewXp, getQuizXp } from './learning-progress';

describe('learning-progress', () => {
  it('awards quiz XP by difficulty', () => {
    expect(getQuizXp({ difficulty: 'easy' })).toBe(10);
    expect(getQuizXp({ difficulty: 'medium' })).toBe(15);
    expect(getQuizXp({ difficulty: 'hard' })).toBe(25);
  });

  it('awards code-review XP by difficulty', () => {
    expect(getCodeReviewXp({ difficulty: 'easy' })).toBe(6);
    expect(getCodeReviewXp({ difficulty: 'medium' })).toBe(10);
    expect(getCodeReviewXp({ difficulty: 'hard' })).toBe(14);
  });

  it('falls back to medium XP for unknown difficulty strings', () => {
    expect(getQuizXp({ difficulty: 'expert' as 'easy' })).toBe(15);
    expect(getCodeReviewXp({ difficulty: 'expert' as 'easy' })).toBe(10);
  });
});

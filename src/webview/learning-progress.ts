/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { CodeComparisonRound, QuizQuestion } from './page-learning-state';

export type LearningDifficulty = 'easy' | 'medium' | 'hard';

const QUIZ_XP_BY_DIFFICULTY: Record<LearningDifficulty, number> = {
  easy: 10,
  medium: 15,
  hard: 25,
};

const CODE_REVIEW_XP_BY_DIFFICULTY: Record<LearningDifficulty, number> = {
  easy: 6,
  medium: 10,
  hard: 14,
};

function normalizeDifficulty(value: string): LearningDifficulty {
  return value === 'easy' || value === 'hard' ? value : 'medium';
}

export function getQuizXp(question: Pick<QuizQuestion, 'difficulty'>): number {
  return QUIZ_XP_BY_DIFFICULTY[normalizeDifficulty(question.difficulty)];
}

export function getCodeReviewXp(round: Pick<CodeComparisonRound, 'difficulty'>): number {
  return CODE_REVIEW_XP_BY_DIFFICULTY[normalizeDifficulty(round.difficulty)];
}

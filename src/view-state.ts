/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export type PersistedViewState = Record<string, unknown>;

const PERSISTED_VIEW_STATE_KEYS = ['learningState', 'achievementState'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizePersistedViewState(value: unknown): PersistedViewState {
  if (!isRecord(value)) {
    return {};
  }

  const nextState: PersistedViewState = {};
  for (const key of PERSISTED_VIEW_STATE_KEYS) {
    if (key in value) {
      nextState[key] = value[key];
    }
  }
  return nextState;
}

export function mergePersistedViewState(baseState: unknown, persistedState: unknown): PersistedViewState {
  const base = isRecord(baseState) ? baseState : {};
  return {
    ...base,
    ...sanitizePersistedViewState(persistedState),
  };
}

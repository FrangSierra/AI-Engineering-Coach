/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { getLocalAppDataDir } from '../core/cache';
import { sanitizePersistedViewState, type PersistedViewState } from '../view-state';

export function getLocalViewStateFilePath(): string {
  return join(getLocalAppDataDir(), 'view-state.json');
}

export function readPersistedViewState(filePath = getLocalViewStateFilePath()): PersistedViewState {
  if (!existsSync(filePath)) {
    return {};
  }

  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf-8')) as unknown;
    return sanitizePersistedViewState(raw);
  } catch {
    return {};
  }
}

export function writePersistedViewState(state: unknown, filePath = getLocalViewStateFilePath()): PersistedViewState {
  const persisted = sanitizePersistedViewState(state);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(persisted), 'utf-8');
  return persisted;
}

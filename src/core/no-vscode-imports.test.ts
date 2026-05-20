/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const CORE_DIR = join(process.cwd(), 'src', 'core');
const FORBIDDEN_PATTERNS = [
  /\bfrom\s+['"]vscode['"]/,
  /\bimport\s*\(\s*['"]vscode['"]\s*\)/,
  /\brequire\s*\(\s*['"]vscode['"]\s*\)/,
  /\bvscode\.lm\b/,
  /\bLanguageModelChatMessage\b/,
];

function listCoreSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }

  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      files.push(...listCoreSourceFiles(fullPath));
      continue;
    }

    if (
      fullPath.endsWith('.ts')
      && !fullPath.endsWith('.test.ts')
      && !fullPath.endsWith('.d.ts')
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('core runtime boundaries', () => {
  it('does not import or call VS Code APIs', () => {
    const violations = listCoreSourceFiles(CORE_DIR).flatMap(file => {
      const source = readFileSync(file, 'utf8');
      return FORBIDDEN_PATTERNS
        .filter(pattern => pattern.test(source))
        .map(pattern => `${relative(process.cwd(), file)} matches ${pattern}`);
    });

    expect(violations).toEqual([]);
  });
});

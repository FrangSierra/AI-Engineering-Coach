/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Analyzer } from './analyzer';
import {
  clearCache,
  findLogsDirs,
  parseAllLogs,
  parseAllLogsAsyncDetailed,
} from './parser';
import type { ParseResult } from './parser';
import { RuleEngine } from './rule-engine-facade';
import {
  compileNaturalLanguageRule,
  type CompilationResult,
  type NaturalLanguageRuleCompileOptions,
  type NaturalLanguageRuleCompiler,
} from './rule-compiler';

export interface CorePublicApiOptions {
  nlRuleCompiler?: NaturalLanguageRuleCompiler;
}

export type AnalyzerInput = Pick<ParseResult, 'sessions' | 'editLocIndex' | 'workspaces'>;

export interface CorePublicApi {
  parser: {
    clearCache: typeof clearCache;
    findLogsDirs: typeof findLogsDirs;
    parseAllLogs: typeof parseAllLogs;
    parseAllLogsAsyncDetailed: typeof parseAllLogsAsyncDetailed;
  };
  analyzer: {
    create(input: AnalyzerInput): Analyzer;
  };
  rules: {
    engine: typeof RuleEngine;
    compileNaturalLanguageRule(
      prompt: string,
      options?: NaturalLanguageRuleCompileOptions,
    ): Promise<CompilationResult>;
  };
}

export function createCorePublicApi(options: CorePublicApiOptions = {}): CorePublicApi {
  return {
    parser: {
      clearCache,
      findLogsDirs,
      parseAllLogs,
      parseAllLogsAsyncDetailed,
    },
    analyzer: {
      create(input) {
        return new Analyzer(input.sessions, input.editLocIndex, input.workspaces);
      },
    },
    rules: {
      engine: RuleEngine,
      compileNaturalLanguageRule(prompt, compileOptions) {
        return compileNaturalLanguageRule(prompt, compileOptions, options.nlRuleCompiler);
      },
    },
  };
}

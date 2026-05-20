/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
  buildNaturalLanguageRuleCompilerSystemPrompt,
  buildNaturalLanguageRuleCompilerUserPrompt,
  type NaturalLanguageRuleCompiler,
} from '../core/rule-compiler';

export const compileNaturalLanguageRuleWithVsCode: NaturalLanguageRuleCompiler = async (
  prompt,
  options,
) => {
  let vscode: typeof import('vscode');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    vscode = require('vscode') as typeof import('vscode');
  } catch {
    return null;
  }

  const lm = vscode.lm;
  if (!lm) return null;

  const models = await lm.selectChatModels({ family: 'gpt-4.1' });
  const model = models[0];
  if (!model) return null;

  const messages = [
    vscode.LanguageModelChatMessage.User(buildNaturalLanguageRuleCompilerSystemPrompt()),
    vscode.LanguageModelChatMessage.User(buildNaturalLanguageRuleCompilerUserPrompt(prompt, options)),
  ];

  const response = await model.sendRequest(messages, {});
  let result = '';
  for await (const chunk of response.text) {
    result += chunk;
  }

  const fenced = result.match(/```(?:markdown)?\s*\n([\s\S]*?)```/);
  if (fenced) return fenced[1].trim();
  if (result.includes('---')) return result.trim();
  return null;
};

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { MODEL_TOKEN_RATES, type TokenRate } from './constants';
import { normalizeModel, toDateStr } from './helpers';
import type { ModelUsage, Session, SessionRequest } from './types/session-types';

export type TokenEconomyConfidence = 'measured' | 'tokenized' | 'estimated' | 'correlated' | 'unknown';
export type TokenEconomySource = 'log-counter' | 'session-aggregate' | 'local-tokenizer' | 'mixed' | 'not-reported';
export type TokenEconomyStatus = 'complete' | 'partial' | 'pending' | 'no-data' | 'missing';

export interface TokenMetric {
  value: number | null;
  confidence: TokenEconomyConfidence;
  source: TokenEconomySource;
  basis: string;
}

export interface TokenEconomyCostMetric {
  usd: number | null;
  confidence: TokenEconomyConfidence;
  source: 'local-pricing' | 'unknown-model' | 'insufficient-token-data';
  basis: string;
}

export interface TokenEconomyLedgerEntry {
  id: string;
  sessionId: string;
  requestId: string;
  timestamp: number | null;
  day: string | null;
  harness: string;
  model: string;
  workspaceId: string;
  workspaceName: string;
  workType: string;
  status: TokenEconomyStatus;
  inputTokens: TokenMetric;
  outputTokens: TokenMetric;
  contextTokens: TokenMetric;
  cacheReadTokens: TokenMetric;
  cacheWriteTokens: TokenMetric;
  totalTokens: TokenMetric;
  cost: TokenEconomyCostMetric;
}

export interface TokenEconomyLedger {
  entries: TokenEconomyLedgerEntry[];
  totals: {
    entries: number;
    completeEntries: number;
    partialEntries: number;
    pendingEntries: number;
    noDataEntries: number;
    missingEntries: number;
    inputTokens: number;
    outputTokens: number;
    contextTokens: number;
    totalTokens: number;
    costUsd: number;
  };
  byConfidence: Record<TokenEconomyConfidence, {
    entries: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  }>;
  pricingAssumptions: TokenEconomyPricingAssumptions;
}

export interface TokenEconomyPricingAssumptions {
  source: 'local-static-table';
  modelsWithKnownPricing: string[];
  modelsWithUnknownPricing: string[];
  ratesUsdPerMillion: Record<string, {
    input: number;
    cached: number;
    output: number;
    cacheWrite: number;
  }>;
}

export interface TokenEconomyLedgerOptions {
  sessions: Session[];
  fullPromptPersistence?: boolean;
}

export interface TokenEconomyExportSummary {
  entries: number;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  contextTokens: number;
  costUsd: number;
  byConfidence: TokenEconomyLedger['byConfidence'];
  byHarness: Record<string, { entries: number; totalTokens: number }>;
  byModel: Record<string, { entries: number; totalTokens: number; costUsd: number }>;
  pricing: Pick<TokenEconomyPricingAssumptions, 'source' | 'modelsWithKnownPricing' | 'modelsWithUnknownPricing'>;
}

interface AttributedUsage {
  input: number | null;
  output: number | null;
  cacheRead: number | null;
  cacheWrite: number | null;
  source: 'log-counter' | 'session-aggregate';
}

const CONFIDENCES: TokenEconomyConfidence[] = ['measured', 'tokenized', 'estimated', 'correlated', 'unknown'];

export function estimateTokensFromText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function createTokenEconomyLedger(options: TokenEconomyLedgerOptions): TokenEconomyLedger {
  const attributed = attributeTokenUsage(options.sessions);
  const entries: TokenEconomyLedgerEntry[] = [];
  for (const session of options.sessions) {
    for (const request of session.requests) {
      entries.push(createLedgerEntry(session, request, attributed.get(request), options.fullPromptPersistence === true));
    }
  }

  return {
    entries,
    totals: summarizeTotals(entries),
    byConfidence: summarizeByConfidence(entries),
    pricingAssumptions: createPricingAssumptions(entries.map(entry => entry.model)),
  };
}

export function createTokenEconomyExportSummary(ledger: TokenEconomyLedger): TokenEconomyExportSummary {
  const byHarness: TokenEconomyExportSummary['byHarness'] = {};
  const byModel: TokenEconomyExportSummary['byModel'] = {};
  for (const entry of ledger.entries) {
    const totalTokens = entry.totalTokens.value ?? 0;
    const costUsd = entry.cost.usd ?? 0;
    const harnessEntry = byHarness[entry.harness] ?? { entries: 0, totalTokens: 0 };
    harnessEntry.entries++;
    harnessEntry.totalTokens += totalTokens;
    byHarness[entry.harness] = harnessEntry;

    const modelEntry = byModel[entry.model] ?? { entries: 0, totalTokens: 0, costUsd: 0 };
    modelEntry.entries++;
    modelEntry.totalTokens += totalTokens;
    modelEntry.costUsd += costUsd;
    byModel[entry.model] = modelEntry;
  }

  return {
    entries: ledger.totals.entries,
    totalTokens: ledger.totals.totalTokens,
    inputTokens: ledger.totals.inputTokens,
    outputTokens: ledger.totals.outputTokens,
    contextTokens: ledger.totals.contextTokens,
    costUsd: roundUsd(ledger.totals.costUsd),
    byConfidence: ledger.byConfidence,
    byHarness: roundTokenBuckets(byHarness),
    byModel: roundModelBuckets(byModel),
    pricing: {
      source: ledger.pricingAssumptions.source,
      modelsWithKnownPricing: ledger.pricingAssumptions.modelsWithKnownPricing,
      modelsWithUnknownPricing: ledger.pricingAssumptions.modelsWithUnknownPricing,
    },
  };
}

function attributeTokenUsage(sessions: Session[]): Map<SessionRequest, AttributedUsage> {
  const out = new Map<SessionRequest, AttributedUsage>();
  for (const session of sessions) {
    if (session.modelUsage) {
      attributeSessionUsage(session, session.modelUsage, out);
      continue;
    }
    for (const request of session.requests) {
      out.set(request, {
        input: sanitizeTokenCount(request.promptTokens),
        output: sanitizeTokenCount(request.completionTokens),
        cacheRead: sanitizeTokenCount(request.cacheReadTokens),
        cacheWrite: sanitizeTokenCount(request.cacheWriteTokens),
        source: 'log-counter',
      });
    }
  }
  return out;
}

function attributeSessionUsage(
  session: Session,
  usageByModel: Record<string, ModelUsage>,
  out: Map<SessionRequest, AttributedUsage>,
): void {
  const byModel = new Map<string, SessionRequest[]>();
  for (const request of session.requests) {
    const model = normalizeModel(request.modelId || 'untracked');
    const bucket = byModel.get(model) ?? [];
    bucket.push(request);
    byModel.set(model, bucket);
  }

  for (const [model, requests] of byModel) {
    const usage = findModelUsage(usageByModel, model);
    if (!usage) {
      for (const request of requests) {
        out.set(request, {
          input: sanitizeTokenCount(request.promptTokens),
          output: sanitizeTokenCount(request.completionTokens),
          cacheRead: sanitizeTokenCount(request.cacheReadTokens),
          cacheWrite: sanitizeTokenCount(request.cacheWriteTokens),
          source: 'log-counter',
        });
      }
      continue;
    }

    const weights = requests.map(request => Math.max(0, request.completionTokens ?? 0));
    const totalWeight = weights.reduce((sum, value) => sum + value, 0);
    const fallbackShare = requests.length > 0 ? 1 / requests.length : 0;
    for (let index = 0; index < requests.length; index++) {
      const share = totalWeight > 0 ? weights[index] / totalWeight : fallbackShare;
      out.set(requests[index], {
        input: usage.inputTokens * share + usage.cacheReadTokens * share + usage.cacheWriteTokens * share,
        output: usage.outputTokens * share,
        cacheRead: usage.cacheReadTokens * share,
        cacheWrite: usage.cacheWriteTokens * share,
        source: 'session-aggregate',
      });
    }
  }
}

function findModelUsage(usageByModel: Record<string, ModelUsage>, model: string): ModelUsage | undefined {
  return usageByModel[model] ?? Object.entries(usageByModel)
    .find(([key]) => normalizeModel(key) === model)?.[1];
}

function createLedgerEntry(
  session: Session,
  request: SessionRequest,
  usage: AttributedUsage | undefined,
  fullPromptPersistence: boolean,
): TokenEconomyLedgerEntry {
  const inputTokens = createTokenMetric({
    nativeValue: usage?.input ?? null,
    nativeSource: usage?.source ?? 'log-counter',
    allowedText: fullPromptPersistence ? request.messageText : '',
    tokenizedBasis: 'local full-prompt persistence enabled; prompt text tokenized locally',
    missingBasis: fullPromptPersistence
      ? 'no native input tokens and prompt text unavailable'
      : 'no native input tokens; full-prompt persistence disabled',
  });
  const outputTokens = createTokenMetric({
    nativeValue: usage?.output ?? null,
    nativeSource: usage?.source ?? 'log-counter',
    allowedText: fullPromptPersistence ? request.responseText : '',
    tokenizedBasis: 'local full-prompt persistence enabled; response text tokenized locally',
    missingBasis: fullPromptPersistence
      ? 'no native output tokens and response text unavailable'
      : 'no native output tokens; full-prompt persistence disabled',
  });
  const cacheReadTokens = createCacheMetric(usage?.cacheRead ?? null, usage?.source ?? 'log-counter', 'cache read tokens');
  const cacheWriteTokens = createCacheMetric(usage?.cacheWrite ?? null, usage?.source ?? 'log-counter', 'cache write tokens');
  const contextTokens = createContextMetric(cacheReadTokens, cacheWriteTokens);
  const totalTokens = createTotalMetric(inputTokens, outputTokens);
  const status = getEntryStatus(request, inputTokens, outputTokens);
  const model = normalizeModel(request.modelId || 'untracked');

  return {
    id: `${session.sessionId}:${request.requestId}`,
    sessionId: session.sessionId,
    requestId: request.requestId,
    timestamp: request.timestamp,
    day: request.timestamp != null && request.timestamp > 0 ? toDateStr(request.timestamp) : null,
    harness: session.harness || 'unknown',
    model,
    workspaceId: session.workspaceId,
    workspaceName: session.workspaceName,
    workType: request.workType,
    status,
    inputTokens,
    outputTokens,
    contextTokens,
    cacheReadTokens,
    cacheWriteTokens,
    totalTokens,
    cost: createCostMetric(model, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens),
  };
}

function createTokenMetric(params: {
  nativeValue: number | null;
  nativeSource: 'log-counter' | 'session-aggregate';
  allowedText: string;
  tokenizedBasis: string;
  missingBasis: string;
}): TokenMetric {
  const nativeValue = sanitizeTokenCount(params.nativeValue);
  if (nativeValue != null) {
    return {
      value: nativeValue,
      confidence: 'measured',
      source: params.nativeSource,
      basis: params.nativeSource === 'session-aggregate'
        ? 'reported by session shutdown model usage and attributed by request output share'
        : 'reported by local harness logs',
    };
  }
  if (params.allowedText.trim()) {
    return {
      value: estimateTokensFromText(params.allowedText),
      confidence: 'tokenized',
      source: 'local-tokenizer',
      basis: params.tokenizedBasis,
    };
  }
  return {
    value: null,
    confidence: 'unknown',
    source: 'not-reported',
    basis: params.missingBasis,
  };
}

function createCacheMetric(value: number | null, source: 'log-counter' | 'session-aggregate', label: string): TokenMetric {
  const nativeValue = sanitizeTokenCount(value);
  if (nativeValue != null) {
    return {
      value: nativeValue,
      confidence: 'measured',
      source,
      basis: `${label} reported by ${source === 'session-aggregate' ? 'session shutdown model usage' : 'local harness logs'}`,
    };
  }
  return {
    value: 0,
    confidence: 'unknown',
    source: 'not-reported',
    basis: `${label} not reported; treated as 0 only for lower-bound pricing math`,
  };
}

function createContextMetric(cacheReadTokens: TokenMetric, cacheWriteTokens: TokenMetric): TokenMetric {
  if (cacheReadTokens.confidence === 'measured' || cacheWriteTokens.confidence === 'measured') {
    return {
      value: (cacheReadTokens.value ?? 0) + (cacheWriteTokens.value ?? 0),
      confidence: 'measured',
      source: cacheReadTokens.source === 'session-aggregate' || cacheWriteTokens.source === 'session-aggregate'
        ? 'session-aggregate'
        : 'log-counter',
      basis: 'cache read/write tokens used as known context overhead lower bound',
    };
  }
  return {
    value: null,
    confidence: 'unknown',
    source: 'not-reported',
    basis: 'context overhead requires reported cache/context counters or allowed context-file tokenization',
  };
}

function createTotalMetric(inputTokens: TokenMetric, outputTokens: TokenMetric): TokenMetric {
  if (inputTokens.value == null || outputTokens.value == null) {
    return {
      value: null,
      confidence: 'unknown',
      source: 'not-reported',
      basis: 'total token count requires input and output tokens',
    };
  }
  return {
    value: inputTokens.value + outputTokens.value,
    confidence: combineConfidence(inputTokens.confidence, outputTokens.confidence),
    source: inputTokens.source === outputTokens.source ? inputTokens.source : 'mixed',
    basis: 'input plus output tokens',
  };
}

function createCostMetric(
  model: string,
  inputTokens: TokenMetric,
  outputTokens: TokenMetric,
  cacheReadTokens: TokenMetric,
  cacheWriteTokens: TokenMetric,
): TokenEconomyCostMetric {
  if (inputTokens.value == null || outputTokens.value == null) {
    return {
      usd: null,
      confidence: 'unknown',
      source: 'insufficient-token-data',
      basis: 'cost requires input and output tokens',
    };
  }
  const rates = MODEL_TOKEN_RATES[model];
  if (!rates) {
    return {
      usd: null,
      confidence: 'unknown',
      source: 'unknown-model',
      basis: `no local pricing assumption for ${model}`,
    };
  }
  const cacheRead = cacheReadTokens.value ?? 0;
  const cacheWrite = cacheWriteTokens.value ?? 0;
  const uncachedInput = Math.max(0, inputTokens.value - cacheRead - cacheWrite);
  const cacheWriteRate = rates.cacheWrite ?? rates.input;
  const usd = (uncachedInput / 1_000_000) * rates.input
    + (outputTokens.value / 1_000_000) * rates.output
    + (cacheRead / 1_000_000) * rates.cached
    + (cacheWrite / 1_000_000) * cacheWriteRate;
  const cacheUnknown = cacheReadTokens.confidence === 'unknown' || cacheWriteTokens.confidence === 'unknown';
  return {
    usd: roundUsd(usd),
    confidence: cacheUnknown ? 'estimated' : combineConfidence(inputTokens.confidence, outputTokens.confidence),
    source: 'local-pricing',
    basis: cacheUnknown
      ? 'local static pricing; missing cache counters treated as uncached input'
      : 'local static pricing applied to known token counters',
  };
}

function getEntryStatus(request: SessionRequest, inputTokens: TokenMetric, outputTokens: TokenMetric): TokenEconomyStatus {
  if (inputTokens.value != null && outputTokens.value != null) return 'complete';
  if (request.endState === 'pending' || request.endState === 'errored') return 'pending';
  if (request.endState === 'no-data') return 'no-data';
  if (inputTokens.value != null || outputTokens.value != null) return 'partial';
  return 'missing';
}

function summarizeTotals(entries: TokenEconomyLedgerEntry[]): TokenEconomyLedger['totals'] {
  const totals: TokenEconomyLedger['totals'] = {
    entries: entries.length,
    completeEntries: 0,
    partialEntries: 0,
    pendingEntries: 0,
    noDataEntries: 0,
    missingEntries: 0,
    inputTokens: 0,
    outputTokens: 0,
    contextTokens: 0,
    totalTokens: 0,
    costUsd: 0,
  };
  for (const entry of entries) {
    if (entry.status === 'complete') totals.completeEntries++;
    else if (entry.status === 'partial') totals.partialEntries++;
    else if (entry.status === 'pending') totals.pendingEntries++;
    else if (entry.status === 'no-data') totals.noDataEntries++;
    else totals.missingEntries++;

    totals.inputTokens += entry.inputTokens.value ?? 0;
    totals.outputTokens += entry.outputTokens.value ?? 0;
    totals.contextTokens += entry.contextTokens.value ?? 0;
    totals.totalTokens += entry.totalTokens.value ?? 0;
    totals.costUsd += entry.cost.usd ?? 0;
  }
  totals.inputTokens = Math.round(totals.inputTokens);
  totals.outputTokens = Math.round(totals.outputTokens);
  totals.contextTokens = Math.round(totals.contextTokens);
  totals.totalTokens = Math.round(totals.totalTokens);
  totals.costUsd = roundUsd(totals.costUsd);
  return totals;
}

function summarizeByConfidence(entries: TokenEconomyLedgerEntry[]): TokenEconomyLedger['byConfidence'] {
  const out = Object.fromEntries(CONFIDENCES.map(confidence => [confidence, {
    entries: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  }])) as TokenEconomyLedger['byConfidence'];
  for (const entry of entries) {
    const confidence = entry.totalTokens.confidence;
    out[confidence].entries++;
    out[confidence].inputTokens += entry.inputTokens.value ?? 0;
    out[confidence].outputTokens += entry.outputTokens.value ?? 0;
    out[confidence].totalTokens += entry.totalTokens.value ?? 0;
  }
  for (const bucket of Object.values(out)) {
    bucket.inputTokens = Math.round(bucket.inputTokens);
    bucket.outputTokens = Math.round(bucket.outputTokens);
    bucket.totalTokens = Math.round(bucket.totalTokens);
  }
  return out;
}

function createPricingAssumptions(models: string[]): TokenEconomyPricingAssumptions {
  const uniqueModels = [...new Set(models)].sort();
  const ratesUsdPerMillion: TokenEconomyPricingAssumptions['ratesUsdPerMillion'] = {};
  const modelsWithKnownPricing: string[] = [];
  const modelsWithUnknownPricing: string[] = [];
  for (const model of uniqueModels) {
    const rate = MODEL_TOKEN_RATES[model];
    if (!rate) {
      modelsWithUnknownPricing.push(model);
      continue;
    }
    modelsWithKnownPricing.push(model);
    ratesUsdPerMillion[model] = normalizeRate(rate);
  }
  return {
    source: 'local-static-table',
    modelsWithKnownPricing,
    modelsWithUnknownPricing,
    ratesUsdPerMillion,
  };
}

function normalizeRate(rate: TokenRate): TokenEconomyPricingAssumptions['ratesUsdPerMillion'][string] {
  return {
    input: rate.input,
    cached: rate.cached,
    output: rate.output,
    cacheWrite: rate.cacheWrite ?? rate.input,
  };
}

function combineConfidence(a: TokenEconomyConfidence, b: TokenEconomyConfidence): TokenEconomyConfidence {
  if (a === 'unknown' || b === 'unknown') return 'unknown';
  if (a === 'estimated' || b === 'estimated') return 'estimated';
  if (a === 'correlated' || b === 'correlated') return 'correlated';
  if (a === 'tokenized' || b === 'tokenized') return 'tokenized';
  return 'measured';
}

function sanitizeTokenCount(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return value;
}

function roundUsd(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function roundTokenBuckets<T extends Record<string, { entries: number; totalTokens: number }>>(buckets: T): T {
  for (const bucket of Object.values(buckets)) {
    bucket.totalTokens = Math.round(bucket.totalTokens);
  }
  return buckets;
}

function roundModelBuckets<T extends Record<string, { entries: number; totalTokens: number; costUsd: number }>>(buckets: T): T {
  for (const bucket of Object.values(buckets)) {
    bucket.totalTokens = Math.round(bucket.totalTokens);
    bucket.costUsd = roundUsd(bucket.costUsd);
  }
  return buckets;
}

/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CONTEXT_WINDOW_DEFAULT, MODEL_TOKEN_RATES, type TokenRate } from './constants';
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
  savings?: {
    wasteTokens: number;
    savingsTokens: number;
    costSavingsUsd: number | null;
    callsSaved: number | null;
    wasteScore: number | null;
    savingsScore: number | null;
    confidence: TokenEconomyConfidence;
  };
}

export type TokenEconomyEstimateUnit = 'tokens' | 'usd' | 'calls' | 'percent';

export interface TokenEconomyEstimate {
  id: string;
  label: string;
  value: number | null;
  unit: TokenEconomyEstimateUnit;
  confidence: TokenEconomyConfidence;
  basis: string;
  formula: string;
  evidence: string[];
}

export interface TokenEconomyCompressionSample {
  id: string;
  label?: string;
  originalText?: string;
  compressedText?: string;
  originalTokens?: number;
  compressedTokens?: number;
}

export interface TokenEconomySavingsReport {
  generatedAt: string;
  totals: {
    wasteTokens: number;
    savingsTokens: number;
    costSavingsUsd: number | null;
    callsSaved: number | null;
    wasteScore: number | null;
    savingsScore: number | null;
  };
  estimates: {
    repeatedPromptWaste: TokenEconomyEstimate;
    retryWaste: TokenEconomyEstimate;
    compressionSavings: TokenEconomyEstimate;
    skillSavings: TokenEconomyEstimate;
    hardeningSavings: TokenEconomyEstimate;
    callsSaved: TokenEconomyEstimate;
    costSavings: TokenEconomyEstimate;
    contextHeadroom: TokenEconomyEstimate;
    wasteScore: TokenEconomyEstimate;
    savingsScore: TokenEconomyEstimate;
  };
  comparison: {
    baselineRequestCount: number | null;
    currentRequestCount: number;
    baselineWastePerRequest: number | null;
    currentWastePerRequest: number;
  };
}

export interface TokenEconomySavingsOptions {
  ledger: TokenEconomyLedger;
  sessions: Session[];
  allowPromptTextAnalysis?: boolean;
  baseline?: {
    ledger: TokenEconomyLedger;
    sessions: Session[];
    label?: string;
  };
  compressionSamples?: TokenEconomyCompressionSample[];
}

interface AttributedUsage {
  input: number | null;
  output: number | null;
  cacheRead: number | null;
  cacheWrite: number | null;
  source: 'log-counter' | 'session-aggregate';
}

const CONFIDENCES: TokenEconomyConfidence[] = ['measured', 'tokenized', 'estimated', 'correlated', 'unknown'];
const PROMPT_CLUSTER_MIN_LENGTH = 15;

export function estimateTokensFromText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function createTokenEconomySavingsReport(options: TokenEconomySavingsOptions): TokenEconomySavingsReport {
  const current = createSavingsPeriod(options.ledger, options.sessions, options.allowPromptTextAnalysis === true);
  const baseline = options.baseline
    ? createSavingsPeriod(options.baseline.ledger, options.baseline.sessions, options.allowPromptTextAnalysis === true)
    : null;
  const repeatedPromptWaste = estimateRepeatedPromptWaste(current);
  const retryWaste = estimateRetryWaste(current);
  const compressionSavings = estimateCompressionSavings(options.compressionSamples ?? []);
  const skillSavings = estimateSkillSavings(current, baseline);
  const hardeningSavings = estimateHardeningSavings(current, baseline, options.baseline?.label);
  const savingsTokens = Math.round(
    valueOrZero(compressionSavings.value)
    + valueOrZero(skillSavings.value)
    + valueOrZero(hardeningSavings.value),
  );
  const wasteTokens = Math.round(valueOrZero(repeatedPromptWaste.value) + valueOrZero(retryWaste.value));
  const callsSaved = estimateCallsSaved(savingsTokens, current.avgTotalTokensPerRequest);
  const costSavings = estimateCostSavings(savingsTokens, options.ledger);
  const contextHeadroom = estimateContextHeadroom(options.ledger);
  const wasteScore = estimateWasteScore(wasteTokens, options.ledger.totals.totalTokens);
  const savingsScore = estimateSavingsScore(savingsTokens, options.ledger.totals.totalTokens);

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      wasteTokens,
      savingsTokens,
      costSavingsUsd: costSavings.value,
      callsSaved: callsSaved.value,
      wasteScore: wasteScore.value,
      savingsScore: savingsScore.value,
    },
    estimates: {
      repeatedPromptWaste,
      retryWaste,
      compressionSavings,
      skillSavings,
      hardeningSavings,
      callsSaved,
      costSavings,
      contextHeadroom,
      wasteScore,
      savingsScore,
    },
    comparison: {
      baselineRequestCount: baseline?.requestCount ?? null,
      currentRequestCount: current.requestCount,
      baselineWastePerRequest: baseline ? roundOne(baseline.wasteTokens / Math.max(1, baseline.requestCount)) : null,
      currentWastePerRequest: roundOne(current.wasteTokens / Math.max(1, current.requestCount)),
    },
  };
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

export function createTokenEconomyExportSummary(
  ledger: TokenEconomyLedger,
  savingsReport?: TokenEconomySavingsReport,
): TokenEconomyExportSummary {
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

  const summary: TokenEconomyExportSummary = {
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
  if (savingsReport) {
    summary.savings = {
      ...savingsReport.totals,
      confidence: combineConfidence(
        savingsReport.estimates.wasteScore.confidence,
        savingsReport.estimates.savingsScore.confidence,
      ),
    };
  }
  return summary;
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

interface SavingsRequestRecord {
  session: Session;
  request: SessionRequest;
  entry: TokenEconomyLedgerEntry | null;
  normalizedPrompt: string | null;
  totalTokens: number | null;
  inputTokens: number | null;
}

interface SavingsPeriod {
  records: SavingsRequestRecord[];
  requestCount: number;
  avgTotalTokensPerRequest: number | null;
  repeatedPromptWasteTokens: number;
  retryWasteTokens: number;
  compactionCount: number;
  compactionWasteTokens: number;
  wasteTokens: number;
  skilledInputAvg: number | null;
  unskilledInputAvg: number | null;
  skilledRequestCount: number;
  promptTextAllowed: boolean;
}

function createSavingsPeriod(ledger: TokenEconomyLedger, sessions: Session[], allowPromptTextAnalysis: boolean): SavingsPeriod {
  const entries = new Map(ledger.entries.map(entry => [entry.id, entry]));
  const records: SavingsRequestRecord[] = [];
  for (const session of sessions) {
    for (const request of session.requests) {
      const entry = entries.get(`${session.sessionId}:${request.requestId}`) ?? null;
      records.push({
        session,
        request,
        entry,
        normalizedPrompt: allowPromptTextAnalysis ? normalizePromptForSavings(request.messageText) : null,
        totalTokens: entry?.totalTokens.value ?? null,
        inputTokens: entry?.inputTokens.value ?? null,
      });
    }
  }

  const repeatedPromptWasteTokens = computeRepeatedPromptWaste(records, allowPromptTextAnalysis).tokens;
  const retryWasteTokens = computeRetryWaste(records).tokens;
  const compactionCount = records.filter(record => record.request.compaction != null).length;
  const avgTotalTokensPerRequest = average(records.map(record => record.totalTokens));
  const compactionWasteTokens = avgTotalTokensPerRequest == null ? 0 : Math.round(compactionCount * avgTotalTokensPerRequest * 0.5);
  const skilled = records.filter(record => record.request.skillsUsed.length > 0);
  const unskilled = records.filter(record => record.request.skillsUsed.length === 0);

  return {
    records,
    requestCount: records.length,
    avgTotalTokensPerRequest,
    repeatedPromptWasteTokens,
    retryWasteTokens,
    compactionCount,
    compactionWasteTokens,
    wasteTokens: repeatedPromptWasteTokens + retryWasteTokens + compactionWasteTokens,
    skilledInputAvg: average(skilled.map(record => record.inputTokens)),
    unskilledInputAvg: average(unskilled.map(record => record.inputTokens)),
    skilledRequestCount: skilled.length,
    promptTextAllowed: allowPromptTextAnalysis,
  };
}

function estimateRepeatedPromptWaste(period: SavingsPeriod): TokenEconomyEstimate {
  if (!period.promptTextAllowed) {
    return unknownEstimate(
      'repeatedPromptWaste',
      'Repeated prompt waste',
      'tokens',
      'Prompt text analysis is disabled; repeated-prompt waste uses no raw prompt text by default.',
      'sum(input tokens for duplicate prompts after first occurrence)',
    );
  }
  const result = computeRepeatedPromptWaste(period.records, true);
  return {
    id: 'repeatedPromptWaste',
    label: 'Repeated prompt waste',
    value: result.tokens,
    unit: 'tokens',
    confidence: 'estimated',
    basis: 'Near-duplicate prompt groups are inferred locally; first occurrence is treated as necessary and later repeats as waste.',
    formula: 'sum(input tokens for duplicate prompts after first occurrence)',
    evidence: result.evidence,
  };
}

function estimateRetryWaste(period: SavingsPeriod): TokenEconomyEstimate {
  const result = computeRetryWaste(period.records);
  return {
    id: 'retryWaste',
    label: 'Retry waste',
    value: result.tokens,
    unit: 'tokens',
    confidence: result.flagged === 0 && result.unknown === period.records.length ? 'unknown' : 'estimated',
    basis: 'Canceled, errored, pending, and explicit retry turns are treated as retry-loop waste.',
    formula: 'sum(total tokens for retry/canceled/errored/pending turns)',
    evidence: result.evidence,
  };
}

function estimateCompressionSavings(samples: TokenEconomyCompressionSample[]): TokenEconomyEstimate {
  if (samples.length === 0) {
    return unknownEstimate(
      'compressionSavings',
      'Compression savings',
      'tokens',
      'No original/compressed samples were provided.',
      'sum(max(0, original tokens - compressed tokens))',
    );
  }
  let tokens = 0;
  let sawTokenized = false;
  const evidence: string[] = [];
  for (const sample of samples) {
    const original = sanitizeTokenCount(sample.originalTokens)
      ?? (sample.originalText ? estimateTokensFromText(sample.originalText) : null);
    const compressed = sanitizeTokenCount(sample.compressedTokens)
      ?? (sample.compressedText ? estimateTokensFromText(sample.compressedText) : null);
    if (sample.originalTokens == null || sample.compressedTokens == null) {
      sawTokenized = sawTokenized || sample.originalText != null || sample.compressedText != null;
    }
    if (original == null || compressed == null) {
      evidence.push(`${sample.label ?? sample.id}: missing original or compressed token count`);
      continue;
    }
    const delta = Math.max(0, original - compressed);
    tokens += delta;
    evidence.push(`${sample.label ?? sample.id}: ${original} -> ${compressed} tokens (${delta} saved)`);
  }
  return {
    id: 'compressionSavings',
    label: 'Compression savings',
    value: Math.round(tokens),
    unit: 'tokens',
    confidence: sawTokenized ? 'tokenized' : 'measured',
    basis: 'Compares original and compressed instruction/prompt text or explicit token counts supplied by local callers.',
    formula: 'sum(max(0, original tokens - compressed tokens))',
    evidence,
  };
}

function estimateSkillSavings(current: SavingsPeriod, baseline: SavingsPeriod | null): TokenEconomyEstimate {
  if (current.skilledRequestCount === 0) {
    return {
      id: 'skillSavings',
      label: 'Skill savings',
      value: 0,
      unit: 'tokens',
      confidence: 'estimated',
      basis: 'No skill-tagged requests were observed in the current period.',
      formula: 'max(0, baseline avg input - skilled avg input) * skilled request count',
      evidence: ['0 current requests used skills.'],
    };
  }
  const baselineAvg = baseline?.unskilledInputAvg ?? current.unskilledInputAvg;
  if (baselineAvg == null || current.skilledInputAvg == null) {
    return unknownEstimate(
      'skillSavings',
      'Skill savings',
      'tokens',
      'Skill savings require skill-tagged requests plus a non-skill baseline with input-token data.',
      'max(0, baseline avg input - skilled avg input) * skilled request count',
    );
  }
  const value = Math.round(Math.max(0, baselineAvg - current.skilledInputAvg) * current.skilledRequestCount);
  return {
    id: 'skillSavings',
    label: 'Skill savings',
    value,
    unit: 'tokens',
    confidence: 'estimated',
    basis: 'Compares average input tokens for skill-tagged requests against non-skill baseline prompts.',
    formula: 'max(0, baseline avg input - skilled avg input) * skilled request count',
    evidence: [
      `${current.skilledRequestCount} current requests used skills.`,
      `baseline avg input ${roundOne(baselineAvg)} tokens; skilled avg input ${roundOne(current.skilledInputAvg)} tokens.`,
    ],
  };
}

function estimateHardeningSavings(current: SavingsPeriod, baseline: SavingsPeriod | null, baselineLabel?: string): TokenEconomyEstimate {
  if (!baseline) {
    return unknownEstimate(
      'hardeningSavings',
      'Hardening ROI',
      'tokens',
      'Hardening ROI requires a previous comparable period.',
      'max(0, baseline waste/request - current waste/request) * current request count',
    );
  }
  const baselineRate = baseline.wasteTokens / Math.max(1, baseline.requestCount);
  const currentRate = current.wasteTokens / Math.max(1, current.requestCount);
  const value = Math.round(Math.max(0, baselineRate - currentRate) * current.requestCount);
  return {
    id: 'hardeningSavings',
    label: 'Hardening ROI',
    value,
    unit: 'tokens',
    confidence: 'correlated',
    basis: 'Correlates reduced repeated prompts, retry waste, and compaction pressure with the previous comparable period; it does not prove causality.',
    formula: 'max(0, baseline waste/request - current waste/request) * current request count',
    evidence: [
      `${baselineLabel ?? 'baseline'} waste/request ${roundOne(baselineRate)} tokens.`,
      `current waste/request ${roundOne(currentRate)} tokens.`,
      `compactions: ${baseline.compactionCount} baseline, ${current.compactionCount} current.`,
    ],
  };
}

function estimateCallsSaved(savingsTokens: number, avgTotalTokensPerRequest: number | null): TokenEconomyEstimate {
  if (avgTotalTokensPerRequest == null || avgTotalTokensPerRequest <= 0) {
    return unknownEstimate(
      'callsSaved',
      'Calls saved',
      'calls',
      'Calls-saved estimate requires average current tokens per request.',
      'total savings tokens / average current total tokens per request',
    );
  }
  return {
    id: 'callsSaved',
    label: 'Calls saved',
    value: roundOne(savingsTokens / avgTotalTokensPerRequest),
    unit: 'calls',
    confidence: 'estimated',
    basis: 'Converts estimated token savings into avoided average-size requests.',
    formula: 'total savings tokens / average current total tokens per request',
    evidence: [`${savingsTokens} savings tokens / ${roundOne(avgTotalTokensPerRequest)} avg tokens per request.`],
  };
}

function estimateCostSavings(savingsTokens: number, ledger: TokenEconomyLedger): TokenEconomyEstimate {
  if (ledger.totals.totalTokens <= 0 || ledger.totals.costUsd <= 0) {
    return unknownEstimate(
      'costSavings',
      'Cost savings',
      'usd',
      'Cost savings require known local pricing and current token totals.',
      'total savings tokens * (current cost / current total tokens)',
    );
  }
  const usd = roundUsd(savingsTokens * (ledger.totals.costUsd / ledger.totals.totalTokens));
  return {
    id: 'costSavings',
    label: 'Cost savings',
    value: usd,
    unit: 'usd',
    confidence: 'estimated',
    basis: 'Applies the current blended local pricing rate to estimated saved tokens; no network pricing lookup is used.',
    formula: 'total savings tokens * (current cost / current total tokens)',
    evidence: [`${savingsTokens} savings tokens at current blended local rate.`],
  };
}

function estimateContextHeadroom(ledger: TokenEconomyLedger): TokenEconomyEstimate {
  const knownInputs = ledger.entries
    .map(entry => entry.inputTokens.value)
    .filter((value): value is number => value != null);
  if (knownInputs.length === 0) {
    return unknownEstimate(
      'contextHeadroom',
      'Context headroom',
      'percent',
      'Context headroom requires input-token data.',
      '100 - max(input tokens / assumed context window * 100)',
    );
  }
  const peakInput = Math.max(...knownInputs);
  const headroom = Math.max(0, Math.round(100 - (peakInput / CONTEXT_WINDOW_DEFAULT) * 100));
  return {
    id: 'contextHeadroom',
    label: 'Context headroom',
    value: headroom,
    unit: 'percent',
    confidence: 'estimated',
    basis: `Uses ${CONTEXT_WINDOW_DEFAULT.toLocaleString()} tokens as the default context-window assumption.`,
    formula: '100 - max(input tokens / assumed context window * 100)',
    evidence: [`Peak known input was ${Math.round(peakInput)} tokens.`],
  };
}

function estimateWasteScore(wasteTokens: number, totalTokens: number): TokenEconomyEstimate {
  if (totalTokens <= 0) {
    return unknownEstimate('wasteScore', 'Waste score', 'percent', 'Waste score requires current total tokens.', '100 - waste tokens / total tokens * 100');
  }
  return {
    id: 'wasteScore',
    label: 'Waste score',
    value: clampPercent(100 - (wasteTokens / totalTokens) * 100),
    unit: 'percent',
    confidence: 'estimated',
    basis: 'Higher is better; repeated-prompt and retry waste lower the score.',
    formula: '100 - waste tokens / total tokens * 100',
    evidence: [`${wasteTokens} waste tokens out of ${totalTokens} total tokens.`],
  };
}

function estimateSavingsScore(savingsTokens: number, totalTokens: number): TokenEconomyEstimate {
  if (totalTokens <= 0) {
    return unknownEstimate('savingsScore', 'Savings score', 'percent', 'Savings score requires current total tokens.', 'savings tokens / total tokens * 100');
  }
  return {
    id: 'savingsScore',
    label: 'Savings score',
    value: clampPercent((savingsTokens / totalTokens) * 100, 1),
    unit: 'percent',
    confidence: 'estimated',
    basis: 'Shows estimated recoverable tokens as a share of current token spend.',
    formula: 'savings tokens / total tokens * 100',
    evidence: [`${savingsTokens} savings tokens out of ${totalTokens} total tokens.`],
  };
}

function computeRepeatedPromptWaste(records: SavingsRequestRecord[], allowed: boolean): { tokens: number; evidence: string[] } {
  if (!allowed) return { tokens: 0, evidence: [] };
  const groups = new Map<string, SavingsRequestRecord[]>();
  for (const record of records) {
    if (!record.normalizedPrompt) continue;
    const group = groups.get(record.normalizedPrompt) ?? [];
    group.push(record);
    groups.set(record.normalizedPrompt, group);
  }
  let tokens = 0;
  const evidence: string[] = [];
  for (const group of [...groups.values()].filter(items => items.length > 1)) {
    const sorted = [...group].sort((a, b) => (a.request.timestamp ?? 0) - (b.request.timestamp ?? 0));
    const duplicateTokens = sorted.slice(1).reduce((sum, record) => sum + (record.inputTokens ?? 0), 0);
    tokens += duplicateTokens;
    evidence.push(`${shortText(sorted[0].request.messageText)} repeated ${sorted.length} times; ${Math.round(duplicateTokens)} duplicate input tokens.`);
  }
  return { tokens: Math.round(tokens), evidence: evidence.slice(0, 8) };
}

function computeRetryWaste(records: SavingsRequestRecord[]): { tokens: number; flagged: number; unknown: number; evidence: string[] } {
  let tokens = 0;
  let flagged = 0;
  let unknown = 0;
  const evidence: string[] = [];
  for (const record of records) {
    const retry = isRetryLike(record.request);
    if (!retry) {
      if (record.totalTokens == null) unknown++;
      continue;
    }
    flagged++;
    tokens += record.totalTokens ?? 0;
    evidence.push(`${record.session.workspaceName || record.session.workspaceId}: ${retry}; ${Math.round(record.totalTokens ?? 0)} tokens.`);
  }
  return { tokens: Math.round(tokens), flagged, unknown, evidence: evidence.slice(0, 8) };
}

function isRetryLike(request: SessionRequest): string | null {
  if (request.isCanceled) return 'canceled request';
  if (request.endState === 'errored') return 'errored request';
  if (request.endState === 'pending') return 'pending request';
  const text = request.messageText.toLowerCase();
  if (/\b(retry|try again|same error|still fails|still failing|failed again|fix failed|test failed|tests failed)\b/.test(text)) {
    return 'retry/failure prompt';
  }
  return null;
}

function normalizePromptForSavings(raw: string): string | null {
  const text = raw.trim();
  if (text.length < PROMPT_CLUSTER_MIN_LENGTH || text.length > 2000) return null;
  const normalized = text
    .toLowerCase()
    .replaceAll(/`[^`]*`/g, ' CODE ')
    .replaceAll(/"[^"]*"/g, ' STR ')
    .replaceAll(/'[^']*'/g, ' STR ')
    .replaceAll(/\/[\w./-]+/g, ' PATH ')
    .replaceAll(/\d+/g, ' NUM ')
    .replaceAll(/[^a-z\s]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim();
  if (!normalized || /^(continue|try again|retry|yes|no)$/.test(normalized)) return null;
  return normalized;
}

function average(values: Array<number | null>): number | null {
  const known = values.filter((value): value is number => value != null && Number.isFinite(value));
  if (known.length === 0) return null;
  return known.reduce((sum, value) => sum + value, 0) / known.length;
}

function unknownEstimate(
  id: string,
  label: string,
  unit: TokenEconomyEstimateUnit,
  basis: string,
  formula: string,
): TokenEconomyEstimate {
  return { id, label, value: null, unit, confidence: 'unknown', basis, formula, evidence: [] };
}

function valueOrZero(value: number | null): number {
  return value ?? 0;
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function clampPercent(value: number, decimals = 0): number {
  const multiplier = 10 ** decimals;
  return Math.max(0, Math.min(100, Math.round(value * multiplier) / multiplier));
}

function shortText(text: string): string {
  const trimmed = text.replaceAll(/\s+/g, ' ').trim();
  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed;
}

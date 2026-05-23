/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
  TokenEconomyConfidence,
  TokenEconomyEstimate,
  TokenEconomyLedger,
  TokenEconomyLedgerEntry,
  TokenEconomyPricingAssumptions,
  TokenEconomySavingsReport,
} from './token-economy';
import type { DateFilter } from './types/session-types';

export interface TokenEconomyDashboardFilter extends DateFilter {
  model?: string;
  workType?: string;
}

export interface TokenEconomyDashboardMetric {
  id: string;
  label: string;
  value: number | null;
  unit: 'tokens' | 'usd' | 'calls' | 'percent' | 'count';
  confidence: TokenEconomyConfidence;
  basis: string;
}

export interface TokenEconomyDashboardBucket {
  label: string;
  entries: number;
  totalTokens: number;
  costUsd: number;
  confidence: TokenEconomyConfidence;
}

export interface TokenEconomyDashboardTrendPoint {
  label: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  contextTokens: number;
  costUsd: number;
}

export interface TokenEconomyDashboardSink {
  id: string;
  sessionId: string;
  requestId: string;
  day: string | null;
  harness: string;
  model: string;
  workspaceId: string;
  workspaceName: string;
  workType: string;
  status: string;
  totalTokens: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  confidence: TokenEconomyConfidence;
  basis: string;
}

export interface TokenEconomyDashboardOpportunity {
  id: string;
  label: string;
  value: number | null;
  unit: 'tokens' | 'usd' | 'calls' | 'percent';
  confidence: TokenEconomyConfidence;
  basis: string;
  formula: string;
  evidence: string[];
  previousValue: number | null;
  delta: number | null;
}

export interface TokenEconomyDashboardData {
  generatedAt: string;
  filter: TokenEconomyDashboardFilter;
  emptyState: string | null;
  missingState: string | null;
  totals: {
    entries: number;
    completeEntries: number;
    partialEntries: number;
    missingEntries: number;
  };
  metrics: TokenEconomyDashboardMetric[];
  trend: TokenEconomyDashboardTrendPoint[];
  byHarness: TokenEconomyDashboardBucket[];
  byModel: TokenEconomyDashboardBucket[];
  byWorkspace: TokenEconomyDashboardBucket[];
  byWorkType: TokenEconomyDashboardBucket[];
  confidenceBreakdown: Array<{
    confidence: TokenEconomyConfidence;
    entries: number;
    totalTokens: number;
    pct: number;
  }>;
  topSinks: TokenEconomyDashboardSink[];
  opportunities: TokenEconomyDashboardOpportunity[];
  previousPeriod: {
    label: string | null;
    totalTokens: number | null;
    costUsd: number | null;
  };
  pricing: TokenEconomyPricingAssumptions;
  options: {
    harnesses: string[];
    models: string[];
    workspaces: Array<{ id: string; name: string }>;
    workTypes: string[];
  };
}

export function createTokenEconomyDashboard(
  ledger: TokenEconomyLedger,
  savingsReport: TokenEconomySavingsReport,
  filter: TokenEconomyDashboardFilter = {},
): TokenEconomyDashboardData {
  const entries = ledger.entries.filter(entry => matchesFilter(entry, filter));
  const totals = summarizeEntries(entries);
  const trend = buildTrend(entries);
  const last = trend.at(-1) ?? null;
  const previous = trend.length > 1 ? trend.at(-2)! : null;
  const totalConfidence = dominantConfidence(entries);
  const savingsConfidence = dominantEstimateConfidence(savingsReport);

  return {
    generatedAt: savingsReport.generatedAt,
    filter,
    emptyState: entries.length === 0 ? 'No Token Economy entries match the current filters.' : null,
    missingState: entries.length > 0 && totals.totalTokens === 0
      ? 'No measured or tokenized token counters were found. The dashboard can show request coverage, but token totals stay unknown until logs provide counters or local prompt persistence is enabled.'
      : null,
    totals: {
      entries: entries.length,
      completeEntries: entries.filter(entry => entry.status === 'complete').length,
      partialEntries: entries.filter(entry => entry.status === 'partial').length,
      missingEntries: entries.filter(entry => entry.status === 'missing' || entry.status === 'no-data').length,
    },
    metrics: [
      metric('totalTokens', 'Total Tokens', totals.totalTokens, 'tokens', totalConfidence, 'input plus output tokens for matching requests'),
      metric('inputTokens', 'Input Tokens', totals.inputTokens, 'tokens', totalConfidence, 'prompt/context input tokens for matching requests'),
      metric('outputTokens', 'Output Tokens', totals.outputTokens, 'tokens', totalConfidence, 'model output tokens for matching requests'),
      metric('contextTokens', 'Context Tokens', totals.contextTokens, 'tokens', totalConfidence, 'cache read/write tokens used as context-overhead lower bound'),
      metric('costUsd', 'Cost Estimate', roundUsd(totals.costUsd), 'usd', totals.costUsd > 0 ? totalConfidence : 'unknown', 'local static pricing table; no network pricing lookup'),
      metric('wasteScore', 'Waste Score', savingsReport.totals.wasteScore, 'percent', savingsReport.estimates.wasteScore.confidence, savingsReport.estimates.wasteScore.basis),
      metric('savingsScore', 'Savings Score', savingsReport.totals.savingsScore, 'percent', savingsReport.estimates.savingsScore.confidence, savingsReport.estimates.savingsScore.basis),
      metric('callsSaved', 'Calls Saved', savingsReport.totals.callsSaved, 'calls', savingsReport.estimates.callsSaved.confidence, savingsReport.estimates.callsSaved.basis),
      metric('savingsTokens', 'Savings Tokens', savingsReport.totals.savingsTokens, 'tokens', savingsConfidence, 'compression, skill, and hardening savings estimates'),
    ],
    trend,
    byHarness: bucketBy(entries, entry => entry.harness || 'unknown'),
    byModel: bucketBy(entries, entry => entry.model || 'unknown'),
    byWorkspace: bucketBy(entries, entry => entry.workspaceName || entry.workspaceId || 'unknown'),
    byWorkType: bucketBy(entries, entry => entry.workType || 'unknown'),
    confidenceBreakdown: buildConfidenceBreakdown(entries),
    topSinks: entries
      .slice()
      .sort((a, b) => (b.totalTokens.value ?? 0) - (a.totalTokens.value ?? 0))
      .slice(0, 10)
      .map(toSink),
    opportunities: buildOpportunities(savingsReport, previous),
    previousPeriod: {
      label: previous?.label ?? null,
      totalTokens: previous?.totalTokens ?? null,
      costUsd: previous?.costUsd ?? null,
    },
    pricing: ledger.pricingAssumptions,
    options: buildOptions(ledger.entries),
  };
}

function matchesFilter(entry: TokenEconomyLedgerEntry, filter: TokenEconomyDashboardFilter): boolean {
  if (filter.fromDate && (!entry.day || entry.day < filter.fromDate)) return false;
  if (filter.toDate && (!entry.day || entry.day > filter.toDate)) return false;
  if (filter.workspaceId && entry.workspaceId !== filter.workspaceId) return false;
  if (filter.harness && entry.harness !== filter.harness) return false;
  if (filter.model && entry.model !== filter.model) return false;
  if (filter.workType && entry.workType !== filter.workType) return false;
  return true;
}

function summarizeEntries(entries: TokenEconomyLedgerEntry[]): {
  inputTokens: number;
  outputTokens: number;
  contextTokens: number;
  totalTokens: number;
  costUsd: number;
} {
  return {
    inputTokens: Math.round(entries.reduce((sum, entry) => sum + (entry.inputTokens.value ?? 0), 0)),
    outputTokens: Math.round(entries.reduce((sum, entry) => sum + (entry.outputTokens.value ?? 0), 0)),
    contextTokens: Math.round(entries.reduce((sum, entry) => sum + (entry.contextTokens.value ?? 0), 0)),
    totalTokens: Math.round(entries.reduce((sum, entry) => sum + (entry.totalTokens.value ?? 0), 0)),
    costUsd: roundUsd(entries.reduce((sum, entry) => sum + (entry.cost.usd ?? 0), 0)),
  };
}

function metric(
  id: string,
  label: string,
  value: number | null,
  unit: TokenEconomyDashboardMetric['unit'],
  confidence: TokenEconomyConfidence,
  basis: string,
): TokenEconomyDashboardMetric {
  return { id, label, value, unit, confidence, basis };
}

function buildTrend(entries: TokenEconomyLedgerEntry[]): TokenEconomyDashboardTrendPoint[] {
  const byDay = new Map<string, TokenEconomyLedgerEntry[]>();
  for (const entry of entries) {
    const day = entry.day ?? 'unknown';
    const bucket = byDay.get(day) ?? [];
    bucket.push(entry);
    byDay.set(day, bucket);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, bucket]) => {
      const totals = summarizeEntries(bucket);
      return { label, ...totals };
    });
}

function bucketBy(entries: TokenEconomyLedgerEntry[], keyFn: (entry: TokenEconomyLedgerEntry) => string): TokenEconomyDashboardBucket[] {
  const buckets = new Map<string, TokenEconomyLedgerEntry[]>();
  for (const entry of entries) {
    const key = keyFn(entry);
    const bucket = buckets.get(key) ?? [];
    bucket.push(entry);
    buckets.set(key, bucket);
  }
  return [...buckets.entries()]
    .map(([label, bucket]) => {
      const totals = summarizeEntries(bucket);
      return {
        label,
        entries: bucket.length,
        totalTokens: totals.totalTokens,
        costUsd: totals.costUsd,
        confidence: dominantConfidence(bucket),
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens || b.entries - a.entries)
    .slice(0, 12);
}

function buildConfidenceBreakdown(entries: TokenEconomyLedgerEntry[]): TokenEconomyDashboardData['confidenceBreakdown'] {
  const totalTokens = Math.max(1, entries.reduce((sum, entry) => sum + (entry.totalTokens.value ?? 0), 0));
  const order: TokenEconomyConfidence[] = ['measured', 'tokenized', 'estimated', 'correlated', 'unknown'];
  return order.map(confidence => {
    const bucket = entries.filter(entry => entry.totalTokens.confidence === confidence);
    const tokens = Math.round(bucket.reduce((sum, entry) => sum + (entry.totalTokens.value ?? 0), 0));
    return {
      confidence,
      entries: bucket.length,
      totalTokens: tokens,
      pct: Math.round((tokens / totalTokens) * 1000) / 10,
    };
  });
}

function toSink(entry: TokenEconomyLedgerEntry): TokenEconomyDashboardSink {
  return {
    id: entry.id,
    sessionId: entry.sessionId,
    requestId: entry.requestId,
    day: entry.day,
    harness: entry.harness,
    model: entry.model,
    workspaceId: entry.workspaceId,
    workspaceName: entry.workspaceName,
    workType: entry.workType,
    status: entry.status,
    totalTokens: entry.totalTokens.value,
    inputTokens: entry.inputTokens.value,
    outputTokens: entry.outputTokens.value,
    costUsd: entry.cost.usd,
    confidence: entry.totalTokens.confidence,
    basis: entry.totalTokens.basis,
  };
}

function buildOpportunities(
  report: TokenEconomySavingsReport,
  previous: TokenEconomyDashboardTrendPoint | null,
): TokenEconomyDashboardOpportunity[] {
  const estimates: TokenEconomyEstimate[] = [
    report.estimates.repeatedPromptWaste,
    report.estimates.retryWaste,
    report.estimates.compressionSavings,
    report.estimates.skillSavings,
    report.estimates.hardeningSavings,
    report.estimates.callsSaved,
    report.estimates.costSavings,
    report.estimates.contextHeadroom,
    report.estimates.wasteScore,
    report.estimates.savingsScore,
  ];
  return estimates
    .map(estimate => ({
      id: estimate.id,
      label: estimate.label,
      value: estimate.value,
      unit: estimate.unit,
      confidence: estimate.confidence,
      basis: estimate.basis,
      formula: estimate.formula,
      evidence: estimate.evidence,
      previousValue: previous && estimate.unit === 'tokens' ? previous.totalTokens : null,
      delta: previous && estimate.unit === 'tokens' && estimate.value != null ? estimate.value - previous.totalTokens : null,
    }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
}

function buildOptions(entries: TokenEconomyLedgerEntry[]): TokenEconomyDashboardData['options'] {
  const workspaceMap = new Map<string, string>();
  for (const entry of entries) {
    workspaceMap.set(entry.workspaceId, entry.workspaceName || entry.workspaceId);
  }
  return {
    harnesses: uniqueSorted(entries.map(entry => entry.harness)),
    models: uniqueSorted(entries.map(entry => entry.model)),
    workspaces: [...workspaceMap.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    workTypes: uniqueSorted(entries.map(entry => entry.workType)),
  };
}

function dominantConfidence(entries: TokenEconomyLedgerEntry[]): TokenEconomyConfidence {
  const order: TokenEconomyConfidence[] = ['measured', 'tokenized', 'estimated', 'correlated', 'unknown'];
  for (const confidence of order) {
    if (entries.some(entry => entry.totalTokens.confidence === confidence && entry.totalTokens.value != null)) {
      return confidence;
    }
  }
  return 'unknown';
}

function dominantEstimateConfidence(report: TokenEconomySavingsReport): TokenEconomyConfidence {
  const values = [
    report.estimates.compressionSavings,
    report.estimates.skillSavings,
    report.estimates.hardeningSavings,
  ].filter(estimate => estimate.value != null && estimate.value > 0);
  if (values.length === 0) return 'unknown';
  const order: TokenEconomyConfidence[] = ['measured', 'tokenized', 'estimated', 'correlated', 'unknown'];
  return order.find(confidence => values.some(estimate => estimate.confidence === confidence)) ?? 'unknown';
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function roundUsd(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

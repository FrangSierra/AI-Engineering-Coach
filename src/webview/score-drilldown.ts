/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { DateFilter } from '../core/types';
import { COLORS } from './shared';
import { html, type ComponentChildren } from './render';

export interface ScoreHistoryPoint {
  label: string;
  value: number;
}

export interface ScoreHistorySummary {
  current: ScoreHistoryPoint;
  previous: ScoreHistoryPoint | null;
  delta: number;
  direction: 'improving' | 'worsening' | 'stable';
  history: ScoreHistoryPoint[];
}

export interface ComparablePeriodFilters {
  current: { fromDate: string; toDate: string };
  previous: Required<Pick<DateFilter, 'fromDate' | 'toDate'>> & Pick<DateFilter, 'workspaceId' | 'harness' | 'toolProfile'>;
  spanDays: number;
}

export interface DrilldownMetric {
  label: string;
  value: string;
  accent?: string;
}

export interface ScoreDrilldownModel {
  testId: string;
  title: string;
  subtitle: string;
  metrics: DrilldownMetric[];
  historyTitle?: string;
  history: ScoreHistoryPoint[];
  evidenceTitle?: string;
  evidence: string[];
  emptyEvidence?: string;
}

function parseIsoDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1));
}

function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function toIsoDate(date: Date): string {
  return startOfDay(date).toISOString().slice(0, 10);
}

function safeHistoryPoint(label: string, value: number): ScoreHistoryPoint {
  return {
    label,
    value: Number.isFinite(value) ? Math.round(value) : 0,
  };
}

export function summarizeScoreHistory(
  labels: string[],
  values: number[],
  fallbackCurrent: ScoreHistoryPoint,
  limit = 8,
): ScoreHistorySummary {
  const history = labels
    .map((label, index) => safeHistoryPoint(label, values[index] ?? 0))
    .filter(point => point.label.length > 0)
    .slice(-limit);

  const current = history.at(-1) ?? safeHistoryPoint(fallbackCurrent.label, fallbackCurrent.value);
  const previous = history.length >= 2 ? history.at(-2) ?? null : null;
  const delta = previous ? current.value - previous.value : 0;
  const direction = delta > 0 ? 'improving' : delta < 0 ? 'worsening' : 'stable';

  return {
    current,
    previous,
    delta,
    direction,
    history,
  };
}

export function buildComparablePeriodFilters(
  filter: DateFilter,
  now = new Date(),
  fallbackDays = 30,
): ComparablePeriodFilters {
  const currentEnd = filter.toDate ? parseIsoDate(filter.toDate) : startOfDay(now);
  const currentStart = filter.fromDate
    ? parseIsoDate(filter.fromDate)
    : addDays(currentEnd, -(Math.max(1, fallbackDays) - 1));

  const normalizedEnd = startOfDay(currentEnd);
  const normalizedStart = startOfDay(currentStart > currentEnd ? currentEnd : currentStart);
  const spanDays = Math.max(1, Math.round((normalizedEnd.getTime() - normalizedStart.getTime()) / 86_400_000) + 1);
  const previousEnd = addDays(normalizedStart, -1);
  const previousStart = addDays(previousEnd, -(spanDays - 1));

  return {
    current: {
      fromDate: toIsoDate(normalizedStart),
      toDate: toIsoDate(normalizedEnd),
    },
    previous: {
      fromDate: toIsoDate(previousStart),
      toDate: toIsoDate(previousEnd),
      workspaceId: filter.workspaceId,
      harness: filter.harness,
      toolProfile: filter.toolProfile,
    },
    spanDays,
  };
}

function metricCard(metric: DrilldownMetric): ComponentChildren {
  return html`<div style="padding:10px 12px;border-radius:8px;background:var(--bg-secondary, #0d1117);border:1px solid rgba(240,246,252,0.06);">
    <div style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">${metric.label}</div>
    <div style=${'font-size:18px;font-weight:700;color:' + (metric.accent || 'var(--text-primary, #e6edf3)') + ';'}>${metric.value}</div>
  </div>`;
}

function historyChip(point: ScoreHistoryPoint): ComponentChildren {
  return html`<div style="padding:8px 10px;border-radius:999px;background:rgba(88,166,255,0.08);border:1px solid rgba(88,166,255,0.18);display:flex;align-items:center;gap:8px;">
    <span style="font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;">${point.label}</span>
    <span style="font-size:12px;font-weight:600;color:var(--text-primary, #e6edf3);">${point.value}</span>
  </div>`;
}

export function renderScoreDrilldown(model: ScoreDrilldownModel): ComponentChildren {
  return html`<div
    data-score-drilldown=${model.testId}
    style="margin-top:12px;padding:16px;border-radius:12px;background:linear-gradient(180deg, rgba(88,166,255,0.08), rgba(13,17,23,0.92));border:1px solid rgba(88,166,255,0.18);"
  >
    <div style="display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-bottom:12px;">
      <div>
        <div style="font-size:15px;font-weight:700;color:var(--text-primary, #e6edf3);">${model.title}</div>
        <div style="font-size:12px;color:var(--text-muted);line-height:1.45;max-width:760px;">${model.subtitle}</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:14px;">
      ${model.metrics.map(metric => metricCard(metric))}
    </div>
    <div style="display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px;align-items:start;">
      <div>
        <div style="font-size:11px;font-weight:600;color:${COLORS.blue};text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">${model.historyTitle || 'Recent history'}</div>
        ${model.history.length > 0
          ? html`<div style="display:flex;gap:8px;flex-wrap:wrap;">${model.history.map(point => historyChip(point))}</div>`
          : html`<div style="font-size:12px;color:var(--text-muted);">No historical score points yet.</div>`}
      </div>
      <div>
        <div style="font-size:11px;font-weight:600;color:${COLORS.blue};text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">${model.evidenceTitle || 'Underlying evidence'}</div>
        ${model.evidence.length > 0
          ? html`<div style="display:flex;flex-direction:column;gap:6px;">${model.evidence.map(item => html`<div style="font-size:12px;color:var(--text-secondary, #c9d1d9);line-height:1.45;">• ${item}</div>`)}</div>`
          : html`<div style="font-size:12px;color:var(--text-muted);">${model.emptyEvidence || 'No evidence captured for this score yet.'}</div>`}
      </div>
    </div>
  </div>`;
}

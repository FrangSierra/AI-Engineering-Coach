/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { DateFilter } from '../core/types';
import type {
  TokenEconomyDashboardData,
  TokenEconomyDashboardMetric,
  TokenEconomyDashboardOpportunity,
  TokenEconomyDashboardSink,
} from '../core/token-economy-dashboard';
import { formatMoney, formatNum, rpc } from './shared';
import { html, render, type ComponentChildren } from './render';

let activeModel = '';
let activeWorkType = '';
let activeOpportunityId = '';
let activeSinkId = '';

export async function renderTokenEconomy(container: HTMLElement, currentFilter: DateFilter): Promise<void> {
  const params = {
    ...currentFilter,
    ...(activeModel ? { model: activeModel } : {}),
    ...(activeWorkType ? { workType: activeWorkType } : {}),
  };
  const data = await rpc<TokenEconomyDashboardData>('getTokenEconomyDashboard', params);
  if (!activeOpportunityId) activeOpportunityId = data.opportunities[0]?.id ?? '';
  if (!activeSinkId) activeSinkId = data.topSinks[0]?.id ?? '';

  render(html`
    <div class="token-economy-page">
      <div class="token-economy-header">
        <div>
          <h2>Token Economy</h2>
          <p>Local token usage, cost, waste, savings, and confidence labels from parsed session logs.</p>
        </div>
        <div class="token-economy-generated">Generated ${new Date(data.generatedAt).toLocaleString()}</div>
      </div>

      <div class="token-economy-controls">
        <label>
          Model
          <select id="tokenModelFilter">
            <option value="">All models</option>
            ${data.options.models.map(model => html`<option value=${model} selected=${activeModel === model}>${model}</option>`)}
          </select>
        </label>
        <label>
          Work type
          <select id="tokenWorkTypeFilter">
            <option value="">All work types</option>
            ${data.options.workTypes.map(workType => html`<option value=${workType} selected=${activeWorkType === workType}>${workType}</option>`)}
          </select>
        </label>
        ${renderPricingControls(data)}
      </div>

      <div class="token-economy-notice">
        Pricing uses local static assumptions only. No network pricing lookup. Prompt-text repeated-prompt analysis stays disabled by default.
      </div>

      ${data.emptyState && html`<div class="token-economy-state">${data.emptyState}</div>`}
      ${data.missingState && html`<div class="token-economy-state warning">${data.missingState}</div>`}

      <div class="token-metric-grid">
        ${data.metrics.map(renderMetric)}
      </div>

      <div class="token-economy-grid">
        <section class="token-panel token-wide">
          <div class="token-panel-head">
            <h3>Usage Trend</h3>
            <span>${data.trend.length} day${data.trend.length === 1 ? '' : 's'}</span>
          </div>
          ${renderTrend(data)}
        </section>

        <section class="token-panel">
          <div class="token-panel-head">
            <h3>Measured vs Estimated</h3>
            <span>${data.totals.completeEntries}/${data.totals.entries} complete</span>
          </div>
          ${renderConfidence(data)}
        </section>

        <section class="token-panel">
          <div class="token-panel-head">
            <h3>Cost by Model</h3>
            <span>${formatMoney(data.byModel.reduce((sum, item) => sum + item.costUsd, 0))}</span>
          </div>
          ${renderBuckets(data.byModel)}
        </section>
      </div>

      <div class="token-economy-grid">
        <section class="token-panel token-wide">
          <div class="token-panel-head">
            <h3>Top Token Sinks</h3>
            <span>${data.topSinks.length} requests</span>
          </div>
          ${renderSinks(data)}
        </section>

        <section class="token-panel">
          <div class="token-panel-head">
            <h3>Top Savings Opportunities</h3>
            <span>drilldowns</span>
          </div>
          ${renderOpportunities(data)}
        </section>
      </div>

      <section class="token-panel">
        <div class="token-panel-head">
          <h3>Savings History</h3>
          <span>${data.previousPeriod.label ?? 'No previous period'}</span>
        </div>
        <div class="token-history">
          <div><strong>Previous period tokens</strong><span>${formatMaybe(data.previousPeriod.totalTokens, 'tokens')}</span></div>
          <div><strong>Previous period cost</strong><span>${data.previousPeriod.costUsd == null ? 'unknown' : formatMoney(data.previousPeriod.costUsd)}</span></div>
          <div><strong>Current period tokens</strong><span>${formatNum(metricValue(data, 'totalTokens'))}</span></div>
        </div>
      </section>
    </div>
  `, container);

  wireControls(container, currentFilter);
}

function renderMetric(metric: TokenEconomyDashboardMetric): ComponentChildren {
  return html`
    <div class="token-metric-card" data-token-metric=${metric.id}>
      <div class="token-confidence ${metric.confidence}">${metric.confidence}</div>
      <div class="token-metric-value">${formatMetric(metric)}</div>
      <div class="token-metric-label">${metric.label}</div>
      <div class="token-metric-basis">${metric.basis}</div>
    </div>
  `;
}

function renderPricingControls(data: TokenEconomyDashboardData): ComponentChildren {
  const models = data.pricing.modelsWithKnownPricing;
  const selected = models.includes(activeModel) ? activeModel : models[0] ?? '';
  const rates = selected ? data.pricing.ratesUsdPerMillion[selected] : null;
  return html`
    <div class="token-pricing-controls">
      <label>
        Local price model
        <select id="tokenPriceModel">
          ${models.length === 0 && html`<option value="">No local price table match</option>`}
          ${models.map(model => html`<option value=${model} selected=${selected === model}>${model}</option>`)}
        </select>
      </label>
      <label>
        Input / 1M
        <input id="tokenInputRate" type="number" min="0" step="0.01" value=${rates?.input ?? 0} />
      </label>
      <label>
        Output / 1M
        <input id="tokenOutputRate" type="number" min="0" step="0.01" value=${rates?.output ?? 0} />
      </label>
      <div id="tokenPricingPreview" class="token-pricing-preview">What-if local cost: ${formatMoney(metricValue(data, 'costUsd'))}</div>
    </div>
  `;
}

function renderTrend(data: TokenEconomyDashboardData): ComponentChildren {
  if (data.trend.length === 0) return html`<div class="token-empty-inline">No trend data.</div>`;
  const max = Math.max(1, ...data.trend.map(point => point.totalTokens));
  return html`
    <div class="token-trend" data-token-chart="usage-trend">
      ${data.trend.map(point => html`
        <div class="token-trend-row">
          <span>${point.label}</span>
          <div class="token-trend-track">
            <div class="token-trend-fill" style=${`width:${Math.max(2, (point.totalTokens / max) * 100)}%`}></div>
          </div>
          <strong>${formatNum(point.totalTokens)}</strong>
        </div>
      `)}
    </div>
  `;
}

function renderConfidence(data: TokenEconomyDashboardData): ComponentChildren {
  return html`
    <div class="token-confidence-list">
      ${data.confidenceBreakdown.map(bucket => html`
        <div class="token-confidence-row">
          <span class=${`token-confidence ${bucket.confidence}`}>${bucket.confidence}</span>
          <div class="token-trend-track"><div class="token-trend-fill muted" style=${`width:${Math.max(0, bucket.pct)}%`}></div></div>
          <strong>${bucket.pct}%</strong>
          <small>${bucket.entries} entries</small>
        </div>
      `)}
    </div>
  `;
}

function renderBuckets(items: TokenEconomyDashboardData['byModel']): ComponentChildren {
  if (items.length === 0) return html`<div class="token-empty-inline">No model buckets.</div>`;
  const max = Math.max(1, ...items.map(item => item.totalTokens));
  return html`
    <div class="token-bucket-list">
      ${items.map(item => html`
        <div class="token-bucket-row">
          <div>
            <strong>${item.label}</strong>
            <span>${item.entries} entries · ${item.confidence}</span>
          </div>
          <div class="token-trend-track"><div class="token-trend-fill cost" style=${`width:${Math.max(2, (item.totalTokens / max) * 100)}%`}></div></div>
          <span>${formatMoney(item.costUsd)}</span>
        </div>
      `)}
    </div>
  `;
}

function renderSinks(data: TokenEconomyDashboardData): ComponentChildren {
  const selected = data.topSinks.find(sink => sink.id === activeSinkId) ?? data.topSinks[0];
  if (!selected) return html`<div class="token-empty-inline">No token sinks.</div>`;
  return html`
    <div class="token-sink-layout">
      <table class="token-sink-table">
        <thead><tr><th>Request</th><th>Model</th><th>Workspace</th><th>Tokens</th><th>Confidence</th></tr></thead>
        <tbody>
          ${data.topSinks.map(sink => html`
            <tr>
              <td><button class="token-link-btn" data-token-sink=${sink.id}>${sink.day ?? 'unknown'} · ${sink.workType || 'unknown'}</button></td>
              <td>${sink.model}</td>
              <td>${sink.workspaceName}</td>
              <td>${formatMaybe(sink.totalTokens, 'tokens')}</td>
              <td><span class=${`token-confidence ${sink.confidence}`}>${sink.confidence}</span></td>
            </tr>
          `)}
        </tbody>
      </table>
      <div class="token-detail" data-token-detail="sink">
        <h4>${selected.model} request detail</h4>
        <p>${selected.basis}</p>
        <div class="token-detail-grid">
          <span>Input</span><strong>${formatMaybe(selected.inputTokens, 'tokens')}</strong>
          <span>Output</span><strong>${formatMaybe(selected.outputTokens, 'tokens')}</strong>
          <span>Cost</span><strong>${selected.costUsd == null ? 'unknown' : formatMoney(selected.costUsd)}</strong>
          <span>Status</span><strong>${selected.status}</strong>
        </div>
      </div>
    </div>
  `;
}

function renderOpportunities(data: TokenEconomyDashboardData): ComponentChildren {
  const selected = data.opportunities.find(item => item.id === activeOpportunityId) ?? data.opportunities[0];
  if (!selected) return html`<div class="token-empty-inline">No savings opportunities.</div>`;
  return html`
    <div class="token-opportunity-list">
      ${data.opportunities.slice(0, 8).map(item => html`
        <button class=${`token-opportunity${selected.id === item.id ? ' active' : ''}`} data-token-opportunity=${item.id}>
          <span>${item.label}</span>
          <strong>${formatOpportunityValue(item)}</strong>
          <em>${item.confidence}</em>
        </button>
      `)}
    </div>
    <div class="token-detail" data-token-detail="opportunity">
      <h4>${selected.label}</h4>
      <p>${selected.basis}</p>
      <div class="token-formula">${selected.formula}</div>
      <div class="token-detail-grid">
        <span>Current</span><strong>${formatOpportunityValue(selected)}</strong>
        <span>Previous comparable</span><strong>${formatMaybe(selected.previousValue, selected.unit)}</strong>
        <span>Delta</span><strong>${selected.delta == null ? 'unknown' : formatMaybe(selected.delta, selected.unit)}</strong>
        <span>Confidence</span><strong>${selected.confidence}</strong>
      </div>
      <ul>
        ${(selected.evidence.length > 0 ? selected.evidence : ['No direct evidence available for this estimate.']).map(item => html`<li>${item}</li>`)}
      </ul>
      <div class="token-privacy-note">Privacy limit: raw prompts, responses, exact timestamps, and local identifiers are not needed for this drilldown.</div>
    </div>
  `;
}

function wireControls(container: HTMLElement, currentFilter: DateFilter): void {
  container.querySelector<HTMLSelectElement>('#tokenModelFilter')?.addEventListener('change', (event) => {
    activeModel = (event.currentTarget as HTMLSelectElement).value;
    void renderTokenEconomy(container, currentFilter);
  });
  container.querySelector<HTMLSelectElement>('#tokenWorkTypeFilter')?.addEventListener('change', (event) => {
    activeWorkType = (event.currentTarget as HTMLSelectElement).value;
    void renderTokenEconomy(container, currentFilter);
  });
  for (const button of container.querySelectorAll<HTMLButtonElement>('[data-token-opportunity]')) {
    button.addEventListener('click', () => {
      activeOpportunityId = button.dataset.tokenOpportunity ?? '';
      void renderTokenEconomy(container, currentFilter);
    });
  }
  for (const button of container.querySelectorAll<HTMLButtonElement>('[data-token-sink]')) {
    button.addEventListener('click', () => {
      activeSinkId = button.dataset.tokenSink ?? '';
      void renderTokenEconomy(container, currentFilter);
    });
  }
  for (const input of container.querySelectorAll<HTMLInputElement>('#tokenInputRate, #tokenOutputRate')) {
    input.addEventListener('input', () => updatePricingPreview(container));
  }
  updatePricingPreview(container);
}

function updatePricingPreview(container: HTMLElement): void {
  const preview = container.querySelector<HTMLElement>('#tokenPricingPreview');
  const input = Number(container.querySelector<HTMLInputElement>('#tokenInputRate')?.value ?? 0);
  const output = Number(container.querySelector<HTMLInputElement>('#tokenOutputRate')?.value ?? 0);
  const tokenMetric = container.querySelector<HTMLElement>('[data-token-metric="totalTokens"] .token-metric-value')?.textContent ?? '0';
  const totalTokens = parseMetricText(tokenMetric);
  const blended = Number.isFinite(input) && Number.isFinite(output)
    ? (totalTokens / 1_000_000) * ((input + output) / 2)
    : 0;
  if (preview) preview.textContent = `What-if local cost: ${formatMoney(blended)}`;
}

function parseMetricText(text: string): number {
  const value = Number(text.replace(/[$,%]/g, '').replace(/[A-Za-z]/g, ''));
  if (!Number.isFinite(value)) return 0;
  if (text.includes('M')) return value * 1_000_000;
  if (text.includes('K')) return value * 1_000;
  return value;
}

function metricValue(data: TokenEconomyDashboardData, id: string): number {
  const value = data.metrics.find(metric => metric.id === id)?.value;
  return typeof value === 'number' ? value : 0;
}

function formatMetric(metric: TokenEconomyDashboardMetric): string {
  if (metric.value == null) return 'unknown';
  return formatMaybe(metric.value, metric.unit);
}

function formatOpportunityValue(item: TokenEconomyDashboardOpportunity): string {
  return formatMaybe(item.value, item.unit);
}

function formatMaybe(value: number | null, unit: string): string {
  if (value == null) return 'unknown';
  if (unit === 'usd') return formatMoney(value);
  if (unit === 'percent') return `${Math.round(value)}%`;
  if (unit === 'calls') return `${value.toFixed(value % 1 === 0 ? 0 : 1)} calls`;
  return formatNum(value);
}

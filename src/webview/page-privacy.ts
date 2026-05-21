/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { isBrowserRuntime } from './app-client';
import { html, render } from './render';

interface PrivacySettings {
  fullPromptPersistence: boolean;
}

interface PrivacyInventory {
  offlineMode: true;
  network: {
    default: string;
    mvpUploads: string;
  };
  readLocations: string[];
  writeLocations: Record<string, string>;
  controls: {
    clearCache: boolean;
    redactedExport: boolean;
    fullPromptPersistence: boolean;
  };
  forbiddenUploads: string[];
}

interface PrivacyExport {
  exportedAt: string;
  offlineMode: true;
  totals: {
    sessions: number;
    requests: number;
    workspaces: number;
    harnesses: string[];
  };
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = init?.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
    ? init.headers
    : {};
  const response = await fetch(path, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}

function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function renderPathList(paths: string[]) {
  if (paths.length === 0) {
    return html`<li class="privacy-path-row"><span>No configured log paths found</span></li>`;
  }
  return paths.map(path => html`<li class="privacy-path-row"><code>${path}</code></li>`);
}

export async function renderPrivacy(container: HTMLElement): Promise<void> {
  if (!isBrowserRuntime()) {
    render(html`
      <div class="privacy-page">
        <h2>Privacy</h2>
        <div class="privacy-card">Privacy controls are available in localhost mode.</div>
      </div>`, container);
    return;
  }

  render(html`<div class="loading-spinner" style="margin:40px auto;"></div>`, container);

  const [inventoryResponse, settingsResponse] = await Promise.all([
    apiJson<{ inventory: PrivacyInventory }>('/api/privacy/inventory'),
    apiJson<{ settings: PrivacySettings }>('/api/privacy/settings'),
  ]);
  let inventory = inventoryResponse.inventory;
  let settings = settingsResponse.settings;

  const draw = (status = ''): void => {
    const writeRows = Object.entries(inventory.writeLocations);
    render(html`
      <div class="privacy-page">
        <div class="page-header">
          <div>
            <h2 class="page-title">Privacy</h2>
            <p class="page-subtitle">Local reads, local writes, offline controls.</p>
          </div>
          <div class="privacy-status ${inventory.offlineMode ? 'ok' : 'warn'}">${inventory.offlineMode ? 'Offline' : 'Online'}</div>
        </div>

        <div class="stat-grid">
          <div class="stat-card"><div class="stat-label">Network</div><div class="stat-value">${inventory.network.default}</div></div>
          <div class="stat-card"><div class="stat-label">MVP Uploads</div><div class="stat-value">${inventory.network.mvpUploads}</div></div>
          <div class="stat-card"><div class="stat-label">Read Paths</div><div class="stat-value">${String(inventory.readLocations.length)}</div></div>
          <div class="stat-card"><div class="stat-label">Write Files</div><div class="stat-value">${String(writeRows.length)}</div></div>
        </div>

        <section class="privacy-grid">
          <div class="privacy-card">
            <h3>Read Locations</h3>
            <ul class="privacy-path-list">${renderPathList(inventory.readLocations)}</ul>
          </div>
          <div class="privacy-card">
            <h3>Write Locations</h3>
            <ul class="privacy-path-list">
              ${writeRows.map(([label, path]) => html`<li class="privacy-path-row"><span>${label}</span><code>${path}</code></li>`)}
            </ul>
          </div>
        </section>

        <section class="privacy-card">
          <h3>Controls</h3>
          <div class="privacy-control-row">
            <div>
              <strong>Full prompt persistence</strong>
              <p>When off, local exports and app-owned persistent state redact prompt and response text.</p>
            </div>
            <label class="experiment-toggle">
              <input id="privacy-full-prompt-toggle" type="checkbox" checked=${settings.fullPromptPersistence || undefined} />
              <span class="toggle-slider"></span>
              <span class="toggle-label">${settings.fullPromptPersistence ? 'On' : 'Off'}</span>
            </label>
          </div>
          <div class="privacy-actions">
            <button class="privacy-btn secondary" id="privacy-clear-cache">Clear Cache</button>
            <button class="privacy-btn primary" id="privacy-export">Download Redacted Export</button>
          </div>
          <div class="privacy-status-line" id="privacy-status-line">${status}</div>
        </section>

        <section class="privacy-card">
          <h3>Never Uploaded In MVP</h3>
          <div class="privacy-pill-list">
            ${inventory.forbiddenUploads.map(item => html`<span class="privacy-pill">${item}</span>`)}
          </div>
        </section>
      </div>`, container);

    document.getElementById('privacy-full-prompt-toggle')?.addEventListener('change', async (event) => {
      const checked = (event.target as HTMLInputElement).checked;
      const result = await apiJson<{ settings: PrivacySettings }>('/api/privacy/settings', {
        method: 'POST',
        body: JSON.stringify({ settings: { fullPromptPersistence: checked } }),
      });
      settings = result.settings;
      const nextInventory = await apiJson<{ inventory: PrivacyInventory }>('/api/privacy/inventory');
      inventory = nextInventory.inventory;
      draw('Privacy settings saved.');
    });

    document.getElementById('privacy-clear-cache')?.addEventListener('click', async () => {
      await apiJson<{ cleared: boolean }>('/api/cache/clear', { method: 'POST', body: '{}' });
      draw('Cache cleared. Reload data to repopulate local analytics.');
    });

    document.getElementById('privacy-export')?.addEventListener('click', async () => {
      const result = await apiJson<{ export: PrivacyExport }>('/api/privacy/export');
      downloadJson(`ai-engineer-coach-redacted-${result.export.exportedAt.slice(0, 10)}.json`, result.export);
      draw('Redacted export downloaded.');
    });
  };

  draw();
}

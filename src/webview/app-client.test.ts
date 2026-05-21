/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(async () => {
  vi.resetModules();
  vi.useRealTimers();
  window.localStorage.clear();
  const { resetAppClient } = await import('./app-client');
  resetAppClient();
});

describe('app-client', () => {
  it('resolves RPC responses through the VS Code bridge', async () => {
    const messages: Record<string, unknown>[] = [];
    const state = { ready: true };
    const api = {
      postMessage(message: unknown) {
        messages.push(message as Record<string, unknown>);
      },
      getState() {
        return state;
      },
      setState() {
        // noop
      },
    };

    const { createVsCodeAppClient } = await import('./app-client');
    const client = createVsCodeAppClient(api);

    const request = client.request<{ ok: boolean }>('getStats', { scope: 'all' });
    const outbound = messages[0];
    window.dispatchEvent(new MessageEvent('message', {
      data: { type: 'response', id: outbound.id, data: { ok: true } },
    }));

    await expect(request).resolves.toEqual({ ok: true });
    expect(outbound).toMatchObject({
      type: 'request',
      method: 'getStats',
      params: { scope: 'all' },
    });
  });

  it('lets shared RPC and state helpers delegate to an injected client', async () => {
    const request = vi.fn().mockResolvedValue({ totalSessions: 7 });
    const getState = vi.fn().mockReturnValue({ existing: 'value' });
    const setState = vi.fn();
    const addMessageListener = vi.fn().mockReturnValue(() => {});

    const shared = await import('./shared');
    shared.setAppClient({
      request,
      getState,
      setState,
      addMessageListener,
    });

    await expect(shared.rpc('getStats', { sample: true })).resolves.toEqual({ totalSessions: 7 });
    shared.mergeViewState({ next: 'state' });

    expect(request).toHaveBeenCalledWith('getStats', { sample: true });
    expect(setState).toHaveBeenCalledWith({ existing: 'value', next: 'state' });
  });

  it('routes progress and data-ready events through the active client listener', async () => {
    let listener: ((message: Record<string, unknown>) => void) | undefined;
    const shared = await import('./shared');

    shared.setAppClient({
      request: vi.fn(),
      getState: vi.fn().mockReturnValue(null),
      setState: vi.fn(),
      addMessageListener: vi.fn((nextListener) => {
        listener = nextListener;
        return () => {};
      }),
    });

    const onProgress = vi.fn();
    const onDataReady = vi.fn();
    shared.initMessageListener(onProgress, onDataReady);

    listener?.({ type: 'progress', phase: 2, pct: 50, detail: 'Scanning' });
    listener?.({ type: 'dataReady', currentWorkspace: 'workspace-a' });

    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({
      phase: 2,
      pct: 50,
      detail: 'Scanning',
    }));
    expect(onDataReady).toHaveBeenCalledWith('workspace-a');
  });

  it('uses fetch for browser RPC requests', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { totalSessions: 3 } }),
    });

    const { createBrowserAppClient } = await import('./app-client');
    const client = createBrowserAppClient({ rpcPath: '/api/rpc', fetchFn });

    await expect(client.request('getStats', { harness: 'Codex' })).resolves.toEqual({ totalSessions: 3 });
    expect(fetchFn).toHaveBeenCalledWith('/api/rpc', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ method: 'getStats', params: { harness: 'Codex' } }),
    });
  });

  it('signals dataReady automatically for the browser shell', async () => {
    vi.useFakeTimers();
    const fetchFnMock = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url) === '/api/view-state') {
        return {
          ok: true,
          json: async () => ({ state: {} }),
        };
      }
      return {
        ok: true,
        json: async () => ({}),
      };
    });
    const fetchFn = fetchFnMock as unknown as typeof fetch;
    const { createBrowserAppClient } = await import('./app-client');
    const listener = vi.fn();

    createBrowserAppClient({ fetchFn }).addMessageListener(listener);
    await vi.runOnlyPendingTimersAsync();

    expect(fetchFnMock).toHaveBeenCalledWith('/api/reload', { method: 'POST' });
    expect(fetchFnMock).toHaveBeenCalledWith('/api/view-state', { method: 'GET' });
    expect(listener).toHaveBeenCalledWith({ type: 'dataReady', currentWorkspace: '' });
    vi.useRealTimers();
  });

  it('hydrates persisted learning and achievement state before dataReady', async () => {
    vi.useFakeTimers();
    window.localStorage.setItem('ai-engineer-coach:view-state', JSON.stringify({ uiTab: 'achievements' }));
    const fetchFnMock = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url) === '/api/view-state') {
        return {
          ok: true,
          json: async () => ({
            state: {
              learningState: { xp: 25, solved: 2, cachedQuizKey: 'q:ts' },
              achievementState: { unlockDates: { 'ten-k-requests': 123 } },
              ignored: 'drop-me',
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({}),
      };
    });
    const fetchFn = fetchFnMock as unknown as typeof fetch;
    const { createBrowserAppClient } = await import('./app-client');
    const client = createBrowserAppClient({ fetchFn });

    client.addMessageListener(() => {});
    await vi.runOnlyPendingTimersAsync();

    expect(client.getState()).toEqual({
      uiTab: 'achievements',
      learningState: { xp: 25, solved: 2, cachedQuizKey: 'q:ts' },
      achievementState: { unlockDates: { 'ten-k-requests': 123 } },
    });
    vi.useRealTimers();
  });

  it('persists only learning and achievement state back to the local app store', async () => {
    vi.useFakeTimers();
    const fetchFnMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ state: {} }),
    }));
    const fetchFn = fetchFnMock as unknown as typeof fetch;
    const { createBrowserAppClient } = await import('./app-client');
    const client = createBrowserAppClient({ fetchFn });

    client.setState({
      uiTab: 'learning',
      learningState: { xp: 15, solved: 1 },
      achievementState: { unlockDates: { streak: 123 } },
    });
    await vi.runOnlyPendingTimersAsync();

    expect(fetchFnMock).toHaveBeenCalledWith('/api/view-state', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        state: {
          learningState: { xp: 15, solved: 1 },
          achievementState: { unlockDates: { streak: 123 } },
        },
      }),
    });
    vi.useRealTimers();
  });
});

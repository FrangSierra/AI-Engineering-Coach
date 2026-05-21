/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/* Runtime-neutral webview client abstraction. */

import { mergePersistedViewState, sanitizePersistedViewState } from '../view-state';

export type AppClientMessage = Record<string, unknown>;

export interface AppClient {
  request<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
  getState(): unknown;
  setState(state: unknown): void;
  addMessageListener(listener: (message: AppClientMessage) => void): () => void;
}

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

type AcquireVsCodeApi = () => VsCodeApi;

const RPC_TIMEOUT_MS = 120_000;
const RPC_LLM_TIMEOUT_MS = 300_000;
const LLM_METHODS = new Set(['generateRule', 'explainOccurrence']);

let rpcId = 0;
let activeClient: AppClient | null = null;

function toMessage(value: unknown): AppClientMessage | null {
  return value && typeof value === 'object' ? value as AppClientMessage : null;
}

function resolveAcquireVsCodeApi(): AcquireVsCodeApi | null {
  const globalScope = globalThis as { acquireVsCodeApi?: AcquireVsCodeApi };
  return typeof globalScope.acquireVsCodeApi === 'function' ? globalScope.acquireVsCodeApi : null;
}

export function isBrowserRuntime(): boolean {
  return resolveAcquireVsCodeApi() === null;
}

export function createMemoryAppClient(initialState: unknown = null): AppClient {
  let state = initialState;
  return {
    async request<T = unknown>(method: string): Promise<T> {
      throw new Error(`App client request not configured: ${method}`);
    },
    getState() {
      return state;
    },
    setState(nextState) {
      state = nextState;
    },
    addMessageListener() {
      return () => {};
    },
  };
}

export function createVsCodeAppClient(api: VsCodeApi): AppClient {
  const pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  let responseListenerBound = false;

  function bindResponseListener(): void {
    if (responseListenerBound || typeof window === 'undefined') {
      return;
    }

    window.addEventListener('message', (event) => {
      const message = toMessage(event.data);
      const id = typeof message?.id === 'string' ? message.id : null;
      if (!message || message.type !== 'response' || !id || !pending.has(id)) {
        return;
      }

      const entry = pending.get(id)!;
      pending.delete(id);
      clearTimeout(entry.timer);

      const data = message.data;
      if (data && typeof data === 'object' && 'error' in data) {
        entry.reject(new Error(String((data as Record<string, unknown>).error)));
        return;
      }

      entry.resolve(data);
    });

    responseListenerBound = true;
  }

  return {
    request<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
      bindResponseListener();

      return new Promise((resolve, reject) => {
        const id = String(++rpcId);
        const timeoutMs = LLM_METHODS.has(method) ? RPC_LLM_TIMEOUT_MS : RPC_TIMEOUT_MS;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`RPC timeout: ${method}`));
        }, timeoutMs);

        pending.set(id, {
          resolve: (value) => resolve(value as T),
          reject,
          timer,
        });
        api.postMessage({ type: 'request', id, method, params });
      });
    },
    getState() {
      return api.getState();
    },
    setState(state) {
      api.setState(state);
    },
    addMessageListener(listener) {
      if (typeof window === 'undefined') {
        return () => {};
      }

      const handler = (event: MessageEvent) => {
        const message = toMessage(event.data);
        if (message) {
          listener(message);
        }
      };

      window.addEventListener('message', handler);
      return () => window.removeEventListener('message', handler);
    },
  };
}

export interface BrowserAppClientOptions {
  rpcPath?: string;
  reloadPath?: string;
  statePath?: string;
  storageKey?: string;
  fetchFn?: typeof fetch;
}

export function createBrowserAppClient(options: BrowserAppClientOptions = {}): AppClient {
  const rpcPath = options.rpcPath ?? '/api/rpc';
  const reloadPath = options.reloadPath ?? '/api/reload';
  const statePath = options.statePath ?? '/api/view-state';
  const storageKey = options.storageKey ?? 'ai-engineer-coach:view-state';
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  let memoryState: unknown = null;
  let persistTimer: number | null = null;

  function readStoredState(): unknown {
    if (typeof window === 'undefined') {
      return memoryState;
    }

    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return memoryState;
    }

    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return memoryState;
    }
  }

  function persistState(state: unknown): void {
    if (typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(storageKey, JSON.stringify(state));
    if (typeof fetchFn !== 'function') {
      return;
    }

    if (persistTimer) {
      window.clearTimeout(persistTimer);
    }

    const persistedState = sanitizePersistedViewState(state);
    persistTimer = window.setTimeout(() => {
      void fetchFn(statePath, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ state: persistedState }),
      }).catch(() => null);
    }, 0);
  }

  return {
    async request<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
      if (typeof fetchFn !== 'function') {
        throw new Error('Browser app client requires fetch');
      }

      const response = await fetchFn(rpcPath, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ method, params }),
      });
      const data = await response.json() as { error?: string; data?: T };
      if (!response.ok || data.error) {
        throw new Error(data.error ?? `Local RPC failed: ${method}`);
      }
      return data.data as T;
    },
    getState() {
      return readStoredState();
    },
    setState(state) {
      memoryState = state;
      persistState(state);
    },
    addMessageListener(listener) {
      if (typeof window === 'undefined') {
        return () => {};
      }

      const readyTimer = window.setTimeout(() => {
        void (async () => {
          const localState = readStoredState();
          memoryState = localState;
          const hydrateState = typeof fetchFn === 'function'
            ? fetchFn(statePath, { method: 'GET' })
              .then(async (response) => {
                const data = await response.json() as { state?: unknown };
                if (!response.ok) {
                  return;
                }
                memoryState = mergePersistedViewState(localState, data.state);
                persistState(memoryState);
              })
              .catch(() => null)
            : Promise.resolve();
          if (typeof fetchFn === 'function') {
            await Promise.all([
              fetchFn(reloadPath, { method: 'POST' }).catch(() => null),
              hydrateState,
            ]);
          }
          listener({ type: 'dataReady', currentWorkspace: '' });
        })();
      }, 0);
      return () => {
        window.clearTimeout(readyTimer);
        if (persistTimer) {
          window.clearTimeout(persistTimer);
        }
      };
    },
  };
}

function createDefaultAppClient(): AppClient {
  const acquireVsCodeApi = resolveAcquireVsCodeApi();
  return acquireVsCodeApi ? createVsCodeAppClient(acquireVsCodeApi()) : createBrowserAppClient();
}

export function getAppClient(): AppClient {
  activeClient ??= createDefaultAppClient();
  return activeClient;
}

export function setAppClient(client: AppClient): void {
  activeClient = client;
}

export function resetAppClient(): void {
  activeClient = null;
}

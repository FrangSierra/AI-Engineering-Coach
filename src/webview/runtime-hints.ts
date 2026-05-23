import { isBrowserRuntime } from './app-client';

export function reloadHintText(): string {
  return isBrowserRuntime()
    ? 'Try refreshing the browser page. If local analytics still look stale, open Privacy and clear the cache.'
    : 'Try reloading the dashboard (Ctrl+Shift+P -> "AI Engineer Coach: Reload Data").';
}

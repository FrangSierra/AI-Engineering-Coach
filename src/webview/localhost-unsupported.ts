/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { html, render } from './render';

export interface LocalhostUnsupportedOptions {
  title: string;
  detail: string;
  note?: string;
}

export function renderLocalhostUnsupportedState(
  container: HTMLElement,
  options: LocalhostUnsupportedOptions,
): void {
  render(html`
    <div class="page-empty localhost-unsupported-state" data-localhost-unsupported="true">
      <div class="page-empty-icon">&#9888;</div>
      <h2>${options.title}</h2>
      <p class="text-muted">${options.detail}</p>
      ${options.note ? html`<p class="text-muted">${options.note}</p>` : null}
    </div>
  `, container);
}
